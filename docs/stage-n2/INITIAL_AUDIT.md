# LIFELOG — Stage N2 Initial Audit

**Audit Date:** 2026-12-28  
**Project Root:** `c:\LifeLogApp`  
**Live Supabase Project:** `LifeLog` (`nlrwdbcpnhvhkhprbudr`, `eu-west-1`, PostgreSQL 17.12)  
**Clients Inspected:** Next.js `16.5.3` Web PWA (`src/`) & Expo SDK `54` Mobile (`mobile/src/`)

---

## 1. Existing Architecture

- **Web PWA (`src/`):** Next.js 16 App Router (React 19.3.1, TypeScript 5.9.3 strict, Tailwind CSS v4), SSR session management via `src/proxy.ts` + `src/lib/supabase/proxy.ts`, browser client (`src/lib/supabase/client.ts`), RLS server client (`src/lib/supabase/server.ts`), and privileged server-only admin client (`src/lib/supabase/admin.ts`).
- **Mobile App (`mobile/src/`):** Expo SDK 54 (`expo@~54.0.38`, React Native `0.81.5`), `@supabase/supabase-js@2.121.0` with `AsyncStorage`, `expo-notifications@~0.32.17` for on-device local alerts, `expo-audio`, `expo-image-picker`, `expo-file-system`, and `expo-sharing`.
- **Design System:** Strict monochrome (`bryl-minimal-design`) Light/Dark/System tokens across both platforms.
- **PWA Assets (`public/`):** `public/manifest.webmanifest` and SVG icons exist. **No `public/sw.js` service worker exists yet.**
- **Security Headers (`next.config.ts`):** `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `X-DNS-Prefetch-Control`, `Permissions-Policy`, and production `Strict-Transport-Security`.
- **Git Working Tree:** `.git` is initialized on branch `main` with **0 commits**. Verified via `git check-ignore -v` that `.env`, `.env.local`, and `mobile/.env` are excluded from Git tracking.

---

## 2. Existing Reminder Execution Flow

### Web (`src/components/providers/workspace-provider.tsx` + `src/lib/supabase/workspace-sync.ts`)
- Creating a reminder inserts into `public.reminders` and immediately inserts a `"Reminder scheduled: ..."` row into `public.notifications`.
- Snooze, reschedule, dismiss, complete, and delete update `public.reminders` directly under user RLS.
- Completing a recurring reminder calculates the next occurrence client-side via `calculateNextRecurrence()` in `src/lib/dates/timeline-dates.ts` and inserts a single `reminder_logs` record (`channel: 'in_app'`).
- **Gap:** Web does **not** execute due reminders in the background, does **not** evaluate quiet hours server-side, and does **not** subscribe to or deliver Browser Web Push notifications.

### Mobile (`mobile/src/context/WorkspaceContext.tsx` + `mobile/src/lib/notifications.ts`)
- Creating, snoozing, or advancing a recurring reminder applies `adjustForQuietHours()` locally and schedules an Expo local notification via `Notifications.scheduleNotificationAsync(...)`, saving the local ID in `device_notification_id`.
- Cancels prior local notification IDs on snooze, completion, dismissal, or deletion.
- **Gap:** Relies solely on local device scheduling for alerts created on that device; reminders created on Web or recurring occurrences while Mobile is closed are not executed by a cloud authority.

### Recurrence & Quiet-Hours Utility Findings
- `src/lib/dates/timeline-dates.ts`:
  - `calculateNextRecurrence()` uses `setUTCDate` / `setUTCMonth` — **vulnerable to month-end overflow** (e.g., Jan 31 + 1 month → Mar 3 instead of Feb 28/29) and **does not handle DST wall-clock preservation** or `FREQ=YEARLY`.
  - `adjustDateForQuietHours()` uses host local `getHours()` / `setHours()` instead of the user's configured IANA `timezone` — unsafe for server-side multi-timezone execution!
- `mobile/src/lib/dates.ts`:
  - Same month-end overflow risk in `calculateNextOccurrence()` and local device timezone assumptions in `adjustForQuietHours()`.

---

## 3. Existing Database Schema (Live Inspection)

All 14 tables in `public` have `rls_enabled = true`, 4 per-command `TO authenticated` policies using `(SELECT auth.uid()) = user_id`, and `anon` revoked. 11 live tables are published in `supabase_realtime` with `REPLICA IDENTITY FULL`.

### Relevant Tables & Existing Columns

| Table | Key Existing Columns | Existing Indexes / Constraints | Missing for Stage N2 |
| --- | --- | --- | --- |
| `reminders` | `id`, `user_id`, `entry_id`, `title`, `description`, `scheduled_at`, `timezone`, `recurrence_rule`, `status` (`scheduled`,`snoozed`,`completed`,`dismissed`,`cancelled`), `source`, `snoozed_until`, `next_execution_at`, `device_notification_id`, `created_at`, `updated_at` | `reminders_due_exec_idx` (partial on `next_execution_at`), `reminders_user_status_idx`, `reminders_entry_id_idx` | Claiming & retry columns (`claimed_at`, `claim_token`, `claim_expires_at`, `attempt_count`, `max_attempts`, `last_attempt_at`, `last_error`, `last_processed_at`, `next_attempt_at`, `active_occurrence_at`, `deferred_until`), dead-letter / failed status handling, atomic claim RPC (`FOR UPDATE SKIP LOCKED`) |
| `reminder_logs` | `id`, `user_id`, `reminder_id`, `scheduled_for`, `channel` (`in_app`,`web_push`,`device_local`,`email`), `delivery_status` (`delivered`,`failed`,`deferred`), `error_message`, `delivered_at`, `created_at` | `reminder_logs_user_delivered_idx`, `reminder_logs_reminder_id_idx` | Occurrence idempotency key (`occurrence_key`), `attempt_count`, `provider_status_code`, `subscription_id`, distinct provider acceptance status (`accepted` vs `delivered` vs `retrying` vs `permanent_failed` vs `deferred`) |
| `notifications` | `id`, `user_id`, `reminder_id`, `entry_id`, `title`, `body`, `read_at`, `dismissed_at`, `created_at` | `notifications_user_created_idx`, `notifications_user_unread_idx`, `notifications_reminder_id_idx`, `notifications_entry_id_idx` | `occurrence_key` + unique constraint `(user_id, occurrence_key)` (partial where `occurrence_key IS NOT NULL`) to guarantee **at most one logical notification per reminder occurrence** at DB level |
| `notification_subscriptions` | `id`, `user_id`, `channel` (`web_push`,`expo_push`), `endpoint`, `keys` (`jsonb`), `device_label`, `is_active`, `created_at`, `updated_at` | `notification_subscriptions_user_endpoint_key` (`UNIQUE (user_id, endpoint)`), `notification_subscriptions_user_id_idx` | `expiration_time`, `last_used_at`, `failure_count`, `last_error`, `revoked_at` for expired/invalid subscription tracking & cleanup |
| `daily_reflections` | `id`, `user_id`, `entry_id`, `reflection_date`, `responses` (`jsonb`), `mood_score`, `created_at`, `updated_at` | `daily_reflections_user_date_idx`, `daily_reflections_entry_id_idx` | Unique index on `(user_id, entry_id)` (partial where `entry_id IS NOT NULL`) + transactional `SECURITY INVOKER` RPC `save_daily_reflection` so Web & Mobile persist both `timeline_entries` and `daily_reflections` atomically without duplicates |

### Existing Live Infrastructure & Extensions
- **Installed:** `supabase_vault` (`0.3.2`), `pgcrypto` (`1.3`), `uuid-ossp` (`1.1`).
- **Available (not yet installed):** `pg_cron` (`1.6.4`), `pg_net` (`0.20.4`), `vector` (`0.8.2`).
- **Deployed Edge Functions:** `account-lifecycle` (`ACTIVE`, `verify_jwt: true`). No `lifelog-pulse` worker deployed yet.
- **Realtime Publication:** `profiles`, `user_settings`, `timeline_entries`, `entry_attachments`, `entry_tag_assignments`, `reminders`, `reminder_logs`, `notifications`, `goals`, `milestones`, `ai_suggestions`.

---

## 4. Existing Notification & Hygiene Discrepancies

1. **Git Baseline:** 0 commits on `main`; all project files are untracked. `.env`, `.env.local`, and `mobile/.env` are confirmed gitignored.
2. **Mobile Daily Reflections Parity:** Web writes to `timeline_entries` and `daily_reflections` (separately, non-atomically); Mobile writes only to `timeline_entries`. Introducing an atomic `SECURITY INVOKER` RPC `public.save_daily_reflection(...)` solves both parity and retry-duplication safety on both platforms.
3. **Account Deletion Confirmation (`/login?deleted=1`):** Already displays a banner via `src/app/(auth)/login/page.tsx` + `login-form.tsx`, but leaves `?deleted=1` in the browser URL bar across reloads (stale confirmation) and should strip the query parameter cleanly after rendering.
4. **Health Endpoint (`src/app/api/health/route.ts`):** Still reports `phase: 1` instead of current Stage N2 version/stage metadata (`version: '0.1.0'`, `stage: 'N2'`), and `getIntegrationReadiness().backgroundJobs` only checks Trigger.dev env vars rather than recognizing Supabase native scheduler readiness.

---

## 5. Missing Infrastructure (Stage N2 Scope)

1. Atomic PostgreSQL claiming (`FOR UPDATE SKIP LOCKED`), claim expiry recovery, and DB-level occurrence idempotency (`notifications.occurrence_key`, `reminder_executions` / `reminder_logs` constraints).
2. Durable Supabase Edge Function worker (`supabase/functions/lifelog-pulse/index.ts`) authenticated with a scoped Vault-backed worker token (never exposing `SUPABASE_SERVICE_ROLE_KEY` into `pg_net` request headers).
3. Server-side timezone-aware quiet-hours evaluation (including cross-midnight and DST transitions) and month-end/leap-year-safe recurrence engine.
4. `pg_cron` + `pg_net` scheduled invocation (`* * * * *`) with idempotent registration, scheduler run health table, and documented disable/recovery runbook.
5. Browser Web Push PWA Service Worker (`public/sw.js`), VAPID configuration, authenticated `/api/notifications/subscriptions` Route Handler, Web Push sender inside `lifelog-pulse`, and Settings UI subscription controls.
6. Mobile consistency reconciliation so server-generated notifications synchronize via Realtime without duplicate logical notifications or clobbering offline local alerts.
7. Dedicated `tests/unit/pulse/`, `tests/integration/pulse/`, and `tests/reliability/pulse/` suites.

---

## 6. Security Considerations & Migration Conflict Check

- **RLS Preservation:** Existing 56 policies across all 14 tables remain untouched and enforced. Any new operational/health table (`pulse_scheduler_runs`) has RLS enabled with zero `anon`/`authenticated` grants (service-role only).
- **RPC Privileges:**
  - User-facing `public.save_daily_reflection(...)` uses `SECURITY INVOKER` + `SET search_path = ''`, granted only to `authenticated`.
  - Worker RPCs (`claim_due_reminders`, `complete_claimed_reminder`, `defer_claimed_reminder`, `fail_claimed_reminder`, `verify_pulse_worker_token`) use `SECURITY DEFINER` + `SET search_path = ''` with `REVOKE ALL FROM PUBLIC, anon, authenticated; GRANT EXECUTE TO service_role;` so neither `anon` nor `authenticated` can execute them (zero Supabase advisor warnings).
- **Vault + `pg_net` Secret Hygiene:** Never write `SUPABASE_SERVICE_ROLE_KEY` into `pg_net` headers (since `net.http_request_queue` stores queued headers). Instead, generate a scoped random `lifelog_pulse_worker_secret` in Supabase Vault and validate it inside `lifelog-pulse` via `verify_pulse_worker_token`.
- **Migration Conflicts:** None detected. Existing `reminder_logs.delivery_status` CHECK constraint (`delivered`, `failed`, `deferred`) will be cleanly extended in-place (preserving existing values) to support `accepted`, `retrying`, and `permanent_failed` without breaking existing rows or UI.

---

## 7. Recommended Implementation Sequence

1. **Phase 1 — Technical Hygiene:** Safe baseline Git commit, atomic `save_daily_reflection` RPC + Mobile/Web parity + tests, `/login?deleted=1` URL cleanup polish, `/api/health` stage/version update, verification run.
2. **Phase 2–3 — Atomic Claiming & Idempotency Migration:** Add claiming/retry columns, occurrence idempotency constraints, `pulse_scheduler_runs`, and `FOR UPDATE SKIP LOCKED` claim/complete/defer/fail RPCs.
3. **Phase 4–5 — Hardened Recurrence, Timezone Quiet Hours & `lifelog-pulse` Worker:** Shared pure TS recurrence/quiet-hours engine (`src/lib/pulse/engine.ts`), Edge Function `supabase/functions/lifelog-pulse/index.ts` with transient/permanent error classification, exponential backoff + jitter, max attempts, and privacy-safe Web Push delivery.
4. **Phase 6 — `pg_cron` + `pg_net` + Vault Scheduler:** Enable `pg_cron` & `pg_net`, seed Vault secrets securely, register idempotent 1-minute schedule, verify live invocation logs.
5. **Phase 7 — Web Push Infrastructure:** Generate VAPID pair, install `web-push`, create `public/sw.js`, `/api/notifications/subscriptions` API, and wire browser push permission & subscription toggle into Web Settings.
6. **Phase 8 — Mobile Notification Consistency:** Deduplicate logical reminders/notifications, preserve Expo SDK 54 local notifications, and verify Realtime consistency.
7. **Phase 9–12 — Reliability/Security Suites, Full Documentation (`docs/stage-n2/*`) & Final Verification.**
