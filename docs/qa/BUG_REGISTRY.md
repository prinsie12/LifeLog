# LIFELOG — Centralized QA Bug Registry

**Audit Baseline:** `5db451e` (`main`)  
**Updated:** 2026-12-29  
**Total Defects Discovered & Remediated:** **13** (`1` P0, `6` P1, `5` P2, `1` P3) — **0 Open Defects Remaining**

Severity scale:
- **P0 (Critical):** Auth bypass, cross-account exposure, data corruption, unintended permanent deletion, total browser runtime failure of core persistence/Realtime.
- **P1 (High):** Major feature broken, important data cannot be saved/updated, reminder/reflection reliability failure, missing core CRUD or cross-platform live state corruption.
- **P2 (Medium):** Partial feature failure, timezone/calculation divergence, incomplete workflows, missing E2E coverage.
- **P3 (Low):** Minor UI/UX gaps, secondary convenience controls, dependency hygiene.

---

## Summary Table

| Bug ID | Severity | Feature | Platform | Final Status |
|---|---|---|---|---|
| **BUG-000** | **P0** | Browser Client Components failed to read `NEXT_PUBLIC_SUPABASE_*` due to dynamic parameter access in `src/lib/env.ts` (blocking all browser Supabase mutations & Realtime) | Web | `BROKEN — FIXED AND RETESTED` |
| **BUG-001** | **P1** | Daily Reflection same-day re-submission crashed with Postgres `23505` / `42P10` & lacked read/edit UI | DB + Web + Mobile | `BROKEN — FIXED AND RETESTED` |
| **BUG-002** | **P1** | Web `WorkspaceProvider` clobbered live `profile`/`settings` with stale SSR props & omitted them from Realtime sync | Web | `BROKEN — FIXED AND RETESTED` |
| **BUG-003** | **P1** | Missing Reminder Edit & Reschedule UI/actions | Web + Mobile | `BROKEN — FIXED AND RETESTED` |
| **BUG-004** | **P1** | Relational `public.milestones` table completely disconnected from Web & Mobile UIs (and initial status mapped `'upcoming'` instead of DB CHECK `'planned'`) | Web + Mobile | `BROKEN — FIXED AND RETESTED` |
| **BUG-005** | **P2** | Draft entries could not be published (`isDraft -> false`), attachments could not be removed individually, and Quick Capture modal closed before upload completed | Web + Mobile | `BROKEN — FIXED AND RETESTED` |
| **BUG-006** | **P2** | Missing Password Recovery ("Forgot password") and in-app Password Change on Mobile | Mobile | `BROKEN — FIXED AND RETESTED` |
| **BUG-007** | **P2** | Client `approveSuggestion` hardcoded reminder creation and bypassed atomic server allowlist `/api/ai/suggestions/[id]/decision` | Web + Mobile | `BROKEN — FIXED AND RETESTED` |
| **BUG-008** | **P2** | Mobile date grouping, On This Day, Calendar, Vault, and Insights ignored configured `profile.timezone` (used device local time) | Mobile | `BROKEN — FIXED AND RETESTED` |
| **BUG-009** | **P2** | Missing automated Playwright E2E suite covering all 12 required workflows | Web / QA | `BROKEN — FIXED AND RETESTED` |
| **BUG-010** | **P3** | On This Day hidden entries had no unhide toggle; expired signed URLs (>1h) not refreshed; `web-push` in production `dependencies` instead of `devDependencies` | Web + Mobile | `BROKEN — FIXED AND RETESTED` |
| **BUG-011** | **P1** | `DailyReflectionModal` opened before cloud hydration completed stayed blank instead of populating today's saved reflection | Web + Mobile | `BROKEN — FIXED AND RETESTED` |
| **BUG-012** | **P1** | `EntryDetailDrawer` keyed by `entry.id + entry.updatedAt` remounted and wiped the open Edit form whenever Supabase Realtime echoed back Postgres's `updated_at` | Web | `BROKEN — FIXED AND RETESTED` |

---

## Detailed Defect Records

### BUG-000 — Next.js Browser Bundle Failed to Inline `NEXT_PUBLIC_SUPABASE_*` Env Vars (P0)
- **Severity:** **P0 (Critical)**
- **Platform:** Web (Browser Client Components)
- **Discovery Source:** Real-browser Playwright E2E execution (Workflow 3) — missed by Node-based Vitest tests because Node evaluates `process.env` dynamically at runtime while Next.js Turbopack/Webpack only statically replaces literal `process.env.NEXT_PUBLIC_*` property accesses in client bundles.
- **Reproduction:** Sign in on Web (`/home`), open Quick Capture, and click `Save as draft` or `Save to timeline`.
- **Expected:** Browser Supabase client initializes using `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, persists the entry to PostgreSQL, and subscribes to Supabase Realtime.
- **Actual:** Browser threw `Supabase client is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local.` on every client-side Supabase call.
- **Root Cause:** `src/lib/env.ts` defaulted `source = process.env` and accessed `source.NEXT_PUBLIC_SUPABASE_URL`, defeating static build-time inlining in browser bundles.
- **Actual Repair:** Added `readDefaultPublicEnvSource()` using direct static literal accesses (`process.env.NEXT_PUBLIC_APP_URL`, `process.env.NEXT_PUBLIC_SUPABASE_URL`, `process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY`) and removed `= process.env` parameter defaults on `getPublicEnv`, `getSupabasePublicConfig`, and `requireSupabasePublicConfig`.
- **Regression Tests:** `tests/unit/env.test.ts` (static literal access guard test) + Playwright E2E Workflows 3–12 in `tests/e2e/lifelog-e2e.spec.ts`.
- **Final Status:** `BROKEN — FIXED AND RETESTED`

### BUG-001 — Same-Day Daily Reflection Crashes (`23505`/`42P10`) & Missing Read/Edit Flow
- **Severity:** **P1 (High)**
- **Platform:** Database RPC + Web + Mobile
- **Root Cause:** `save_daily_reflection` originally conflicted on `(user_id, entry_id)` while `daily_reflections` lacked a unique index on `(user_id, reflection_date)`. Same-day edits generated new UUIDs and risked duplicate reflection timeline entries; clients never hydrated `daily_reflections` for pre-filled editing and `daily_reflections` was omitted from `supabase_realtime`.
- **Actual Repair:**
  - Applied live additive migrations `20261229031141_stage_qa_reflection_upsert_and_realtime.sql` and `20261229032804_stage_qa_daily_reflections_unique_date.sql`: replaced non-unique `daily_reflections_user_date_idx` with unique index `daily_reflections_user_date_unique_idx` on `(user_id, reflection_date)`, updated `save_daily_reflection` to lock and reuse existing `(user_id, reflection_date)` & linked `timeline_entries` row atomically, and added `daily_reflections`, `entry_tags`, `ai_related_dismissals`, and `notification_subscriptions` to `supabase_realtime`.
  - Hydrated `dailyReflections` into Web (`src/lib/supabase/workspace-sync.ts`, `workspace-provider.tsx`, `daily-reflection-modal.tsx`) and Mobile (`mobile/src/lib/cloud-sync.ts`, `WorkspaceContext.tsx`, `DailyReflectionModal.tsx`) so reopening on the same day pre-populates answers and mood.
- **Regression Tests:** `tests/integration/daily-reflection-parity.test.ts` (3/3 PASS), `tests/integration/qa/qa-remediation-and-realtime.test.ts` (`BUG-001` test PASS), Playwright E2E Workflow 7.
- **Final Status:** `BROKEN — FIXED AND RETESTED`

### BUG-002 — Web Profile & Settings Clobbered by Stale SSR Props & Missing from Realtime Sync
- **Severity:** **P1 (High)**
- **Platform:** Web
- **Root Cause:** `fetchSupabaseWorkspaceData` did not fetch live `profiles`/`user_settings`, `REALTIME_SYNC_TABLES` omitted `profiles`/`user_settings`/`milestones`/`daily_reflections`, and `WorkspaceProvider` overwrote hydrated `cloudState.profile`/`settings` with SSR props.
- **Actual Repair:** Updated `src/lib/supabase/workspace-sync.ts` to query live `profiles` and `user_settings` and subscribe to all 15 Realtime tables; updated `src/components/providers/workspace-provider.tsx` to prefer live `cloudState` once hydrated; updated `src/features/auth/components/settings-panel.tsx` to sync workspace context and `router.refresh()` immediately on save.
- **Regression Tests:** `tests/integration/qa/qa-remediation-and-realtime.test.ts` (live Realtime test PASS), Playwright E2E Workflow 10.
- **Final Status:** `BROKEN — FIXED AND RETESTED`

### BUG-003 — Missing Reminder Edit & Reschedule UI on Web and Mobile
- **Severity:** **P1 (High)**
- **Platform:** Web + Mobile
- **Root Cause:** Only create/snooze/complete/dismiss/delete actions were wired into the LIFE PULSE views.
- **Actual Repair:** Implemented `updateReminder` on Web (`src/components/providers/workspace-provider.tsx`) and Mobile (`mobile/src/context/WorkspaceContext.tsx`, including Expo local notification cancellation & re-scheduling) and added monochrome inline Edit/Reschedule forms in `src/features/reminders/components/life-pulse-view.tsx` and `mobile/src/screens/PulseScreen.tsx`.
- **Regression Tests:** Playwright E2E Workflow 6 + Web/Mobile TypeScript & build checks.
- **Final Status:** `BROKEN — FIXED AND RETESTED`

### BUG-004 — Relational `public.milestones` Disconnected from Web & Mobile UIs
- **Severity:** **P1 (High)**
- **Platform:** Web + Mobile
- **Root Cause:** `public.milestones` existed in PostgreSQL (with `CHECK (status IN ('planned', 'achieved', 'archived'))`) and Stage N3 AI executor, but Web & Mobile Insights screens only queried `timeline_entries` of type `'milestone'`. Live integration testing during remediation also caught a status mismatch (`'upcoming'` vs DB `'planned'`), immediately corrected across both platforms.
- **Actual Repair:** Added `MilestoneItem` (`'planned' | 'achieved' | 'archived'`), live hydration, Realtime sync, and `createMilestone`/`updateMilestone`/`toggleMilestoneAchieved`/`deleteMilestone` across Web (`src/types/domain.ts`, `workspace-sync.ts`, `workspace-provider.tsx`, `life-insights-view.tsx`) and Mobile (`mobile/src/types/domain.ts`, `cloud-sync.ts`, `WorkspaceContext.tsx`, `InsightsScreen.tsx`).
- **Regression Tests:** `tests/integration/qa/qa-remediation-and-realtime.test.ts` (`BUG-004` CRUD + 2-account RLS test PASS), Playwright E2E Workflow 8.
- **Final Status:** `BROKEN — FIXED AND RETESTED`

### BUG-005 — Draft Publishing, Individual Attachment Deletion & Upload Feedback
- **Severity:** **P2 (Medium)**
- **Platform:** Web + Mobile
- **Root Cause:** No UI action flipped `isDraft -> false`, no per-attachment delete removed both Storage object and `entry_attachments` row, and Web `QuickCaptureModal` dismissed before awaiting attachment upload.
- **Actual Repair:** Added `publishDraftEntry` and `removeAttachmentFromEntry` (cleaning up private `lifelog-media` Storage object AND `entry_attachments` row) on Web and Mobile; added `createEntryAsync` and explicit `"Uploading & saving…"` / error retention state in `src/components/capture/quick-capture-modal.tsx`.
- **Regression Tests:** `tests/integration/qa/qa-remediation-and-realtime.test.ts` (`BUG-005` Storage zero-orphan test PASS), Playwright E2E Workflows 3 & 4.
- **Final Status:** `BROKEN — FIXED AND RETESTED`

### BUG-006 — Missing Password Recovery & Password Change on Mobile
- **Severity:** **P2 (Medium)**
- **Platform:** Mobile
- **Root Cause:** Password recovery and update flows were previously implemented only on Web.
- **Actual Repair:** Added `authRequestPasswordReset` and `authUpdatePassword` in `mobile/src/context/WorkspaceContext.tsx`, "Forgot password?" recovery flow in `mobile/src/screens/AuthOnboardingScreen.tsx`, and Change Password section in `mobile/src/screens/SettingsScreen.tsx`.
- **Regression Tests:** Mobile `tsc --noEmit` (`0` errors) + Expo Android Hermes bundle build verification (`HTTP 200`, `1028` modules).
- **Final Status:** `BROKEN — FIXED AND RETESTED`

### BUG-007 — Client `approveSuggestion` Bypassed Atomic Server Action Allowlist
- **Severity:** **P2 (Medium)**
- **Platform:** Web + Mobile
- **Root Cause:** Client providers constructed a reminder locally instead of delegating Supabase-mode approval directly to `POST /api/ai/suggestions/[id]/decision`.
- **Actual Repair:** Hydrated `actionType` & `executionStatus` on `ContextualSuggestionItem` and updated Web & Mobile `approveSuggestion` to delegate Supabase-mode approvals directly to `/api/ai/suggestions/[id]/decision` followed by workspace refresh.
- **Regression Tests:** `tests/integration/ai/stage-n3-ai-live.test.ts` (atomic allowlist execution & duplicate prevention PASS).
- **Final Status:** `BROKEN — FIXED AND RETESTED`

### BUG-008 — Mobile Date Grouping, On This Day & Insights Ignored `profile.timezone`
- **Severity:** **P2 (Medium)**
- **Platform:** Mobile
- **Root Cause:** `mobile/src/lib/dates.ts` and `mobile/src/lib/analytics.ts` relied on local `Date` getters instead of `Intl.DateTimeFormat(..., { timeZone })`.
- **Actual Repair:** Added `timeZone?: string` support across `mobile/src/lib/dates.ts` and `mobile/src/lib/analytics.ts` and threaded `state.profile.timezone` through `HomeScreen.tsx`, `TimelineScreen.tsx`, `CalendarScreen.tsx`, `VaultScreen.tsx`, `InsightsScreen.tsx`, and `DailyReflectionModal.tsx`.
- **Regression Tests:** `tests/unit/qa/analytics-and-timezone-parity.test.ts` (exact Web vs Mobile parity across `America/New_York` and `Asia/Manila` PASS).
- **Final Status:** `BROKEN — FIXED AND RETESTED`

### BUG-009 — Missing Automated Playwright E2E Suite (12 Workflows)
- **Severity:** **P2 (Medium)**
- **Platform:** Web / QA
- **Root Cause:** No Playwright harness or E2E specs existed prior to Stage QA.
- **Actual Repair:** Installed `@playwright/test` + Chromium, added `playwright.config.ts` and `"test:e2e": "playwright test"`, and implemented all 12 real-browser workflows in `tests/e2e/lifelog-e2e.spec.ts` using isolated disposable Supabase accounts.
- **Regression Tests:** `npm run test:e2e` (12/12 workflows).
- **Final Status:** `BROKEN — FIXED AND RETESTED`

### BUG-010 — On This Day Unhide Toggle, Signed URL Auto-Refresh & `web-push` Packaging
- **Severity:** **P3 (Low)**
- **Platform:** Web + Mobile
- **Root Cause:** Hidden On This Day entries had no UI restore control; Web signed URLs expired after 1h if a tab stayed open; `web-push` (used only for VAPID keygen in unit tests) was listed in runtime `dependencies`.
- **Actual Repair:** Added `unhideEntryFromOnThisDay` / `unhideFromOnThisDay` + "Show hidden (N)" controls on Web & Mobile Home; added 45-minute signed URL auto-refresh & visibility focus refresh in Web `workspace-provider.tsx`; moved `web-push` and `@types/web-push` from `dependencies` to `devDependencies` and updated ESM named imports in `tests/unit/pulse/*`.
- **Regression Tests:** `tests/unit/pulse/engine.test.ts` (10/10 PASS), `tests/unit/pulse/web-push-subscription.test.ts` (2/2 PASS), Web/Mobile builds.
- **Final Status:** `BROKEN — FIXED AND RETESTED`

### BUG-011 — `DailyReflectionModal` Cloud-Hydration Race Left Same-Day Form Blank
- **Severity:** **P1 (High)**
- **Platform:** Web + Mobile
- **Discovery Source:** Playwright E2E Workflow 7 (reloading `/home` and immediately clicking `Daily reflection`).
- **Root Cause:** `DailyReflectionModalContent` initialized form fields via lazy `useState` once on mount before `fetchSupabaseWorkspaceData()` resolved; when `existingToday` arrived milliseconds later, the form remained empty. Mobile also omitted `state.profile.timezone` when calling `callMobileReflectionAssist`.
- **Actual Repair:** Replaced one-shot `useState` initialization with React 19 derived draft overrides (`draft ?? existingToday`) in `src/components/capture/daily-reflection-modal.tsx` and guarded hydration in `mobile/src/components/DailyReflectionModal.tsx` (also passing `state.profile.timezone` to Mobile reflection assist) so today's saved reflection populates cleanly with zero cascading renders and never clobbers active user input.
- **Regression Tests:** Playwright E2E Workflow 7 (`PASS` — 15.7s).
- **Final Status:** `BROKEN — FIXED AND RETESTED`

### BUG-012 — `EntryDetailDrawer` Realtime `updatedAt` Remount Wiped Open Edit Form
- **Severity:** **P1 (High)**
- **Platform:** Web
- **Discovery Source:** Playwright E2E Workflow 3 (clicking `Publish draft` followed immediately by `Edit`).
- **Root Cause:** `EntryDetailDrawer` passed `key={`${entry.id}-${entry.updatedAt}`}` to `EntryDetailDrawerContent`. When Supabase Realtime echoed back Postgres's server-side `updated_at` trigger timestamp right after a mutation, React unmounted and remounted the drawer, resetting `isEditing = false` and discarding the user's open edit form.
- **Actual Repair:** Keyed `EntryDetailDrawerContent` solely by `key={entry.id}` and added `startEditing()` in `src/components/timeline/entry-detail-drawer.tsx` to snapshot the latest `entry` fields cleanly when entering edit mode.
- **Regression Tests:** Playwright E2E Workflow 3 (`PASS` — 23.8s).
- **Final Status:** `BROKEN — FIXED AND RETESTED`
