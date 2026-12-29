# LIFELOG — Security & Privacy Audit Report

**Audit Date:** 2026-12-29  
**Scope:** Next.js `16.5.3` Web App, Expo SDK `54` Mobile App, Hosted Supabase PostgreSQL `17.12` (`nlrwdbcpnhvhkhprbudr`), Supabase Auth, Supabase Storage (`lifelog-media`), Supabase Realtime, Supabase Edge Functions (`account-lifecycle` v2, `lifelog-pulse` v1).

---

## 1. Executive Security Summary

| Security Domain | Status | Evidence |
|---|---|---|
| Row Level Security (19/19 `public` tables) | **PASS** | All 18 user-owned tables enforce `(SELECT auth.uid()) = user_id` with `TO authenticated` and `WITH CHECK` on writes; internal `pulse_scheduler_runs` has RLS enabled with 0 client policies |
| Cross-Account Data Isolation (DB, Storage, FTS, Vector, AI, Realtime) | **PASS** | Verified live with isolated 2-account integration suites (`rls-profiles`, `rls-core-and-storage`, `stage-n3-ai-live`, `qa-remediation-and-realtime`) and isolated Playwright BrowserContext B (Workflow 11) |
| Private Media Storage (`lifelog-media`) | **PASS** | `public: false`, `25 MB` max object size, explicit image/audio MIME allowlist, path-prefixed `(storage.foldername(name))[1] = auth.uid()::text`, signed URLs verified (`/storage/v1/object/sign/lifelog-media/`) — zero permanent public URLs |
| Server Secret Hygiene (Web & Mobile Bundles) | **PASS** | `.env.local` & `mobile/.env` gitignored; Expo Android Hermes bundle (`7.77 MB`) verified with `SECRET_LEAKS=0`; `.next/static` production chunks verified with `SECRET_LEAKS=0`; zero `NEXT_PUBLIC_` secret keys |
| Browser Public Env Inlining (`BUG-000` — P0) | **FIXED & VERIFIED** | Discovered via Playwright E2E: `src/lib/env.ts` previously accessed `NEXT_PUBLIC_*` dynamically via a parameter, preventing client bundle inlining. Fixed with static literal `process.env.NEXT_PUBLIC_*` reads and locked down by unit regression test in `tests/unit/env.test.ts` |
| `SECURITY DEFINER` Functions & Role Grants | **PASS** | All 6 LIFELOG `SECURITY DEFINER` functions set `SET search_path = ''`, revoke `PUBLIC`/`anon`/`authenticated` where internal, and verify ownership/claim tokens explicitly |
| Background Worker Authentication (`lifelog-pulse`) | **PASS** | Unauthenticated, malformed-token, and normal user JWT requests return `401/403`; Vault-stored `pulse_worker_token` used by `pg_cron`/`pg_net` |
| AI Privacy, Consent & Allowlist Safety | **PASS** | Server-side enforcement of `user_settings.ai_enabled` (`403`) and `audio_transcription_consent` (`403`); `ai_usage_logs` stores metadata only (never prompt/memory text); allowlisted atomic RPC execution via `claim_ai_suggestion_for_execution` |
| Account Deletion & Session Invalidation | **PASS** | Requires exact `"DELETE"` confirmation; deletes private Storage objects, invalidates sessions, cascades all DB rows, deletes `auth.users`, and permanently rejects subsequent login attempts |
| Rate Limiting (Production Edge/App Layer) | **PARTIAL (KNOWN LIMITATION)** | `/api/ai/*` enforces per-user daily token/request quotas via `ai_usage_logs`; general IP-level Upstash/edge rate limiting (`UPSTASH_REDIS_REST_*`) is not yet provisioned (`rateLimiting: false` in `/api/health`) |

---

## 2. Database RLS & Policy Verification

All **19** tables in `public` have `rowsecurity = true`:
1. `profiles` (4 policies: SELECT/INSERT/UPDATE/DELETE scoped to `user_id = (SELECT auth.uid())`)
2. `user_settings` (4 policies scoped to `user_id = (SELECT auth.uid())`)
3. `timeline_entries` (4 policies)
4. `entry_attachments` (4 policies)
5. `entry_tags` (4 policies)
6. `entry_tag_assignments` (4 policies)
7. `reminders` (4 policies)
8. `reminder_logs` (4 policies)
9. `notifications` (4 policies)
10. `notification_subscriptions` (4 policies)
11. `daily_reflections` (4 policies + unique `(user_id, reflection_date)` index added in migration `20261229032804`)
12. `goals` (4 policies)
13. `milestones` (4 policies; live two-account RLS verified in `qa-remediation-and-realtime.test.ts`)
14. `ai_suggestions` (4 policies)
15. `pulse_scheduler_runs` (RLS enabled, **0 client policies** — strictly inaccessible to `anon` and `authenticated`)
16. `ai_embeddings` (4 policies; `pgvector` similarity RPC `hybrid_search_memories` scopes strictly to `auth.uid()`)
17. `ai_usage_logs` (2 policies: user read/insert only; server-written)
18. `ai_summary_cache` (4 policies)
19. `ai_related_dismissals` (3 policies: SELECT/INSERT/DELETE)

### Verification Results
- **Anonymous (`anon`) reads/writes:** Blocked (`0` rows / `42501` RLS violation) across all user tables and internal RPCs.
- **Cross-account (`Account B -> Account A`) reads/updates/deletes/spoofed inserts:** Blocked across all 18 user-owned tables, Storage bucket `lifelog-media`, `search_timeline_entries`, `hybrid_search_memories`, `save_daily_reflection`, `claim_ai_suggestion_for_execution`, and Supabase Realtime channels.
- **SQL Injection / Special-Character Fuzzing (`search_timeline_entries`):** Tested `"'; DROP TABLE public.timeline_entries; --"`, empty whitespace queries, and punctuation (`"Special C++ SQL!"`) — parameterized `websearch_to_tsquery` handles all safely with zero error and strict user isolation.

---

## 3. Supabase Security & Performance Advisors (`get_issues`)

Executed `supabase_mcp` `get_issues(severity="warning", type="all")` after applying all Stage QA migrations (`20261229031141` and `20261229032804`):

- **LIFELOG Application Findings:** **0 warnings, 0 critical issues** across Security, Performance, and Health checks.
- **Platform-Managed Findings (Non-LIFELOG / Dashboard Config):**
  1. `anon_security_definer_function_executable` & `authenticated_security_definer_function_executable` on Supabase's built-in platform event trigger function `public.rls_auto_enable()` (managed by Supabase; see [Database Linter Docs](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable)).
  2. `auth_leaked_password_protection` — HaveIBeenPwned leaked password check is disabled in Supabase Auth Dashboard settings (requires Supabase Pro plan toggle; see [Password Security Docs](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)).

---

## 4. API & Client Security Findings

- **No Browser-Supplied `user_id` Trust:** Every Server Action, API route (`/api/account/*`, `/api/notifications/subscriptions`, `/api/ai/*`), and Edge Function derives `user_id` exclusively from `supabase.auth.getUser()` / verified Bearer JWT.
- **Push Payload Privacy:** `buildSafePushPayload` omits personal memory text, photos, audio URLs, and attachments, sending only a generic safe alert and deep-link route (`/pulse`).
- **Sanitized Redirects:** `sanitizeNextPath` prevents open-redirect vulnerabilities on `/login?next=...` and `/auth/callback`.
- **Health Endpoint Hygiene:** `GET /api/health` returns strictly boolean integration readiness flags (`supabaseClient`, `webPush`, `aiProvider`, etc.) and never emits credentials, project refs, or internal endpoints.
- **One-Time Notice Hygiene:** `/login?deleted=1` and `/login?verified=1` strip query params via `window.history.replaceState` after mount so subsequent reloads never leak stale status banners.
