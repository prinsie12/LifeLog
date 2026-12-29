import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.121.0";

const MEDIA_BUCKET = "lifelog-media";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Cache-Control": "no-store",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

async function listUserBucketPaths(
  admin: ReturnType<typeof createClient>,
  prefix: string
): Promise<string[]> {
  const collected: string[] = [];
  let offset = 0;
  const pageSize = 100;

  while (true) {
    const { data, error } = await admin.storage.from(MEDIA_BUCKET).list(prefix, {
      limit: pageSize,
      offset,
    });
    if (error || !data || data.length === 0) break;

    for (const item of data) {
      const fullPath = `${prefix}/${item.name}`;
      if (item.id === null) {
        const nested = await listUserBucketPaths(admin, fullPath);
        collected.push(...nested);
      } else {
        collected.push(fullPath);
      }
    }

    if (data.length < pageSize) break;
    offset += pageSize;
  }

  return collected;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
    return jsonResponse({ error: "Server configuration missing." }, 500);
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  const jwt = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!jwt) {
    return jsonResponse({ error: "Authentication required." }, 401);
  }

  // User-scoped RLS client bound strictly to the verified caller JWT
  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const {
    data: { user },
    error: userError,
  } = await userClient.auth.getUser(jwt);

  if (userError || !user) {
    return jsonResponse({ error: "Invalid or expired session." }, 401);
  }

  let action = "export";
  let confirmation = "";

  if (req.method === "POST") {
    try {
      const body = (await req.json()) as { action?: unknown; confirmation?: unknown };
      if (typeof body.action === "string") action = body.action;
      if (typeof body.confirmation === "string") confirmation = body.confirmation;
    } catch {
      return jsonResponse({ error: "Invalid JSON request body." }, 400);
    }
  } else if (req.method !== "GET") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }

  if (action === "export") {
    const userId = user.id;
    const [
      profileRes,
      settingsRes,
      entriesRes,
      attachmentsRes,
      tagsRes,
      tagAssignmentsRes,
      remindersRes,
      reminderLogsRes,
      notificationsRes,
      subscriptionsRes,
      reflectionsRes,
      goalsRes,
      milestonesRes,
      suggestionsRes,
      embeddingsRes,
      usageLogsRes,
      summaryCacheRes,
      relatedDismissalsRes,
    ] = await Promise.all([
      userClient.from("profiles").select("*").eq("user_id", userId).maybeSingle(),
      userClient.from("user_settings").select("*").eq("user_id", userId).maybeSingle(),
      userClient.from("timeline_entries").select("*").eq("user_id", userId).order("start_at", { ascending: false }),
      userClient.from("entry_attachments").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
      userClient.from("entry_tags").select("*").eq("user_id", userId).order("name", { ascending: true }),
      userClient.from("entry_tag_assignments").select("*").eq("user_id", userId),
      userClient.from("reminders").select("*").eq("user_id", userId).order("scheduled_at", { ascending: true }),
      userClient.from("reminder_logs").select("*").eq("user_id", userId).order("delivered_at", { ascending: false }),
      userClient.from("notifications").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
      userClient.from("notification_subscriptions").select("*").eq("user_id", userId),
      userClient.from("daily_reflections").select("*").eq("user_id", userId).order("reflection_date", { ascending: false }),
      userClient.from("goals").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
      userClient.from("milestones").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
      userClient.from("ai_suggestions").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
      userClient.from("ai_embeddings").select("id, timeline_entry_id, embedding_model, embedding_dimensions, status, updated_at").eq("user_id", userId).order("updated_at", { ascending: false }),
      userClient.from("ai_usage_logs").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
      userClient.from("ai_summary_cache").select("*").eq("user_id", userId).order("updated_at", { ascending: false }),
      userClient.from("ai_related_dismissals").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
    ]);

    const firstError = [
      profileRes.error,
      settingsRes.error,
      entriesRes.error,
      attachmentsRes.error,
      tagsRes.error,
      tagAssignmentsRes.error,
      remindersRes.error,
      reminderLogsRes.error,
      notificationsRes.error,
      subscriptionsRes.error,
      reflectionsRes.error,
      goalsRes.error,
      milestonesRes.error,
      suggestionsRes.error,
      embeddingsRes.error,
      usageLogsRes.error,
      summaryCacheRes.error,
      relatedDismissalsRes.error,
    ].find(Boolean);

    if (firstError) {
      return jsonResponse({ error: "Failed to assemble personal data export." }, 500);
    }

    const timelineEntries = entriesRes.data ?? [];
    const entryAttachments = attachmentsRes.data ?? [];
    const entryTags = tagsRes.data ?? [];
    const entryTagAssignments = tagAssignmentsRes.data ?? [];
    const reminders = remindersRes.data ?? [];
    const reminderLogs = reminderLogsRes.data ?? [];
    const notifications = notificationsRes.data ?? [];
    const notificationSubscriptions = subscriptionsRes.data ?? [];
    const dailyReflections = reflectionsRes.data ?? [];
    const goals = goalsRes.data ?? [];
    const milestones = milestonesRes.data ?? [];
    const aiSuggestions = suggestionsRes.data ?? [];
    const aiEmbeddings = embeddingsRes.data ?? [];
    const aiUsageLogs = usageLogsRes.data ?? [];
    const aiSummaryCache = summaryCacheRes.data ?? [];
    const aiRelatedDismissals = relatedDismissalsRes.data ?? [];

    return jsonResponse({
      exportVersion: "1.0",
      product: "LIFELOG",
      exportedAt: new Date().toISOString(),
      account: {
        id: userId,
        email: user.email ?? null,
      },
      counts: {
        timelineEntries: timelineEntries.length,
        entryAttachments: entryAttachments.length,
        entryTags: entryTags.length,
        reminders: reminders.length,
        reminderLogs: reminderLogs.length,
        notifications: notifications.length,
        notificationSubscriptions: notificationSubscriptions.length,
        dailyReflections: dailyReflections.length,
        goals: goals.length,
        milestones: milestones.length,
        aiSuggestions: aiSuggestions.length,
        aiEmbeddings: aiEmbeddings.length,
        aiUsageLogs: aiUsageLogs.length,
        aiSummaryCache: aiSummaryCache.length,
        aiRelatedDismissals: aiRelatedDismissals.length,
      },
      data: {
        profile: profileRes.data ?? null,
        settings: settingsRes.data ?? null,
        timelineEntries,
        entryAttachments,
        entryTags,
        entryTagAssignments,
        reminders,
        reminderLogs,
        notifications,
        notificationSubscriptions,
        dailyReflections,
        goals,
        milestones,
        aiSuggestions,
        aiEmbeddings,
        aiUsageLogs,
        aiSummaryCache,
        aiRelatedDismissals,
      },
    });
  }

  if (action === "delete") {
    if (confirmation !== "DELETE") {
      return jsonResponse({ error: "Type DELETE to confirm permanent account deletion." }, 400);
    }

    const admin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const userId = user.id;

    // 1. Delete all private storage files owned by this user
    const [dbPathsRes, bucketPaths] = await Promise.all([
      admin.from("entry_attachments").select("storage_path").eq("user_id", userId),
      listUserBucketPaths(admin, userId),
    ]);

    const allPaths = Array.from(
      new Set([
        ...((dbPathsRes.data ?? []) as Array<{ storage_path: string }>)
          .map((r) => r.storage_path)
          .filter((p) => p.startsWith(`${userId}/`)),
        ...bucketPaths,
      ])
    );

    for (let i = 0; i < allPaths.length; i += 100) {
      const chunk = allPaths.slice(i, i + 100);
      const { error: removeErr } = await admin.storage.from(MEDIA_BUCKET).remove(chunk);
      if (removeErr) {
        return jsonResponse({ error: "Failed removing private media files." }, 500);
      }
    }

    // 2. Revoke sessions FIRST before deleting auth.users
    await admin.auth.admin.signOut(jwt, "global");

    // 3. Delete auth.users (cascades all 14 tables atomically)
    const { error: deleteErr } = await admin.auth.admin.deleteUser(userId);
    if (deleteErr) {
      return jsonResponse({ error: "Failed deleting account." }, 500);
    }

    return jsonResponse({ ok: true, removedMediaObjects: allPaths.length }, 200);
  }

  return jsonResponse({ error: "Unsupported action." }, 400);
});
