import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.121.0";
import {
  buildOccurrenceKey,
  buildSafePushPayload,
  calculateNextOccurrenceInTimeZone,
  classifyDeliveryFailure,
  computeRetryBackoffSeconds,
  evaluateQuietHoursInTimeZone,
  getZonedParts,
} from "./engine.ts";
import {
  readVapidConfigFromEnv,
  sendWebPushNotification,
  type PushSubscriptionRecord,
} from "./webpush.ts";

interface ClaimedReminderRow {
  reminder_id: string;
  user_id: string;
  entry_id: string | null;
  title: string;
  description: string;
  scheduled_at: string;
  reminder_timezone: string;
  recurrence_rule: string | null;
  status: string;
  source: string;
  next_execution_at: string;
  active_occurrence_at: string | null;
  deferred_until: string | null;
  attempt_count: number;
  max_attempts: number;
  claim_token: string;
  claim_expires_at: string;
  profile_timezone: string;
  in_app_notifications_enabled: boolean;
  web_push_enabled: boolean;
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
}

const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: HEADERS });
}

async function constantTimeEqual(a: string, b: string): Promise<boolean> {
  if (!a || !b) return false;
  const enc = new TextEncoder();
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(a)),
    crypto.subtle.digest("SHA-256", enc.encode(b)),
  ]);
  const bytesA = new Uint8Array(hashA);
  const bytesB = new Uint8Array(hashB);
  let diff = 0;
  for (let i = 0; i < bytesA.length; i += 1) {
    diff |= (bytesA[i] ?? 0) ^ (bytesB[i] ?? 0);
  }
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!supabaseUrl || !supabaseServiceKey) {
    return jsonResponse({ error: "Worker configuration missing." }, 500);
  }

  const admin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Strict server/scheduler authentication:
  // 1. Scoped Vault token in X-Lifelog-Pulse-Token (used by pg_cron -> pg_net)
  // 2. Or exact server-side Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY>
  const pulseToken = (req.headers.get("x-lifelog-pulse-token") ?? "").trim();
  const bearerToken = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();

  let authorized = false;
  if (pulseToken.length >= 16) {
    const { data: validVaultToken } = await admin.rpc("verify_pulse_worker_token", {
      p_token: pulseToken,
    });
    authorized = validVaultToken === true;
  }

  if (!authorized && bearerToken.length >= 16) {
    authorized = await constantTimeEqual(bearerToken, supabaseServiceKey);
  }

  if (!authorized) {
    return jsonResponse({ error: "Unauthorized worker invocation." }, 401);
  }

  let triggerSource: "pg_cron" | "manual" | "test" | "recovery" = "manual";
  let batchSize = 25;
  let leaseSeconds = 120;

  try {
    const body = (await req.json().catch(() => ({}))) as {
      triggerSource?: unknown;
      batchSize?: unknown;
      leaseSeconds?: unknown;
    };
    if (
      body.triggerSource === "pg_cron" ||
      body.triggerSource === "manual" ||
      body.triggerSource === "test" ||
      body.triggerSource === "recovery"
    ) {
      triggerSource = body.triggerSource;
    }
    if (typeof body.batchSize === "number" && Number.isFinite(body.batchSize)) {
      batchSize = Math.max(1, Math.min(100, Math.floor(body.batchSize)));
    }
    if (typeof body.leaseSeconds === "number" && Number.isFinite(body.leaseSeconds)) {
      leaseSeconds = Math.max(15, Math.min(900, Math.floor(body.leaseSeconds)));
    }
  } catch {
    return jsonResponse({ error: "Invalid JSON payload." }, 400);
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const workerRunToken = crypto.randomUUID();

  const { data: runRow } = await admin
    .from("pulse_scheduler_runs")
    .insert({
      trigger_source: triggerSource,
      worker_token: workerRunToken,
      status: "running",
      started_at: nowIso,
    })
    .select("id")
    .single();
  const runId = (runRow?.id as string | undefined) ?? null;

  const { data: claimedRows, error: claimError } = await admin.rpc("claim_due_reminders", {
    p_batch_size: batchSize,
    p_lease_seconds: leaseSeconds,
    p_now: nowIso,
  });

  if (claimError) {
    if (runId) {
      await admin
        .from("pulse_scheduler_runs")
        .update({
          status: "failed",
          error_message: claimError.message.slice(0, 400),
          finished_at: new Date().toISOString(),
        })
        .eq("id", runId);
    }
    return jsonResponse({ error: "Failed claiming due reminders.", runId }, 500);
  }

  const claimed = (claimedRows ?? []) as ClaimedReminderRow[];
  const vapidConfig = readVapidConfigFromEnv();

  let processedCount = 0;
  let deferredCount = 0;
  let retriedCount = 0;
  let failedCount = 0;
  let pushAccepted = 0;
  let pushExpired = 0;
  let pushFailed = 0;

  for (const row of claimed) {
    const occurrenceAt = row.active_occurrence_at ?? row.next_execution_at;
    const occurrenceKey = buildOccurrenceKey(row.reminder_id, occurrenceAt);
    const tz = row.profile_timezone || row.reminder_timezone || "UTC";

    try {
      // 1. Evaluate quiet hours strictly in the user's configured IANA timezone
      const quietEval = evaluateQuietHoursInTimeZone(
        now,
        tz,
        row.quiet_hours_start,
        row.quiet_hours_end
      );

      if (quietEval.inQuietHours && quietEval.deferredUntil) {
        const { error: deferErr } = await admin.rpc("defer_claimed_reminder", {
          p_reminder_id: row.reminder_id,
          p_claim_token: row.claim_token,
          p_occurrence_key: occurrenceKey,
          p_occurrence_at: occurrenceAt,
          p_deferred_until: quietEval.deferredUntil.toISOString(),
          p_reason: `Deferred until quiet hours end (${row.quiet_hours_end ?? ""}) in ${tz}`,
          p_now: nowIso,
        });
        if (deferErr) throw deferErr;
        deferredCount += 1;
        continue;
      }

      // 2. Calculate next occurrence (DST-, month-end-, leap-year-, and missed-execution-safe)
      const anchorParts = getZonedParts(new Date(row.scheduled_at), tz);
      const nextExecIso = calculateNextOccurrenceInTimeZone(
        occurrenceAt,
        row.recurrence_rule,
        tz,
        { now, anchorDayOfMonth: anchorParts.day }
      );

      const safeTitle = row.title.trim().slice(0, 120) || "LIFE PULSE Reminder";
      const safeBody = row.description.trim().slice(0, 220) || "Scheduled LIFE PULSE reminder.";

      // 3. Complete occurrence atomically (idempotent in-app notification + recurrence advance)
      const { data: compData, error: compErr } = await admin.rpc("complete_claimed_reminder", {
        p_reminder_id: row.reminder_id,
        p_claim_token: row.claim_token,
        p_occurrence_key: occurrenceKey,
        p_occurrence_at: occurrenceAt,
        p_next_execution_at: nextExecIso,
        p_notification_title: safeTitle,
        p_notification_body: safeBody,
        p_action_url: "/pulse",
        p_create_in_app: row.in_app_notifications_enabled,
        p_processed_at: nowIso,
      });
      if (compErr) throw compErr;

      const applied = Array.isArray(compData) && compData[0]?.applied === true;
      if (!applied) {
        // Claim expired or reminder was cancelled/completed concurrently — safe skip
        continue;
      }

      processedCount += 1;

      // 4. Optional Web Push delivery (privacy-safe minimal payload; never blocks in-app completion)
      if (row.web_push_enabled && vapidConfig) {
        const { data: subs } = await admin
          .from("notification_subscriptions")
          .select("id, endpoint, keys")
          .eq("user_id", row.user_id)
          .eq("channel", "web_push")
          .eq("is_active", true)
          .is("revoked_at", null);

        const activeSubs = (subs ?? []) as PushSubscriptionRecord[];
        if (activeSubs.length > 0) {
          const pushPayload = buildSafePushPayload({
            reminderId: row.reminder_id,
            entryId: row.entry_id,
            occurrenceKey,
            scheduledAt: occurrenceAt,
            title: safeTitle,
          });

          for (const sub of activeSubs) {
            const pushResult = await sendWebPushNotification(sub, pushPayload, vapidConfig);
            if (pushResult.outcome === "provider_accepted") pushAccepted += 1;
            else if (pushResult.outcome === "expired_subscription") pushExpired += 1;
            else pushFailed += 1;

            await admin.rpc("record_push_delivery_result", {
              p_user_id: row.user_id,
              p_reminder_id: row.reminder_id,
              p_subscription_id: sub.id,
              p_occurrence_key: occurrenceKey,
              p_occurrence_at: occurrenceAt,
              p_outcome: pushResult.outcome,
              p_attempt_count: Math.max(1, row.attempt_count + 1),
              p_provider_status_code: pushResult.statusCode,
              p_error_message: pushResult.errorMessage,
              p_now: new Date().toISOString(),
            });
          }
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unhandled reminder execution error";
      const classification = classifyDeliveryFailure({ message: msg });
      const isPermanent = classification !== "transient";
      const retrySeconds = computeRetryBackoffSeconds(row.attempt_count + 1);

      const { data: failRes } = await admin.rpc("fail_claimed_reminder", {
        p_reminder_id: row.reminder_id,
        p_claim_token: row.claim_token,
        p_occurrence_key: occurrenceKey,
        p_occurrence_at: occurrenceAt,
        p_channel: "in_app",
        p_error_message: msg,
        p_is_permanent: isPermanent,
        p_retry_after_seconds: retrySeconds,
        p_now: new Date().toISOString(),
      });

      const deadLettered = Array.isArray(failRes) && failRes[0]?.dead_lettered === true;
      if (deadLettered) failedCount += 1;
      else retriedCount += 1;
    }
  }

  const finalStatus =
    failedCount > 0 || retriedCount > 0
      ? processedCount > 0 || deferredCount > 0
        ? "partial_failure"
        : "failed"
      : "succeeded";

  if (runId) {
    await admin
      .from("pulse_scheduler_runs")
      .update({
        claimed_count: claimed.length,
        processed_count: processedCount,
        deferred_count: deferredCount,
        retried_count: retriedCount,
        failed_count: failedCount,
        status: finalStatus,
        finished_at: new Date().toISOString(),
      })
      .eq("id", runId);
  }

  // Operational metrics only — zero secrets and zero personal reminder content
  console.log("lifelog-pulse run complete", {
    runId,
    triggerSource,
    claimed: claimed.length,
    processed: processedCount,
    deferred: deferredCount,
    retried: retriedCount,
    failed: failedCount,
    pushAccepted,
    pushExpired,
    pushFailed,
    status: finalStatus,
  });

  return jsonResponse({
    ok: true,
    runId,
    triggerSource,
    claimed: claimed.length,
    processed: processedCount,
    deferred: deferredCount,
    retried: retriedCount,
    failed: failedCount,
    pushAccepted,
    pushExpired,
    pushFailed,
    status: finalStatus,
  });
});
