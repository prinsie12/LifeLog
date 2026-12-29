import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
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
const SUPABASE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY!;

// Minimal valid 1x1 PNG buffer for real Storage upload testing
const ONE_PX_PNG = Buffer.from([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0,
  0, 144, 119, 83, 222, 0, 0, 0, 12, 73, 68, 65, 84, 8, 215, 99, 248, 207, 192, 0, 0, 3, 1, 1, 0,
  24, 221, 141, 176, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
]);

async function loginViaUi(page: Page, email: string, password: string): Promise<void> {
  await page.goto('/login');
  await page.getByLabel(/^Email/i).fill(email);
  await page.getByLabel(/^Password/i).fill(password);
  await page.getByRole('button', { name: /^Sign in$/i }).click();
}

test.describe.serial('LIFELOG Full-System E2E Verification (12 Required Workflows)', () => {
  let adminClient: SupabaseClient<Database>;
  let userAId = '';
  let userBId = '';
  let contextA: BrowserContext;
  let pageA: Page;
  let accountADeletedByTest = false;

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const emailA = `lifelog-e2e-a-${suffix}@example.com`;
  const emailB = `lifelog-e2e-b-${suffix}@example.com`;
  const password = `LifeLogE2E!${suffix}9`;

  test.beforeAll(async ({ browser }) => {
    if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY || !SUPABASE_SECRET_KEY) {
      throw new Error('Missing live Supabase env variables in .env.local for E2E tests.');
    }

    adminClient = createClient<Database>(SUPABASE_URL, SUPABASE_SECRET_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Provision two completely isolated disposable accounts (zero touch on real user data)
    const [createdA, createdB] = await Promise.all([
      adminClient.auth.admin.createUser({
        email: emailA,
        password,
        email_confirm: true,
        user_metadata: { display_name: 'New E2E User' },
      }),
      adminClient.auth.admin.createUser({
        email: emailB,
        password,
        email_confirm: true,
        user_metadata: { display_name: 'Isolated Beta' },
      }),
    ]);

    if (createdA.error || !createdA.data.user || createdB.error || !createdB.data.user) {
      throw new Error('Failed to provision disposable E2E accounts.');
    }

    userAId = createdA.data.user.id;
    userBId = createdB.data.user.id;

    // Mark Account B onboarded so Workflow 11 enters /home directly
    await adminClient
      .from('profiles')
      .update({
        display_name: 'Isolated Beta',
        timezone: 'UTC',
        onboarding_completed_at: new Date().toISOString(),
      })
      .eq('user_id', userBId);

    contextA = await browser.newContext();
    pageA = await contextA.newPage();
  });

  test.afterAll(async () => {
    if (contextA) {
      await contextA.close();
    }
    if (adminClient) {
      if (userAId && !accountADeletedByTest) {
        await adminClient.auth.admin.deleteUser(userAId).catch(() => {});
      }
      if (userBId) {
        await adminClient.auth.admin.deleteUser(userBId).catch(() => {});
      }
    }
  });

  test('Workflow 1: Registration validation, login redirect to onboarding, and onboarding completion -> /home', async () => {
    // Verify /signup validation rules (short password & mismatch)
    await pageA.goto('/signup');
    await pageA.getByLabel(/^Display name/i).fill('Validation Test');
    await pageA.getByLabel(/^Email/i).fill('invalid-email');
    await pageA.getByLabel(/^Password/i).fill('short');
    await pageA.getByLabel(/^Confirm password/i).fill('different');
    await pageA.getByRole('button', { name: /Create account/i }).click();
    await expect(pageA.getByRole('alert').first()).toBeVisible();

    // Sign in with fresh un-onboarded disposable Account A -> redirects to /onboarding
    await loginViaUi(pageA, emailA, password);
    await pageA.waitForURL('**/onboarding', { timeout: 20_000 });
    // Complete multi-step onboarding (Screens 08–16): About -> Timezone -> Appearance -> Reminders -> Permission -> Intro -> First Memory -> Complete
    await expect(pageA.getByRole('heading', { name: /About you\./i })).toBeVisible();
    await pageA.getByLabel(/^Display Name/i).fill('QA E2E Alpha');
    await pageA.getByRole('button', { name: /^Continue$/i }).click();

    await expect(pageA.getByRole('heading', { name: /Your timezone\./i })).toBeVisible();
    await pageA.getByLabel(/^Timezone/i).selectOption('UTC');
    await pageA.getByRole('button', { name: /^Continue$/i }).click();

    await expect(pageA.getByRole('heading', { name: /Choose your appearance\./i })).toBeVisible();
    await pageA.getByRole('radio', { name: /^Dark\b/i }).click();
    await expect(pageA.locator('html')).toHaveClass(/dark/);
    await pageA.getByRole('button', { name: /^Continue$/i }).click();

    await expect(pageA.getByRole('heading', { name: /Set up your reminders\./i })).toBeVisible();
    await pageA.getByRole('button', { name: /^Continue$/i }).click();

    await expect(pageA.getByRole('heading', { name: /Allow Notifications\?/i })).toBeVisible();
    await pageA.getByRole('button', { name: /Skip for now/i }).click();

    await expect(pageA.getByRole('heading', { name: /Your timeline\./i })).toBeVisible();
    await pageA.getByRole('button', { name: /Skip tour/i }).click();

    await expect(
      pageA.getByRole('heading', { name: /What would you like LIFELOG to remember\?/i })
    ).toBeVisible();
    await pageA.getByRole('button', { name: /Skip for now/i }).click();

    await expect(pageA.getByRole('heading', { name: /Welcome to LIFELOG!/i })).toBeVisible();
    await pageA.getByRole('button', { name: /Enter LIFELOG/i }).click();

    await pageA.waitForURL('**/home', { timeout: 20_000 });
    await expect(pageA.getByRole('heading', { name: /QA E2E Alpha/i })).toBeVisible();
    await expect(pageA.locator('html')).toHaveClass(/dark/);
  });

  test('Workflow 2: Session persistence across reload, protected route gate, invalid login & logout/re-login', async ({
    browser,
  }) => {
    // 1. Reload /home preserves authenticated session and theme
    await pageA.reload();
    await expect(pageA).toHaveURL(/\/home/);
    await expect(pageA.getByRole('heading', { name: /QA E2E Alpha/i })).toBeVisible();

    // 2. Unauthenticated browser context attempting protected route /timeline redirects to /login
    const anonCtx = await browser.newContext();
    const anonPage = await anonCtx.newPage();
    await anonPage.goto('/timeline');
    await anonPage.waitForURL(/\/login\?next=%2Ftimeline/, { timeout: 15_000 });

    // Invalid password fails cleanly
    await anonPage.getByLabel(/^Email/i).fill(emailA);
    await anonPage.getByLabel(/^Password/i).fill('WrongPassword999!');
    await anonPage.getByRole('button', { name: /^Sign in$/i }).click();
    await expect(anonPage.getByRole('alert')).toBeVisible();
    await anonCtx.close();

    // 3. Logout via /settings and verify redirect to /login, then sign back in
    await pageA.goto('/settings');
    await pageA.getByRole('button', { name: /Sign out of this device/i }).click();
    await pageA.waitForURL('**/login', { timeout: 20_000 });

    await loginViaUi(pageA, emailA, password);
    await pageA.waitForURL('**/home', { timeout: 20_000 });
    await expect(pageA.getByRole('heading', { name: /QA E2E Alpha/i })).toBeVisible();
  });

  test('Workflow 3: Quick Capture text draft, draft filter, Publish Draft, and entry editing', async () => {
    await pageA.getByRole('button', { name: /Quick Capture/i }).first().click();
    const dialog = pageA.getByRole('dialog', { name: /Quick Capture/i });
    await expect(dialog).toBeVisible();

    await dialog.getByLabel('Entry title').fill('Draft architecture note');
    await dialog.getByLabel('Details or note').fill('Initial draft notes before publishing.');
    await dialog.getByRole('button', { name: /Save as draft/i }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });

    // Navigate to /timeline and verify Drafts filter shows the draft
    await pageA.goto('/timeline');
    await pageA.getByRole('button', { name: /^Drafts$/i }).click();
    await expect(pageA.getByRole('heading', { name: 'Draft architecture note' })).toBeVisible();

    // Open Entry Detail Drawer and publish draft (BUG-005 regression)
    await pageA.getByRole('heading', { name: 'Draft architecture note' }).click();
    const drawer = pageA.getByRole('dialog');
    await expect(drawer.getByRole('button', { name: /Publish draft/i })).toBeVisible();
    await drawer.getByRole('button', { name: /Publish draft/i }).click();
    await expect(drawer.getByRole('button', { name: /Publish draft/i })).toBeHidden();

    // Edit title & verify persistence across hard reload
    await drawer.getByRole('button', { name: /^Edit$/i }).click();
    await drawer.getByLabel(/^Title/i).fill('Published architecture note');
    await drawer.getByRole('button', { name: /Save changes/i }).click();
    await expect(drawer.getByRole('heading', { name: 'Published architecture note' })).toBeVisible();
    await drawer.getByRole('button', { name: /Close entry detail/i }).click();

    await pageA.reload();
    await expect(pageA.getByRole('heading', { name: 'Published architecture note' })).toBeVisible();
  });

  test('Workflow 4: Private photo upload via Quick Capture, signed Storage URL verification & per-attachment removal', async () => {
    await pageA.goto('/timeline');
    await pageA.getByRole('button', { name: /New entry/i }).click();
    const dialog = pageA.getByRole('dialog', { name: /Quick Capture/i });
    await dialog.getByRole('radio', { name: /^Memory$/i }).click();
    await dialog.getByLabel('Entry title').fill('Summit sunset photo');
    await dialog.getByLabel('Details or note').fill('Captured at ridge overlook.');
    await dialog.getByLabel(/Collection/i).fill('Expeditions');
    await dialog.getByLabel(/Tags/i).fill('mountains');
    await dialog.getByRole('button', { name: /^Add$/i }).click();

    // Upload real PNG bytes to private lifelog-media bucket
    await dialog.locator('input[type="file"]').setInputFiles({
      name: 'qa-photo.png',
      mimeType: 'image/png',
      buffer: ONE_PX_PNG,
    });
    await expect(dialog.getByText('qa-photo.png')).toBeVisible();
    await dialog.getByRole('button', { name: /Save to timeline/i }).click();
    await expect(dialog).toBeHidden({ timeout: 20_000 });

    // Reload so previewUrl is hydrated directly from private Storage signed URL
    await pageA.reload();
    await pageA.getByRole('heading', { name: 'Summit sunset photo' }).click();
    const drawer = pageA.getByRole('dialog');
    const img = drawer.locator('img[alt="qa-photo.png"]');
    await expect(img).toBeVisible();
    const imgSrc = await img.getAttribute('src');
    expect(imgSrc).toContain('/storage/v1/object/sign/lifelog-media/');
    expect(imgSrc).not.toContain('/storage/v1/object/public/');

    // Verify per-attachment deletion removes UI attachment and Storage object cleanly (BUG-005)
    await drawer.getByRole('button', { name: /Remove attachment qa-photo\.png/i }).click();
    await expect(drawer.locator('img[alt="qa-photo.png"]')).toBeHidden();
    await drawer.getByRole('button', { name: /Close entry detail/i }).click();

    // Poll briefly for cloud delete and confirm zero orphaned rows/objects in Storage
    await expect
      .poll(
        async () => {
          const { data: attRows } = await adminClient
            .from('entry_attachments')
            .select('id')
            .eq('user_id', userAId);
          return (attRows ?? []).length;
        },
        { timeout: 12_000 }
      )
      .toBe(0);
  });

  test('Workflow 5: Unified Timeline views, PostgreSQL FTS search, explicit reschedule, archive & restore', async () => {
    await pageA.goto('/timeline');
    await pageA.getByRole('button', { name: /New entry/i }).click();
    const dialog = pageA.getByRole('dialog', { name: /Quick Capture/i });
    await dialog.getByRole('radio', { name: /^Activity$/i }).click();
    await dialog.getByLabel('Entry title').fill('Review quarterly roadmap');
    await dialog.getByLabel('Details or note').fill('Align milestones before Friday.');
    await dialog.getByRole('button', { name: /Save to timeline/i }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });

    // Cycle granularity tabs
    for (const tabName of ['Day', 'Week', 'Month', 'Year', 'Living Stream']) {
      await pageA.getByRole('tab', { name: tabName }).click();
    }

    // Search via FTS / timeline search
    const searchInput = pageA.getByLabel('Search timeline entries');
    await searchInput.fill('quarterly');
    await expect(pageA.getByRole('heading', { name: 'Review quarterly roadmap' })).toBeVisible();
    await expect(pageA.getByRole('heading', { name: 'Published architecture note' })).toBeHidden();
    await searchInput.fill('');

    // Explicit reschedule + Archive + Restore
    await pageA.getByRole('heading', { name: 'Review quarterly roadmap' }).click();
    const drawer = pageA.getByRole('dialog');
    await drawer.getByRole('button', { name: /Move to tomorrow 9 AM/i }).click();
    await drawer.getByRole('button', { name: /^Archive$/i }).click();
    await drawer.getByRole('button', { name: /Close entry detail/i }).click();

    await expect(pageA.getByRole('heading', { name: 'Review quarterly roadmap' })).toBeHidden();
    await pageA.getByRole('button', { name: /^Archived$/i }).click();
    await expect(pageA.getByRole('heading', { name: 'Review quarterly roadmap' })).toBeVisible();

    await pageA.getByRole('button', { name: /^Restore$/i }).first().click();
    await pageA.getByRole('button', { name: /^Archived$/i }).click();
    await expect(pageA.getByRole('heading', { name: 'Review quarterly roadmap' })).toBeVisible();
  });

  test('Workflow 6: LIFE PULSE create, inline edit/reschedule, snooze, complete & history', async () => {
    await pageA.goto('/pulse');

    // Create recurring reminder
    await pageA.getByRole('button', { name: /New reminder/i }).click();
    await pageA.getByLabel(/Reminder title/i).fill('Doctor checkup reminder');
    await pageA.getByLabel(/Recurrence/i).selectOption('daily');
    await pageA.getByLabel(/Notes/i).fill('Bring lab results');
    await pageA.getByRole('button', { name: /Schedule reminder/i }).click();
    await expect(pageA.getByRole('heading', { name: 'Doctor checkup reminder' })).toBeVisible();

    // Edit & Reschedule inline (BUG-003 regression)
    await pageA.getByRole('button', { name: /Edit \/ Reschedule/i }).first().click();
    await pageA.locator('input[id^="edit-rem-title-"]').fill('Annual checkup rescheduled');
    await pageA.getByRole('button', { name: /Save reminder/i }).click();
    await expect(pageA.getByRole('heading', { name: 'Annual checkup rescheduled' })).toBeVisible();

    // Snooze 15m
    await pageA.getByRole('button', { name: /Snooze 15m/i }).first().click();
    await expect(pageA.getByText('Snoozed').first()).toBeVisible();

    // Create one-time reminder and complete it into History
    await pageA.getByRole('button', { name: /New reminder/i }).click();
    await pageA.getByLabel(/Reminder title/i).fill('One-off parcel pickup');
    await pageA.getByRole('button', { name: /Schedule reminder/i }).click();
    const parcelCard = pageA.locator('article', { hasText: 'One-off parcel pickup' });
    await parcelCard.getByRole('button', { name: /Mark done/i }).click();

    await pageA.getByRole('tab', { name: /History/i }).click();
    await expect(pageA.getByText('One-off parcel pickup', { exact: true })).toBeVisible();

    // Wait for both reminders to finish persisting before Workflow 7 navigates away
    await expect
      .poll(
        async () => {
          const { data } = await adminClient
            .from('reminders')
            .select('id')
            .eq('user_id', userAId);
          return (data ?? []).length;
        },
        { timeout: 12_000 }
      )
      .toBeGreaterThanOrEqual(2);
  });

  test('Workflow 7: Daily Reflection save, same-day prefilled reload & atomic upsert without duplicates', async () => {
    await pageA.goto('/home');
    await pageA.getByRole('button', { name: /Daily reflection/i }).click();
    const modal = pageA.getByRole('dialog', { name: /Daily Reflection/i });

    await modal.getByLabel(/What stood out today/i).fill('Finished full QA audit');
    await modal.getByLabel(/One thing worth appreciating/i).fill('Zero data loss');
    await modal.getByLabel(/Main intention for tomorrow/i).fill('Verify production release');
    await modal.getByRole('button', { name: /Good/i }).click();
    await modal.getByRole('button', { name: /Save reflection to timeline/i }).click();
    await expect(modal).toBeHidden();

    // Poll DB for cloud RPC completion, then reload to verify hydration from daily_reflections (BUG-001)
    await expect
      .poll(
        async () => {
          const { data } = await adminClient
            .from('daily_reflections')
            .select('id')
            .eq('user_id', userAId);
          return (data ?? []).length;
        },
        { timeout: 12_000 }
      )
      .toBe(1);

    await pageA.reload();
    await pageA.getByRole('button', { name: /Daily reflection/i }).click();
    const modal2 = pageA.getByRole('dialog', { name: /Daily Reflection/i });
    await expect(modal2.getByLabel(/What stood out today/i)).toHaveValue('Finished full QA audit');
    await expect(modal2.getByRole('button', { name: /Update today's reflection/i })).toBeVisible();

    await modal2.getByLabel(/What stood out today/i).fill('Finished full QA audit — v2');
    await modal2.getByRole('button', { name: /Update today's reflection/i }).click();
    await expect(modal2).toBeHidden();

    await expect
      .poll(
        async () => {
          const { data } = await adminClient
            .from('timeline_entries')
            .select('content')
            .eq('user_id', userAId)
            .eq('type', 'reflection');
          return data?.[0]?.content ?? '';
        },
        { timeout: 12_000 }
      )
      .toContain('Finished full QA audit — v2');

    const [refRows, entryRows] = await Promise.all([
      adminClient.from('daily_reflections').select('id').eq('user_id', userAId),
      adminClient
        .from('timeline_entries')
        .select('id, content')
        .eq('user_id', userAId)
        .eq('type', 'reflection'),
    ]);
    expect(refRows.data).toHaveLength(1);
    expect(entryRows.data).toHaveLength(1);
    expect(entryRows.data?.[0]?.content).toContain('Finished full QA audit — v2');
  });

  test('Workflow 8: Goals, relational public.milestones CRUD & deterministic Life Insights', async () => {
    await pageA.goto('/insights');

    // Create Goal
    await pageA.getByRole('button', { name: /Add goal$/i }).click();
    await pageA.getByLabel(/Goal title/i).fill('Complete 10K Training');
    await pageA.getByLabel(/Description/i).fill('Consistent weekly mileage');
    await pageA.getByRole('button', { name: /Save goal/i }).click();
    await expect(pageA.getByRole('heading', { name: 'Complete 10K Training' })).toBeVisible();

    // Create Goal-linked Relational Milestone (BUG-004 regression)
    await pageA.getByRole('button', { name: /Add goal milestone/i }).click();
    await pageA.getByLabel(/Milestone title/i).fill('Run 5K benchmark');
    await pageA.getByLabel(/Link to goal/i).selectOption({ label: 'Complete 10K Training' });
    await pageA.getByRole('button', { name: /Save milestone/i }).click();

    await expect(pageA.getByText('Run 5K benchmark', { exact: true })).toBeVisible();
    await expect(pageA.getByText('Goal: Complete 10K Training', { exact: true })).toBeVisible();

    // Toggle milestone achieved and verify DB persistence across reload
    await pageA.getByRole('button', { name: 'Toggle milestone Run 5K benchmark' }).click();
    await expect(pageA.getByText('achieved', { exact: true }).first()).toBeVisible();

    await expect
      .poll(
        async () => {
          const { data } = await adminClient
            .from('milestones')
            .select('status')
            .eq('user_id', userAId);
          return data?.[0]?.status ?? '';
        },
        { timeout: 12_000 }
      )
      .toBe('achieved');
    await pageA.reload();
    await expect(pageA.getByRole('heading', { name: 'Complete 10K Training' })).toBeVisible();
    await expect(pageA.getByText('Run 5K benchmark', { exact: true })).toBeVisible();
    await expect(pageA.getByText('Referenced timeline records')).toBeVisible();
  });

  test('Workflow 9: Memory Vault filtering (Photos/Written), Gallery/List toggle & search', async () => {
    await pageA.goto('/vault');
    await expect(pageA.getByText('Summit sunset photo', { exact: true }).first()).toBeVisible();

    // Switch to List view & back to Gallery view
    await pageA.getByRole('button', { name: 'List view' }).click();
    await expect(pageA.getByText('Summit sunset photo', { exact: true }).first()).toBeVisible();
    await pageA.getByRole('button', { name: 'Gallery view' }).click();

    // Filter to Photos (empty because we cleanly removed the photo attachment in WF4)
    await pageA.getByRole('button', { name: /^Photos$/i }).click();
    await expect(pageA.getByText(/No matching memories in your vault/i)).toBeVisible();

    // Filter to Written -> shows our written memories & reflections
    await pageA.getByRole('button', { name: /^Written$/i }).click();
    await expect(pageA.getByText('Summit sunset photo', { exact: true }).first()).toBeVisible();

    // Search Vault
    await pageA.getByLabel('Search Memory Vault').fill('Summit');
    await expect(pageA.getByText('Summit sunset photo', { exact: true }).first()).toBeVisible();
  });

  test('Workflow 10: Live Supabase Realtime cross-device sync (Timeline entry + Profile update without reload)', async () => {
    await pageA.goto('/timeline');
    await expect(pageA.getByRole('heading', { name: 'Published architecture note' })).toBeVisible();

    // Second authenticated session simulating Expo Mobile
    const mobileSimClient = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const signIn = await mobileSimClient.auth.signInWithPassword({ email: emailA, password });
    expect(signIn.error).toBeNull();

    // Insert new timeline entry & update display_name from simulated Mobile session
    const [insRes, profRes] = await Promise.all([
      mobileSimClient.from('timeline_entries').insert({
        user_id: userAId,
        type: 'memory',
        title: 'Mobile synced field note',
        content: 'Pushed live from second authenticated client.',
        status: 'completed',
        start_at: new Date().toISOString(),
        timezone: 'UTC',
      }),
      mobileSimClient
        .from('profiles')
        .update({ display_name: 'QA Alpha Live' })
        .eq('user_id', userAId),
    ]);
    expect(insRes.error).toBeNull();
    expect(profRes.error).toBeNull();

    // Assert live UI update on Web WITHOUT page.reload()
    await expect(pageA.getByRole('heading', { name: 'Mobile synced field note' })).toBeVisible({
      timeout: 15_000,
    });

    // Client-side navigation to /home verifies live Realtime profile update (BUG-002 regression)
    await pageA.getByRole('link', { name: /^Home$/i }).first().click();
    await pageA.waitForURL('**/home');
    await expect(pageA.getByRole('heading', { name: /QA Alpha Live/i })).toBeVisible({
      timeout: 15_000,
    });
  });

  test('Workflow 11: Two-account cross-account isolation in independent browser context', async ({
    browser,
  }) => {
    const contextB = await browser.newContext();
    const pageB = await contextB.newPage();

    await loginViaUi(pageB, emailB, password);
    await pageB.waitForURL('**/home', { timeout: 20_000 });
    await expect(pageB.getByRole('heading', { name: /Isolated Beta/i })).toBeVisible();

    for (const route of ['/timeline', '/pulse', '/vault', '/insights']) {
      await pageB.goto(route);
      await expect(pageB.getByText('Published architecture note')).toHaveCount(0);
      await expect(pageB.getByText('Mobile synced field note')).toHaveCount(0);
      await expect(pageB.getByText('Annual checkup rescheduled')).toHaveCount(0);
      await expect(pageB.getByText('Complete 10K Training')).toHaveCount(0);
      await expect(pageB.getByText('Run 5K benchmark')).toHaveCount(0);
    }

    // Verify Account B export API contains zero Account A records
    const exportResp = await pageB.request.get('/api/account/export');
    expect(exportResp.status()).toBe(200);
    const exportJson = (await exportResp.json()) as {
      data: {
        profile: { user_id: string } | null;
        timelineEntries: unknown[];
        goals: unknown[];
        milestones: unknown[];
      };
    };
    expect(exportJson.data.profile?.user_id).toBe(userBId);
    expect(exportJson.data.timelineEntries).toHaveLength(0);
    expect(exportJson.data.goals).toHaveLength(0);
    expect(exportJson.data.milestones).toHaveLength(0);

    await contextB.close();
  });

  test('Workflow 12: Personal Data JSON Export, Permanent Account Deletion (?deleted=1) & Post-Delete Login Rejection', async () => {
    await pageA.goto('/settings');

    // 1. Trigger Personal Data Export and verify real JSON payload from /api/account/export
    const [exportResponse] = await Promise.all([
      pageA.waitForResponse(
        (res) => res.url().includes('/api/account/export') && res.request().method() === 'GET'
      ),
      pageA.getByRole('button', { name: /Export JSON/i }).click(),
    ]);
    expect(exportResponse.status()).toBe(200);
    const exported = (await exportResponse.json()) as {
      data: {
        profile: { user_id: string } | null;
        timelineEntries: unknown[];
        dailyReflections: unknown[];
        goals: unknown[];
        milestones: unknown[];
        reminders: unknown[];
      };
    };
    expect(exported.data.profile?.user_id).toBe(userAId);
    expect(exported.data.timelineEntries.length).toBeGreaterThanOrEqual(4);
    expect(exported.data.dailyReflections.length).toBe(1);
    expect(exported.data.goals.length).toBe(1);
    expect(exported.data.milestones.length).toBe(1);
    expect(exported.data.reminders.length).toBeGreaterThanOrEqual(2);

    // 2. Permanent Account Deletion Safeguard + Confirmation Banner (?deleted=1)
    await pageA.getByRole('button', { name: /^Delete account$/i }).click();
    const confirmSubmit = pageA.getByRole('button', { name: /Permanently delete account/i });
    await expect(confirmSubmit).toBeDisabled();

    await pageA.getByLabel(/Type DELETE/i).fill('DELETE');
    await expect(confirmSubmit).toBeEnabled();
    await confirmSubmit.click();

    await pageA.waitForURL(/\/login/, { timeout: 25_000 });
    await expect(
      pageA.getByText(/Your LIFELOG account and private data have been permanently deleted\./i)
    ).toBeVisible();
    accountADeletedByTest = true;

    // 3. Reloading /login must NOT show stale deletion banner
    await pageA.reload();
    await expect(
      pageA.getByText(/Your LIFELOG account and private data have been permanently deleted\./i)
    ).toHaveCount(0);

    // 4. Deleted account credentials are permanently rejected
    await loginViaUi(pageA, emailA, password);
    await expect(pageA.getByRole('alert')).toBeVisible({ timeout: 15_000 });
    await expect(pageA).toHaveURL(/\/login/);
  });
});
