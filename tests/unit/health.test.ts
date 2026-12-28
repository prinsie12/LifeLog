import { describe, expect, it } from 'vitest';
import { GET } from '@/app/api/health/route';

describe('GET /api/health', () => {
  it('returns 200 OK with non-cacheable headers and boolean integration flags', async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');

    const payload = (await response.json()) as {
      status: string;
      service: string;
      version: string;
      stage: string;
      timestamp: string;
      integrations: Record<string, unknown>;
    };

    expect(payload.status).toBe('ok');
    expect(payload.service).toBe('lifelog');
    expect(payload.version).toBe('0.1.0');
    expect(payload.stage).toBe('N2');
    expect(Date.parse(payload.timestamp)).not.toBeNaN();

    for (const value of Object.values(payload.integrations)) {
      expect(typeof value).toBe('boolean');
    }
  });
});
