import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { isAdminUser } from '@/lib/security/admin-auth';
import { isProtectedApiRoute, isProtectedPageRoute } from '@/lib/security/routes';
import { updateSystemSettingsSchema } from '@/services/admin/system-settings';
import { adminUserActionSchema, performAdminUserAction } from '@/services/admin/users';

describe('Admin Zero-Trust Auth Guard (isAdminUser)', () => {
  it('grants access strictly when server-controlled app_metadata.role === "admin"', () => {
    expect(
      isAdminUser(
        {
          id: 'admin-1',
          email: 'owner@lifelog.app',
          app_metadata: { role: 'admin' },
          user_metadata: {},
        },
        {}
      )
    ).toBe(true);
  });

  it('strictly rejects user_metadata.role === "admin" spoofing attempts', () => {
    expect(
      isAdminUser(
        {
          id: 'spoof-1',
          email: 'owner@lifelog.app',
          app_metadata: { provider: 'email' },
          user_metadata: { role: 'admin' },
        },
        { ADMIN_EMAIL_ALLOWLIST: 'owner@lifelog.app' }
      )
    ).toBe(false);
  });

  it('rejects unauthenticated, null, or regular users', () => {
    expect(isAdminUser(null, {})).toBe(false);
    expect(isAdminUser(undefined, {})).toBe(false);
    expect(
      isAdminUser(
        {
          id: '',
          email: 'empty@lifelog.app',
          app_metadata: { role: 'admin' },
          user_metadata: {},
        },
        {}
      )
    ).toBe(false);
    expect(
      isAdminUser(
        {
          id: 'user-1',
          email: 'member@lifelog.app',
          app_metadata: { role: 'user' },
          user_metadata: {},
        },
        {}
      )
    ).toBe(false);
  });

  it('enforces optional ADMIN_EMAIL_ALLOWLIST case-insensitively as defense-in-depth', () => {
    const env = {
      ADMIN_EMAIL_ALLOWLIST: '  Admin@LifeLog.App , ops@lifelog.app ',
    };

    expect(
      isAdminUser(
        {
          id: 'admin-ok',
          email: 'admin@lifelog.app',
          app_metadata: { role: 'admin' },
          user_metadata: {},
        },
        env
      )
    ).toBe(true);

    expect(
      isAdminUser(
        {
          id: 'admin-blocked',
          email: 'other-admin@lifelog.app',
          app_metadata: { role: 'admin' },
          user_metadata: {},
        },
        env
      )
    ).toBe(false);
  });
});

describe('Admin Route & Proxy Protection', () => {
  it('marks /admin and all nested admin sections as protected pages', () => {
    expect(isProtectedPageRoute('/admin')).toBe(true);
    expect(isProtectedPageRoute('/admin/users')).toBe(true);
    expect(isProtectedPageRoute('/admin/pulse')).toBe(true);
    expect(isProtectedPageRoute('/admin/ai')).toBe(true);
    expect(isProtectedPageRoute('/admin/settings')).toBe(true);
  });

  it('marks all /api/admin/* endpoints as protected API routes', () => {
    expect(isProtectedApiRoute('/api/admin/overview')).toBe(true);
    expect(isProtectedApiRoute('/api/admin/settings')).toBe(true);
    expect(isProtectedApiRoute('/api/admin/users/abc/action')).toBe(true);
    expect(isProtectedApiRoute('/api/admin/pulse/trigger')).toBe(true);
    expect(isProtectedApiRoute('/api/admin/pulse/cleanup-push')).toBe(true);
  });
});

describe('Admin Control & Action Schemas', () => {
  it('validates platform system_settings bounds safely', () => {
    expect(
      updateSystemSettingsSchema.parse({
        maintenanceMode: false,
        signupsEnabled: true,
        aiGlobalEnabled: true,
        voiceRemindersEnabled: false,
        aiDailyLimitDefault: 250,
      })
    ).toEqual({
      maintenanceMode: false,
      signupsEnabled: true,
      aiGlobalEnabled: true,
      voiceRemindersEnabled: false,
      aiDailyLimitDefault: 250,
    });

    expect(() => updateSystemSettingsSchema.parse({ aiDailyLimitDefault: 4 })).toThrow();
    expect(() => updateSystemSettingsSchema.parse({ aiDailyLimitDefault: 2001 })).toThrow();
    expect(() => updateSystemSettingsSchema.parse({ aiDailyLimitDefault: 50.5 })).toThrow();
  });

  it('restricts user support actions strictly to the explicit allowlist', () => {
    for (const action of [
      'suspend',
      'unsuspend',
      'resend_verification',
      'grant_admin',
      'revoke_admin',
    ]) {
      expect(adminUserActionSchema.parse({ action })).toEqual({ action });
    }

    expect(() => adminUserActionSchema.parse({ action: 'delete_user' })).toThrow();
    expect(() => adminUserActionSchema.parse({ action: 'read_memories' })).toThrow();
  });

  it('blocks self-suspension and self-demotion before contacting Supabase', async () => {
    await expect(
      performAdminUserAction({
        adminUserId: 'admin-self-id',
        targetUserId: 'admin-self-id',
        action: 'suspend',
      })
    ).rejects.toThrow(/cannot suspend or remove admin privileges/i);

    await expect(
      performAdminUserAction({
        adminUserId: 'admin-self-id',
        targetUserId: 'admin-self-id',
        action: 'revoke_admin',
      })
    ).rejects.toThrow(/cannot suspend or remove admin privileges/i);
  });
});

describe('Privacy Firewall Static Guardrail', () => {
  it('ensures admin telemetry services never query private user memories or signed media URLs', () => {
    const adminServiceFiles = [
      path.resolve(process.cwd(), 'src/services/admin/metrics.ts'),
      path.resolve(process.cwd(), 'src/services/admin/users.ts'),
    ];

    for (const filePath of adminServiceFiles) {
      const source = fs.readFileSync(filePath, 'utf8');
      expect(source).not.toMatch(/daily_reflections/);
      expect(source).not.toMatch(/createSignedUrl/);
      expect(source).not.toMatch(/\.from\(['"]timeline_entries['"]\)\s*\.select\([^)]*\b(title|content)\b/);
      expect(source).not.toMatch(/\.from\(['"]reminders['"]\)\s*\.select\([^)]*\b(title|description)\b/);
      expect(source).not.toMatch(/\.from\(['"]ai_suggestions['"]\)/);
    }
  });
});
