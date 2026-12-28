# LIFELOG — Stage N2 Reliability & Security Test Matrix

## Test Suites

| Suite | Command | Target |
| --- | --- | --- |
| **Pulse Unit Suite** | `npx vitest run tests/unit/pulse` | Recurrence (daily/weekly/monthly/yearly/custom), month-end clamping & anchor restoration, leap years, DST spring-forward & fall-back, missed occurrence advancement, daytime & cross-midnight quiet hours in IANA timezones, deterministic occurrence keys, failure classification, exponential backoff + jitter, privacy-safe push payload, VAPID generation |
| **Pulse Integration & Security Suite** | `npx vitest run tests/integration/pulse` | Live `lifelog-pulse` Edge Function authentication (401 on missing/invalid/end-user JWT), `anon`/`authenticated` denial on all worker RPCs and `pulse_scheduler_runs`, cross-account `notification_subscriptions` isolation, 410 expired subscription auto-revocation, live one-time & recurring reminder execution, live quiet-hours deferral |
| **Pulse Reliability Suite** | `npx vitest run tests/reliability/pulse` | 5-way concurrent `FOR UPDATE SKIP LOCKED` race condition, bounded batch sizing, closed reminder exclusion, worker crash simulation + expired lease recovery + stale claim-token fencing, DB unique-constraint notification idempotency (`23505`), transient retry backoff gating, `max_attempts` dead-lettering without reminder loss, user reschedule trigger recovery |
| **Reflection Parity Integration Suite** | `npx vitest run tests/integration/daily-reflection-parity.test.ts` | Atomic Web/Mobile `save_daily_reflection` across `timeline_entries` + `daily_reflections` + tags, retry deduplication, transactional rollback on invalid `mood_score`, cross-account ownership & `anon` blocking |
| **Full Unit + Integration + Reliability** | `npm run test:all` | All 18 test files across unit, integration, and reliability suites |

---

## No-Mock Database Policy

- All tests in `tests/integration/` and `tests/reliability/` run directly against the live hosted PostgreSQL 17 database (`LifeLog`), exercising real Row Level Security policies, real `FOR UPDATE SKIP LOCKED` row locks, real unique indexes, and real Edge Function HTTP calls.
- Temporary test accounts are created in `beforeAll` and deleted in `afterAll` (cascading all test rows cleanly).
