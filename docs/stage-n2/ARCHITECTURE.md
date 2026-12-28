# LIFELOG — Stage N2 LIFE PULSE Architecture

## 1. End-to-End Execution Pipeline

LIFE PULSE runs autonomously inside Supabase PostgreSQL + Edge Functions independently of whether Web or Mobile clients are open.

```mermaid
flowchart LR
  Cron["pg_cron (* * * * *)\nlifelog-pulse-every-minute"] --> Dispatch["private.invoke_lifelog_pulse()\nReads Vault URL + scoped token"]
  Dispatch -->|"pg_net HTTP POST\nX-Lifelog-Pulse-Token"| Worker["Edge Function\nlifelog-pulse"]
  Worker --> Auth["public.verify_pulse_worker_token()\nConstant-time SHA-256 Vault check"]
  Auth --> Claim["public.claim_due_reminders()\nFOR UPDATE SKIP LOCKED + Lease"]
  Claim --> Quiet{"Quiet Hours in\nprofiles.timezone?"}
  Quiet -->|Yes| Defer["public.defer_claimed_reminder()\nPreserves active_occurrence_at"]
  Quiet -->|No| Complete["public.complete_claimed_reminder()\nIdempotent notification + recurrence advance"]
  Complete --> Push{"web_push_enabled\n& VAPID set?"}
  Push -->|Yes| WebPush["RFC 8291/8292 Web Push\nPrivacy-safe minimal payload"]
  WebPush --> LogPush["public.record_push_delivery_result()\nprovider_accepted / 404-410 auto-revoke"]
  Worker -.->|Transient/Permanent Error| Fail["public.fail_claimed_reminder()\nBounded backoff + jitter -> dead_letter"]
  Complete --> Realtime["Supabase Realtime\nLive sync to Web & Mobile"]
```

---

## 2. Authoritative Database State Model

### `public.reminders`
- **User logical `status`:** `'scheduled' | 'snoozed' | 'completed' | 'dismissed' | 'cancelled'` (unchanged — strictly separated from delivery state).
- **Worker `processing_state`:** `'idle' | 'claimed' | 'deferred' | 'retrying' | 'dead_letter'`.
- **Distinct timestamps:**
  - `scheduled_at`: Original anchor schedule (preserves anchor day-of-month for monthly/yearly recurrence).
  - `next_execution_at`: Next scheduled occurrence timestamp.
  - `active_occurrence_at`: Locked occurrence timestamp currently being processed, deferred, or retried — preserves deterministic occurrence identity across quiet-hours deferrals and retry backoff.
  - `deferred_until`: Quiet-hours deferral target timestamp (distinct from `active_occurrence_at` and `last_processed_at`).
  - `next_attempt_at`: Earliest instant a worker may next claim the reminder (used for deferral or exponential backoff).
  - `last_processed_at`: Actual completion timestamp of the last executed occurrence.
- **Trigger `reset_reminder_processing_before_update`:** Automatically resets claim/retry/dead-letter state whenever a user explicitly completes, dismisses, cancels, snoozes, or reschedules a reminder.

### Idempotency Strategy
- Every scheduled occurrence has a canonical deterministic key: `rem:<reminder_id>:<utc_epoch_ms>`.
- `public.notifications` enforces `UNIQUE (user_id, occurrence_key) WHERE occurrence_key IS NOT NULL`.
- `public.reminder_logs` enforces `UNIQUE (reminder_id, occurrence_key, channel) WHERE occurrence_key IS NOT NULL AND channel = 'in_app' AND delivery_outcome = 'delivered'`.
- Every worker state-transition RPC (`complete_claimed_reminder`, `defer_claimed_reminder`, `fail_claimed_reminder`) requires the exact active `claim_token` (`WHERE id = p_reminder_id AND claim_token = p_claim_token FOR UPDATE`), fencing out any stale worker whose lease expired.

---

## 3. RPC Contracts

| RPC | Security Model | Allowed Caller | Purpose |
| --- | --- | --- | --- |
| `public.save_daily_reflection(...)` | `SECURITY INVOKER`, `search_path = ''` | `authenticated` | Atomic Web & Mobile persistence across `timeline_entries`, `daily_reflections`, and tags with retry idempotency |
| `public.claim_due_reminders(p_batch_size, p_lease_seconds, p_now)` | `SECURITY DEFINER`, `search_path = ''` | `service_role` only | Atomic `FOR UPDATE SKIP LOCKED` claiming + expired lease recovery + joins user timezone & quiet-hours settings |
| `public.complete_claimed_reminder(...)` | `SECURITY DEFINER`, `search_path = ''` | `service_role` only | Claim-fenced completion, DB-idempotent notification & log insert, recurring advance or one-time completion |
| `public.defer_claimed_reminder(...)` | `SECURITY DEFINER`, `search_path = ''` | `service_role` only | Quiet-hours deferral preserving `active_occurrence_at` without incrementing `attempt_count` |
| `public.fail_claimed_reminder(...)` | `SECURITY DEFINER`, `search_path = ''` | `service_role` only | Bounded transient retry scheduling or terminal `dead_letter` without losing/completing the reminder |
| `public.record_push_delivery_result(...)` | `SECURITY DEFINER`, `search_path = ''` | `service_role` only | Records Web Push `provider_accepted` vs failure and auto-revokes `404`/`410` expired subscriptions |
| `public.verify_pulse_worker_token(p_token)` | `SECURITY DEFINER`, `search_path = ''` | `service_role` only | Constant-time SHA-256 verification of Vault-backed `X-Lifelog-Pulse-Token` |

---

## 4. Recurrence & Quiet-Hours Semantics

- Implemented in pure TypeScript (`src/lib/pulse/engine.ts` and `supabase/functions/lifelog-pulse/engine.ts`).
- **DST safety:** Wall-clock times are projected through `Intl.DateTimeFormat(..., { timeZone, hourCycle: 'h23' })` with multi-pass UTC offset convergence so `09:00` local stays `09:00` local across spring-forward and fall-back transitions.
- **Month-end & leap-year clamping:** Monthly/yearly rules clamp to `daysInMonth(year, month)` while remembering `anchorDayOfMonth` from `reminders.scheduled_at` (`Jan 31 -> Feb 28 -> Mar 31`; `Feb 29, 2024 -> Feb 28, 2025 -> Feb 29, 2028`).
- **Quiet hours:** Supports both daytime (`13:00–15:00`) and overnight cross-midnight (`22:00–07:00`) ranges evaluated in `profiles.timezone`. Quiet hours defer `next_attempt_at` and `deferred_until` without losing `active_occurrence_at` or burning retry attempts.
- **Missed occurrences:** If a recurring reminder missed multiple cycles during downtime, the worker fires one notification for the due occurrence and advances `next_execution_at` cleanly past `now`.

---

## 5. Web Push & Mobile Notification Interaction

- **Web Push (`public/sw.js` + `/api/notifications/subscriptions`):**
  - Strictly privacy-safe payload (`title`, generic `body`, deduplication `tag: occurrenceKey`, safe relative `url: '/pulse'`). Never includes private notes, photos, or recordings.
  - Logs push service HTTP 201/202 responses explicitly as `delivery_outcome = 'provider_accepted'` (distinct from confirmed human display/receipt).
  - HTTP `404`/`410` automatically revokes expired subscriptions (`is_active = false`, `revoked_at = now()`).
- **Mobile (Expo SDK 54):**
  - Preserves local Expo scheduled alerts for offline resilience.
  - When Supabase Realtime or foreground resume syncs remote state (e.g., server `lifelog-pulse` or Web completed, dismissed, cancelled, or rescheduled a reminder), Mobile automatically cancels stale local `deviceNotificationId` alarms to avoid duplicate notifications.
