import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { expect, test } from '@playwright/test';
import type { Database } from '../../src/types/database';

function loadEnvLocal(): void {
  for (const filename of ['.env.local', '.env']) {
    const envPath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(envPath)) continue;
    const content = fs.readFileSync(envPath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIndex = line.indexOf('=');
      if (eqIndex <= 0) continue;
      const key = line.slice(0, eqIndex).trim();
      const value = line.slice(eqIndex + 1).trim().replace(/^['"]|['"]$/g, '');
      if (!process.env[key] && value) {
        process.env[key] = value;
      }
    }
  }
}

loadEnvLocal();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY!;

test.describe('LIFELOG 16-Screen Onboarding Journey, Refresh Resumption & First Memory E2E', () => {
  let adminClient: SupabaseClient<Database>;
  let userId = '';

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const email = `lifelog-onb-${suffix}@example.com`;
  const password = `LifeLogOnb!${suffix}9`;

  test.beforeAll(async () => {
    adminClient = createClient<Database>(SUPABASE_URL, SUPABASE_SECRET_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const created = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: '' },
    });

    if (created.error || !created.data.user) {
      throw new Error('Failed to create isolated onboarding E2E user.');
    }
    userId = created.data.user.id;
  });

  test.afterAll(async () => {
    if (adminClient && userId) {
      await adminClient.auth.admin.deleteUser(userId).catch(() => {});
    }
  });

  test('completes full 16-screen journey, resumes after mid-setup refresh, saves real first memory & blocks revisiting /onboarding', async ({
    page,
  }) => {
    // 1. STAGE 1: Welcome (Screen 01) & Introduction Slides (Screens 02–04)
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Your life, remembered\./i })).toBeVisible();
    await page.getByRole('button', { name: /Get Started/i }).click();

    await expect(page.getByRole('heading', { name: /Every moment has a place\./i })).toBeVisible();
    await page.getByRole('button', { name: /^Next$/i }).click();

    await expect(
      page.getByRole('heading', { name: /Capture it before you forget\./i })
    ).toBeVisible();
    await page.getByRole('button', { name: /^Next$/i }).click();

    await expect(
      page.getByRole('heading', { name: /Never lose track of what matters\./i })
    ).toBeVisible();
    await page.getByRole('button', { name: /Create Account/i }).click();

    // 2. STAGE 2: Screen 05 Create Account (password visibility toggle) & Screen 06 Verify Email
    await page.waitForURL('**/signup');
    const pwInput = page.getByLabel(/^Password/i);
    await expect(pwInput).toHaveAttribute('type', 'password');
    await page.getByRole('button', { name: /^Show password$/i }).click();
    await expect(pwInput).toHaveAttribute('type', 'text');

    await page.goto(`/verify-email?email=${encodeURIComponent(email)}`);
    await expect(page.getByRole('heading', { name: /Verify your email/i })).toBeVisible();
    await expect(page.getByText(email)).toBeVisible();
    await page.getByRole('button', { name: /I've verified my email/i }).click();
    await expect(page.getByText(/Not signed in yet/i)).toBeVisible();

    // Screen 07 Verification Success preview check
    await page.goto('/auth/confirmed?verified=1&next=/onboarding');
    await expect(page.getByRole('heading', { name: /Email verified!/i })).toBeVisible();

    // 3. Sign in with disposable verified user -> redirected to /onboarding (Screen 08)
    await page.goto('/login');
    await page.getByLabel(/^Email/i).fill(email);
    await page.getByLabel(/^Password/i).fill(password);
    await page.getByRole('button', { name: /^Sign in$/i }).click();
    await page.waitForURL('**/onboarding', { timeout: 20_000 });

    // 4. STAGE 3: Screen 08 About you -> Screen 09 Timezone (Asia/Manila) -> Screen 10 Appearance (Dark live preview)
    await expect(page.getByRole('heading', { name: /About you\./i })).toBeVisible();
    await page.getByLabel(/^Display Name/i).fill('Prince Esteban');
    await page.getByRole('button', { name: /^Continue$/i }).click();

    await expect(page.getByRole('heading', { name: /Your timezone\./i })).toBeVisible();
    await page.getByLabel(/^Timezone/i).selectOption('Asia/Manila');
    await page.getByRole('button', { name: /^Continue$/i }).click();

    await expect(page.getByRole('heading', { name: /Choose your appearance\./i })).toBeVisible();
    await page.getByRole('radio', { name: /^Dark\b/i }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.getByRole('button', { name: /^Continue$/i }).click();

    // 5. MID-ONBOARDING REFRESH RECOVERY: Reload page on Screen 11 and confirm server restores Step 11!
    await expect(page.getByRole('heading', { name: /Set up your reminders\./i })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: /Set up your reminders\./i })).toBeVisible();

    // 6. STAGE 4: Screen 11 Reminder Preferences -> Screen 12 Notification Permission (Skip without disabling reminder pref!)
    await page.getByRole('button', { name: /^Continue$/i }).click();
    await expect(page.getByRole('heading', { name: /Allow Notifications\?/i })).toBeVisible();
    await page.getByRole('button', { name: /Skip for now/i }).click();

    // 7. STAGE 5: Screen 13 Timeline Intro -> Screen 14 Quick Capture Intro -> Screen 15 Real First Memory
    await expect(page.getByRole('heading', { name: /Your timeline\./i })).toBeVisible();
    await expect(page.getByText(/Example preview/i)).toBeVisible();
    await page.getByRole('button', { name: /^Continue$/i }).click();

    await expect(page.getByRole('heading', { name: /Quick Capture\./i })).toBeVisible();
    await page.getByRole('button', { name: /^Continue$/i }).click();

    await expect(
      page.getByRole('heading', { name: /What would you like LIFELOG to remember\?/i })
    ).toBeVisible();
    await page.getByRole('button', { name: /Write something/i }).click();
    await page.getByLabel(/^Title/i).fill('My very first LIFELOG memory');
    await page.getByLabel(/^Note/i).fill('Captured during real onboarding setup.');
    await page.getByRole('button', { name: /Save first memory & continue/i }).click();

    // 8. STAGE 6: Screen 16 Onboarding Complete -> Enter LIFELOG -> /home with real data
    await expect(page.getByRole('heading', { name: /Welcome to LIFELOG!/i })).toBeVisible();
    await expect(page.getByText('Prince Esteban')).toBeVisible();
    await expect(page.getByText('Asia/Manila')).toBeVisible();
    await expect(page.getByText('My very first LIFELOG memory')).toBeVisible();
    await page.getByRole('button', { name: /Enter LIFELOG/i }).click();

    await page.waitForURL('**/home', { timeout: 20_000 });
    await expect(page.getByRole('heading', { name: /Prince Esteban/i })).toBeVisible();
    await expect(page.getByText('My very first LIFELOG memory').first()).toBeVisible();

    // 9. Refresh & attempt to revisit /onboarding -> completed user stays in /home!
    await page.reload();
    await expect(page).toHaveURL(/\/home/);
    await page.goto('/onboarding');
    await page.waitForURL('**/home', { timeout: 15_000 });

    // 10. Confirm live DB persistence: profile, preferences.onboarding.status === 'completed', real entry row
    const [profRes, setRes, entryRes] = await Promise.all([
      adminClient
        .from('profiles')
        .select('display_name, timezone, onboarding_completed_at')
        .eq('user_id', userId)
        .single(),
      adminClient
        .from('user_settings')
        .select('theme, in_app_notifications_enabled, preferences')
        .eq('user_id', userId)
        .single(),
      adminClient.from('timeline_entries').select('title').eq('user_id', userId),
    ]);

    expect(profRes.data?.display_name).toBe('Prince Esteban');
    expect(profRes.data?.timezone).toBe('Asia/Manila');
    expect(profRes.data?.onboarding_completed_at).not.toBeNull();
    expect(setRes.data?.theme).toBe('dark');
    expect(setRes.data?.in_app_notifications_enabled).toBe(true);
    const prefs = setRes.data?.preferences as { onboarding?: { status?: string; skippedSteps?: string[] } };
    expect(prefs?.onboarding?.status).toBe('completed');
    expect(prefs?.onboarding?.skippedSteps).toContain('permission');
    expect(entryRes.data?.map((e) => e.title)).toContain('My very first LIFELOG memory');
  });
});
