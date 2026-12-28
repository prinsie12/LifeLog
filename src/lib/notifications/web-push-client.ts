'use client';

export type BrowserPushState =
  | 'unsupported'
  | 'denied'
  | 'unsubscribed'
  | 'subscribed';

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function registerLifelogServiceWorker(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration('/');
  if (existing) return existing;
  return navigator.serviceWorker.register('/sw.js', { scope: '/' });
}

export async function getBrowserPushStatus(): Promise<{
  state: BrowserPushState;
  endpoint: string | null;
}> {
  if (!isWebPushSupported()) {
    return { state: 'unsupported', endpoint: null };
  }
  if (Notification.permission === 'denied') {
    return { state: 'denied', endpoint: null };
  }

  try {
    const registration = await navigator.serviceWorker.getRegistration('/');
    if (!registration) {
      return { state: 'unsubscribed', endpoint: null };
    }
    const existingSub = await registration.pushManager.getSubscription();
    if (!existingSub) {
      return { state: 'unsubscribed', endpoint: null };
    }
    return { state: 'subscribed', endpoint: existingSub.endpoint };
  } catch {
    return { state: 'unsubscribed', endpoint: null };
  }
}

function detectBrowserLabel(): string {
  if (typeof navigator === 'undefined') return 'Web Browser';
  const ua = navigator.userAgent;
  if (ua.includes('Edg/')) return 'Microsoft Edge';
  if (ua.includes('Chrome/')) return 'Google Chrome';
  if (ua.includes('Firefox/')) return 'Mozilla Firefox';
  if (ua.includes('Safari/')) return 'Safari';
  return 'Web Browser';
}

export async function subscribeBrowserWebPush(vapidPublicKey: string): Promise<{
  ok: boolean;
  endpoint?: string;
  error?: string;
}> {
  if (!isWebPushSupported()) {
    return { ok: false, error: 'This browser does not support Web Push notifications.' };
  }

  const permission =
    Notification.permission === 'granted'
      ? 'granted'
      : await Notification.requestPermission();

  if (permission !== 'granted') {
    return {
      ok: false,
      error: 'Browser notification permission was denied. Enable notifications in browser site settings.',
    };
  }

  try {
    const registration = await registerLifelogServiceWorker();
    await navigator.serviceWorker.ready;

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
      });
    }

    const serialized = subscription.toJSON();
    if (!serialized.endpoint || !serialized.keys?.p256dh || !serialized.keys?.auth) {
      return { ok: false, error: 'Browser did not provide valid Web Push encryption keys.' };
    }

    const response = await fetch('/api/notifications/subscriptions', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        endpoint: serialized.endpoint,
        expirationTime: subscription.expirationTime ?? null,
        deviceLabel: detectBrowserLabel(),
        keys: {
          p256dh: serialized.keys.p256dh,
          auth: serialized.keys.auth,
        },
      }),
    });

    if (!response.ok) {
      const errBody = (await response.json().catch(() => null)) as { error?: string } | null;
      return {
        ok: false,
        error: errBody?.error || 'Could not save Web Push subscription to your account.',
      };
    }

    return { ok: true, endpoint: serialized.endpoint };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to register Web Push on this browser.',
    };
  }
}

export async function unsubscribeBrowserWebPush(): Promise<{ ok: boolean; error?: string }> {
  if (!isWebPushSupported()) {
    return { ok: true };
  }

  try {
    const registration = await navigator.serviceWorker.getRegistration('/');
    const existingSub = registration ? await registration.pushManager.getSubscription() : null;
    const endpoint = existingSub?.endpoint ?? null;

    if (existingSub) {
      await existingSub.unsubscribe();
    }

    if (endpoint) {
      const res = await fetch('/api/notifications/subscriptions', {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint }),
      });
      if (!res.ok) {
        return { ok: false, error: 'Unsubscribed locally, but server revocation failed.' };
      }
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not disable Web Push.',
    };
  }
}
