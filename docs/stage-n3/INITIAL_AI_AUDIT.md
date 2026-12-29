# LIFELOG — Stage N3 Initial AI Architecture Audit

**Date:** 2026-12-28  
**Project Root:** `c:\LifeLogApp`  
**Live Supabase Project:** `LifeLog` (`nlrwdbcpnhvhkhprbudr`, `eu-west-1`, PostgreSQL `17.12`)  
**Prerequisite Verification:** Stage N1 & Stage N2 (`00a7bef`) verified complete (`90/90` automated tests passing, `lifelog-pulse` Edge Function `ACTIVE`, `pg_cron` running cleanly).

---

## 1. Prerequisite & Carried-Over Blockers Affecting Stage N3

1. **Stage N2 Status:** Complete and verified locally and in live Supabase (`claim_due_reminders`, `lifelog-pulse`, `pg_cron` + `pg_net` 1-minute schedule, `save_daily_reflection` parity, Web Push Service Worker `/sw.js`, `/api/notifications/subscriptions`, Mobile alarm reconciliation).
2. **Carried-Over External Configuration Items (Non-Blocking for N3 Implementation, Required for Full Live Activation):**
   - **LLM Provider API Key (`AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL`):** Not currently populated in `.env.local`. Stage N3 implements a real multi-provider server adapter (`google`, `openai`, `anthropic`) with typed `AI_NOT_CONFIGURED` (`503`) handling so core deterministic features (1-line capture deterministic parser, FTS + tag + date related memory discovery, timeline, LIFE PULSE, Memory Vault) remain 100% functional without an external key, while live LLM synthesis activates immediately once server-side credentials are added.
   - **Live Cloud Web Push Delivery Secrets:** Local `.env.local` has valid VAPID keys, while `lifelog-pulse` Edge Function VAPID secrets must be pushed via `supabase secrets set` before cloud push delivery completes end-to-end.
   - **Supabase Dashboard Auth URL Config:** Site URL / Redirect URLs for mobile confirmation deep links remain a Dashboard UI configuration step.

---

## 2. Existing AI Functionality & Provider Scaffolds

| Component | Location | Current State |
|---|---|---|
| Provider Contract Scaffold | `src/services/ai/provider.ts` | Interface `AiProvider`, `AiStructuredGenerationInput`, `AiServiceError`, and `isAiProviderConfigured()` exist. No concrete HTTP provider adapters or embedding clients implemented yet. |
| Server Env Validation | `src/lib/env.server.ts` | Validates `AI_PROVIDER` (`openai \| anthropic \| google`), `AI_API_KEY`, `AI_MODEL_DEFAULT`. Needs support for `AI_MODEL` (alias/override), `AI_EMBEDDING_MODEL`, and `AI_DAILY_REQUEST_LIMIT`. |
| Consent Settings | `public.user_settings` | Columns `ai_enabled boolean NOT NULL DEFAULT false` and `audio_transcription_consent boolean NOT NULL DEFAULT false` already deployed with strict RLS and exposed in Web & Mobile Settings UI. |
| AI Suggestions Table | `public.ai_suggestions` | Deployed with RLS and Realtime (`id`, `user_id`, `suggestion_type`, `status` IN `pending/approved/dismissed`, `title`, `rationale`, `suggested_at`, `source_entry_ids`, `approved_at`, `dismissed_at`). Currently lacks structured action payloads (`action_type`, `proposed_payload`, `source_references`, `execution_status`, `applied_at`, `applied_result`, `execution_error`, `expires_at`). |
| Full-Text Search | `public.search_timeline_entries` | Deployed `SECURITY INVOKER` RPC using `timeline_entries.search_vector` GIN index + tag lookup, strictly scoped to `auth.uid()`. |
| Auth Proxy | `src/lib/supabase/proxy.ts` | Currently validates cookie-based sessions for `/api/*`. Needs Bearer JWT pass-through for `/api/ai/*` (with strict JWT validation inside a shared server auth helper) so Expo Mobile calls the exact same Next.js AI backend with zero provider duplication. |
| Health Endpoint | `src/app/api/health/route.ts` | Reports `stage: 'N2'` and boolean `integrations.aiProvider`. Will advance to `stage: 'N3'`. |

---

## 3. Missing Infrastructure & Services Required for Stage N3

1. **Concrete Server-Side AI Provider Adapter (`src/services/ai/provider.ts` & `src/lib/ai/provider.ts`):**
   - Multi-provider HTTP adapters (`google` Gemini, `openai`, `anthropic`) with `AbortController` timeouts, bounded exponential backoff on transient `429`/`5xx`, strict Zod output validation, normalized `AiServiceError`, token usage extraction, and zero private content in logs.
   - Embedding generation interface (`embedTexts`) supporting `1536`-dimensional vectors (`gemini-embedding-001` with `outputDimensionality: 1536` / OpenAI `text-embedding-3-small`).
2. **pgvector & AI Persistence Tables (`supabase/migrations/`):**
   - Enable `vector` (`0.8.2`) in `extensions` schema.
   - `public.ai_embeddings` (`extensions.vector(1536)`, HNSW cosine index, SHA-256 `content_hash`, `embedding_model`, `embedding_dimensions`, retry tracking, `ON DELETE CASCADE` from `timeline_entries` and `auth.users`, strict ownership RLS).
   - Non-destructive extension of `public.ai_suggestions` with `execution_status`, allowlisted `action_type`, `proposed_payload`, `source_references`, `applied_at`, `applied_result`, `execution_error`, `expires_at` + atomic `claim_ai_suggestion_for_execution` RPC.
   - `public.ai_usage_logs` (metadata-only token & request tracking for cost control and per-user rate limiting; zero memory content stored).
   - `public.ai_summary_cache` (per-user scoped cache keyed by period + timezone + `source_fingerprint` for automatic invalidation).
   - `public.ai_related_dismissals` (persists dismissed related-memory suggestions across Web and Mobile).
   - `public.hybrid_search_memories` (`SECURITY INVOKER` RPC combining pgvector cosine similarity + `ts_rank_cd` FTS via Reciprocal Rank Fusion, respecting user ownership, deleted status, archive policy, date bounds, and tag filters).
3. **Consent, Privacy & Quota Enforcement (`src/services/ai/guard.ts`):**
   - Server-side `ai_enabled` enforcement (`403 AI_DISABLED` whenever disabled).
   - Server-side `audio_transcription_consent` verification prior to any audio content processing.
   - Per-user daily request budget checked via `public.ai_usage_logs` (`429 AI_RATE_LIMITED`).
4. **Grounded Retrieval & Verification (`src/lib/ai/memory-retrieval.ts`, `src/services/ai/grounding.ts`):**
   - Bounded retrieval across `timeline_entries`, `daily_reflections`, `goals`, `milestones`, and tags.
   - Post-generation grounding validator that verifies every cited source ID against the retrieved set, strips/rejects fabricated IDs, distinguishes verified records from interpretations/uncertainties/missing data, and refuses to manufacture history when retrieval is empty.
5. **Six Dedicated Server-Side AI Services (`src/services/ai/services/`):**
   - Service 1: `capture-parser.ts` (deterministic parser first + optional AI disambiguation, ambiguity clarification, raw input preserved).
   - Service 2: `memory-assistant.ts` (hybrid Q&A with verified citations and explicit missing-info honesty).
   - Service 3: `related-memories.ts` (hybrid semantic + FTS + tag + date scoring, threshold, duplicate & dismissal suppression).
   - Service 4: `reflection-assistant.ts` (grounded prompts, themes, progress, challenges, goal links; non-judgmental, no clinical diagnosis).
   - Service 5: `period-summary.ts` (Weekly/Monthly timezone-bounded summaries with source IDs and invalidation-keyed user cache).
   - Service 6: `goal-insights.ts` (grounded goal progress, stale goals, milestone/next-step suggestions with evidence).
6. **Approval-Gated Action Executor (`src/services/ai/suggestions.ts`):**
   - Explicit allowlist (`create_reminder`, `create_timeline_entry`, `add_tags`, `link_goal`, `create_milestone`, `link_related_memory`, `reflection_prompt`), atomic claim RPC preventing duplicate execution, audit status recording.
7. **Unified Web & Mobile Integration:**
   - Authenticated Next.js API routes under `src/app/api/ai/*` accepting Web SSR cookies OR Mobile Supabase Bearer JWT.
   - Web & Mobile monochrome UI integration: Zero-style 1-Line Capture Bar, Related Memories in Entry Detail, Daily Reflection Assistant, Personal Memory Assistant Q&A, Weekly/Monthly Summaries, Goal Insights, and structured Suggestion Approval.

---

## 4. Privacy, Security & Cost Architecture

- **Strict User Isolation:** All new tables enforce RLS using `(SELECT auth.uid()) = user_id`; `anon` role receives zero grants; `ai_embeddings` and `ai_related_dismissals` policies additionally verify referenced `timeline_entry_id` ownership in `WITH CHECK`.
- **No Client Secrets:** `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL`, and `AI_EMBEDDING_MODEL` remain strictly server-only (`import 'server-only'`). Mobile calls `/api/ai/*` over HTTPS/LAN with its user JWT and never touches an AI provider directly.
- **No Private Content in Logs:** `ai_usage_logs` and structured server error handlers log only operation name, provider, model, status, token counts, latency, and error code — never prompts, entry text, or responses.
- **Deletion & Export Compliance:** `ON DELETE CASCADE` from `auth.users` and `timeline_entries` automatically removes embeddings, summary caches, usage logs, and dismissals on deletion; personal data export is updated to cover new user-owned metadata tables.
- **Cost Controls:** Hard context budget (max retrieved records & character cap per request), bounded `maxOutputTokens`, model selection per task, SHA-256 `content_hash` deduplication for embeddings, bounded embedding batch size (`<= 25`), per-user daily quota (`AI_DAILY_REQUEST_LIMIT`), and per-user source-fingerprinted summary caching.

---

## 5. Implementation Sequence

1. Apply pgvector + AI tables + `hybrid_search_memories` + `claim_ai_suggestion_for_execution` migration, verify zero Supabase advisors warnings, and regenerate `src/types/database.ts`.
2. Implement server-side `request-auth.ts`, `proxy.ts` Bearer pass-through for `/api/ai/*`, `env.server.ts`, concrete multi-provider `provider.ts`, and `guard.ts` (consent + quota + usage logs).
3. Implement `embeddings.ts` lifecycle, `src/lib/ai/memory-retrieval.ts`, and `grounding.ts` verification contract.
4. Implement and unit-test all 6 dedicated AI services + approval-gated executor (`suggestions.ts`) + `/api/ai/*` route handlers.
5. Integrate strict-monochrome UI on Web and Mobile (using shared `/api/ai/*` endpoints).
6. Run comprehensive unit, grounding, provider, embedding, retrieval, approval, and cross-account live Supabase integration test suites.
7. Write complete `docs/stage-n3/*` documentation, verify Web/Mobile builds + secret scan + advisors, and produce final evidence-based report.
