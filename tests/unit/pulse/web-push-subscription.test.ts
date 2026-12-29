import { describe, expect, it } from 'vitest';
import * as webpush from 'web-push';
import { urlBase64ToUint8Array } from '@/lib/notifications/web-push-client';
import { DELETE, GET, POST } from '@/app/api/notifications/subscriptions/route';

describe('Web Push VAPID key encoding & subscription route validation', () => {
  it('decodes a generated RFC 8292 Base64URL VAPID public key to a 65-byte P-256 uncompressed key', () => {
    const keys = webpush.generateVAPIDKeys();
    const decoded = urlBase64ToUint8Array(keys.publicKey);
    expect(decoded).toBeInstanceOf(Uint8Array);
    expect(decoded.byteLength).toBe(65);
    expect(decoded[0]).toBe(0x04);
  });

  it('fails closed on GET/POST/DELETE when Supabase config is absent', async () => {
    const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const prevKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

    try {
      const getRes = await GET();
      expect(getRes.status).toBe(503);
      expect(getRes.headers.get('cache-control')).toBe('no-store');

      const postRes = await POST(
        new Request('http://localhost:3000/api/notifications/subscriptions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: 'http://insecure.example/push' }),
        })
      );
      expect(postRes.status).toBe(503);

      const delRes = await DELETE(
        new Request('http://localhost:3000/api/notifications/subscriptions', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        })
      );
      expect(delRes.status).toBe(503);
    } finally {
      if (prevUrl !== undefined) process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
      if (prevKey !== undefined) process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = prevKey;
    }
  });
});
