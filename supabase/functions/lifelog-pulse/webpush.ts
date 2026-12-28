import webpush from "npm:web-push@3.6.7";
import { classifyDeliveryFailure, type SafePushPayload } from "./engine.ts";

export interface PushSubscriptionRecord {
  id: string;
  endpoint: string;
  keys: {
    p256dh?: string;
    auth?: string;
  } | null;
}

export interface VapidConfig {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export interface PushSendResult {
  outcome: "provider_accepted" | "expired_subscription" | "retrying" | "permanent_failed";
  statusCode: number | null;
  errorMessage: string | null;
}

export function readVapidConfigFromEnv(): VapidConfig | null {
  const publicKey = (
    Deno.env.get("VAPID_PUBLIC_KEY") ??
    Deno.env.get("NEXT_PUBLIC_VAPID_PUBLIC_KEY") ??
    ""
  ).trim();
  const privateKey = (Deno.env.get("VAPID_PRIVATE_KEY") ?? "").trim();
  const subject = (Deno.env.get("VAPID_SUBJECT") ?? "").trim();
  if (!publicKey || !privateKey || !subject) return null;
  return { publicKey, privateKey, subject };
}

export async function sendWebPushNotification(
  subscription: PushSubscriptionRecord,
  payload: SafePushPayload,
  vapid: VapidConfig
): Promise<PushSendResult> {
  const p256dh = subscription.keys?.p256dh?.trim();
  const auth = subscription.keys?.auth?.trim();
  if (!subscription.endpoint || !p256dh || !auth) {
    return {
      outcome: "expired_subscription",
      statusCode: 400,
      errorMessage: "Invalid push subscription keys or endpoint.",
    };
  }

  try {
    webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
    const res = await webpush.sendNotification(
      {
        endpoint: subscription.endpoint,
        keys: { p256dh, auth },
      },
      JSON.stringify(payload),
      {
        TTL: 3600,
        urgency: "normal",
      }
    );

    return {
      outcome: "provider_accepted",
      statusCode: res.statusCode ?? 201,
      errorMessage: null,
    };
  } catch (err: unknown) {
    const statusCode =
      typeof err === "object" && err !== null && "statusCode" in err
        ? Number((err as { statusCode?: unknown }).statusCode)
        : null;
    const rawMsg =
      err instanceof Error
        ? err.message
        : typeof err === "object" && err !== null && "body" in err
          ? String((err as { body?: unknown }).body)
          : "Web Push delivery failed";

    const classification = classifyDeliveryFailure({
      statusCode: Number.isFinite(statusCode) ? statusCode : null,
      message: rawMsg,
    });

    if (classification === "expired_subscription") {
      return {
        outcome: "expired_subscription",
        statusCode: Number.isFinite(statusCode) ? statusCode : 410,
        errorMessage: "Push subscription expired or unsubscribed.",
      };
    }
    if (classification === "permanent") {
      return {
        outcome: "permanent_failed",
        statusCode: Number.isFinite(statusCode) ? statusCode : 400,
        errorMessage: rawMsg.slice(0, 300),
      };
    }
    return {
      outcome: "retrying",
      statusCode: Number.isFinite(statusCode) ? statusCode : 503,
      errorMessage: rawMsg.slice(0, 300),
    };
  }
}
