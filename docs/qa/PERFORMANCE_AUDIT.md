# LIFELOG — Performance, Reliability & Bundle Audit Report

**Audit Date:** 2026-12-29  
**Platforms Audited:** Next.js `16.5.3` Web PWA (`src/`), Expo SDK `54` Mobile (`mobile/src/`), Hosted Supabase PostgreSQL `17.12` (`nlrwdbcpnhvhkhprbudr`, `eu-west-1`).

---

## 1. Build & Bundle Measurements

| Target | Metric | Measured Result | Status |
|---|---|---|---|
| **Web Production Build (`next build`)** | Turbopack compilation time | `38.3s` (all 30 App Router routes + Proxy middleware) | **PASS** |
| **Web Static Assets (`.next/static`)** | Total file count & uncompressed disk size | `48` files, `1,662,702` bytes (`1.59 MiB` across all routes/chunks/CSS/fonts) | **PASS** |
| **Web Static Secret Hygiene** | Server secret values in `.next/static` | `0` leaks (`SUPABASE_SECRET_KEY`, `VAPID_PRIVATE_KEY`, `AI_API_KEY`) | **PASS** |
| **Mobile Android Hermes Bundle** | Cold Metro transform (`1,028` modules) | `57.65s` cold / `<14s` warm (`HTTP 200`, `7,774,093` bytes dev bundle) | **PASS** |
| **Mobile Hermes Compatibility** | ES private class fields (`#field`) in bundle | `HAS_PRIVATE_FIELDS=False` | **PASS** |
| **Mobile Bundle Secret Hygiene** | Server secret values in Android bundle | `0` leaks | **PASS** |

---

## 2. Database Query, Indexing & Realtime Performance

| Area | Architecture & Verification | Status |
|---|---|---|
| **Index Coverage** | All 19 tables have explicit primary keys, `user_id` indexes, FK indexes (`entry_id`, `goal_id`, `reminder_id`, `tag_id`), GIN `search_vector` FTS index on `timeline_entries`, HNSW cosine index on `ai_embeddings`, and unique composite indexes (`daily_reflections (user_id, reflection_date)`, `notifications (user_id, occurrence_key)`, `entry_tags (user_id, normalized_name)`) | **PASS** |
| **Zero Redundant Indexes** | Migration `20261229032804` dropped redundant non-unique `daily_reflections_user_date_idx` when introducing `daily_reflections_user_date_unique_idx`; Supabase Performance Advisors (`get_issues`) returned **0 LIFELOG performance warnings** | **PASS** |
| **Parallel Workspace Hydration** | Web `fetchSupabaseWorkspaceData` and Mobile `fetchMobileWorkspaceData` execute all table queries concurrently via `Promise.all(...)` and bound logs/notifications/reflections (`limit(100)` / `limit(90)`) | **PASS** |
| **Signed Media URL Lifecycle** | Expiring signed URLs (`3600s`) are fetched concurrently via `Promise.all` and refreshed automatically on Web after 45 minutes or tab resume (`BUG-010` fix) without triggering full-page flicker | **PASS** |
| **Realtime Debouncing & Cleanup** | Both Web (`workspace-sync.ts`) and Mobile (`cloud-sync.ts`) debounce Realtime workspace refreshes (`250ms–350ms`), subscribe via a single consolidated channel per authenticated user across 15 tables, and cleanly `removeChannel()` on unmount or logout; live cross-session delivery verified in `1.3s` (integration) and `5.2s`–`9.9s` end-to-end UI (Playwright Workflow 10) | **PASS** |
| **AI Context Bounding & Caching** | `hybrid_search_memories` limits context rows; `ai_summary_cache` caches weekly/monthly summaries per `(user_id, period_type, period_start, period_end)` with SHA-256 `source_fingerprint` auto-invalidation; daily token/request budgets enforced via `ai_usage_logs` | **PASS** |
| **LIFE PULSE Worker Concurrency** | `claim_due_reminders` uses `FOR UPDATE SKIP LOCKED` with bounded batch sizes (`p_batch_size`); 5 concurrent racing workers verified live in `1.74s` with zero duplicate claims and no long-running locks | **PASS** |

---

## 3. Observed Runtime Performance & Latency Notes

- **Cross-Region Dev/Test RTT (`eu-west-1`):** Hosted Supabase runs in `eu-west-1`, so interactive mutations from Southeast Asia incur ~250–600ms WAN RTT per round-trip. Optimistic UI updates in `WorkspaceProvider` and `WorkspaceContext` make user actions feel immediate (`<16ms` local response) with automatic rollback on server error.
- **Playwright E2E Execution Time:** Full 12-workflow browser E2E suite completes in `3.6m` sequentially against live Next.js + live Supabase (`eu-west-1`), including real PNG upload/delete, live Realtime cross-device propagation, 2-account isolation, JSON export, and permanent deletion.
- **Vitest Environment Overhead:** Default `jsdom` spins up per test file; pure Node/Supabase integration files like `tests/integration/qa/qa-remediation-and-realtime.test.ts` use `// @vitest-environment node`, avoiding jsdom overhead and ensuring native Node WebSocket compatibility for live Realtime tests.
- **Optimization Opportunity (Non-Blocking):** Consider moving remaining pure-Node `tests/integration/**` and `tests/reliability/**` suites to `// @vitest-environment node` in a future maintenance pass to shave ~25% off CI test wall-clock time.
