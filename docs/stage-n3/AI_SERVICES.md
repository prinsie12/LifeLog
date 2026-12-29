# LIFELOG — Stage N3 AI Services & API Reference

All endpoints live under `src/app/api/ai/*`, return `Cache-Control: no-store`, authenticate via SSR cookie OR `Authorization: Bearer <jwt>`, validate payloads with Zod, and derive `user_id` exclusively from Supabase Auth.

---

## 1. Service 1 — Intelligent Capture Parser

- **Module:** `src/services/ai/services/capture-parser.ts` + shared deterministic parser `src/lib/capture/deterministic-parser.ts`
- **Endpoint:** `POST /api/ai/capture-parse`
- **Behavior:** Runs deterministic intent/date/time/hashtag parsing first. Only invokes the AI provider when `useAi: true` and the parse is ambiguous or low-confidence AND the user has `ai_enabled = true` AND server credentials exist. Always preserves `originalInput` verbatim, flags ambiguous dates with a `clarificationQuestion`, returns `requiresConfirmation: true`, and never auto-mutates records.

## 2. Service 2 — Personal Memory Assistant

- **Module:** `src/services/ai/services/memory-assistant.ts`
- **Endpoint:** `POST /api/ai/memory-assistant`
- **Behavior:** Enforces `ai_enabled` + daily quota, executes bounded hybrid retrieval (`pgvector` + FTS + reflections + goals + milestones) honoring `startAt`, `endAt`, `tags`, and `includeArchived`. If zero records match, returns `insufficientEvidence: true` without invoking the LLM. Verifies every cited ID via `verifyGroundedResponse`, strips hallucinated IDs, and downgrades uncited `verified_record` claims.

## 3. Service 3 — Related Memory Discovery

- **Module:** `src/services/ai/services/related-memories.ts`
- **Endpoints:**
  - `GET /api/ai/related-memories?entryId=<uuid>&limit=5&includeArchived=false`
  - `POST /api/ai/related-memories/dismiss` (`{ sourceEntryId, targetEntryId }`)
- **Behavior:** Combines stored `ai_embeddings` cosine similarity (or on-demand query embedding), PostgreSQL FTS rank, shared tag overlap, and date proximity. Suppresses dismissed links (`public.ai_related_dismissals`) and title+date duplicates, enforces `minScore` threshold, and returns clear explanations (`signals`, `explanation`).

## 4. Service 4 — Daily Reflection Assistant

- **Module:** `src/services/ai/services/reflection-assistant.ts`
- **Endpoint:** `POST /api/ai/reflection-assist`
- **Behavior:** Retrieves that date's entries, reflections, and active goals alongside optional draft text. Generates grounded summary, themes, progress highlights, recorded challenges, goal connections, and optional reflection questions. System instructions strictly prohibit invented emotions, judgmental framing, or clinical/psychological diagnoses. Never overwrites the user's reflection.

## 5. Service 5 — Weekly & Monthly AI Summaries

- **Module:** `src/services/ai/services/period-summary.ts`
- **Endpoint:** `POST /api/ai/summaries` (`{ periodType: 'weekly' | 'monthly', anchorDate?, forceRefresh? }`)
- **Behavior:** Computes explicit timezone-aware bounds, retrieves period entries/reflections/goals/milestones/reminders, and hashes the canonical record list into `source_fingerprint`. Checks per-user `public.ai_summary_cache` and returns cached summary only if `source_fingerprint` matches exactly. Explicitly separates `verifiedObservations` (citation-required) from `interpretations`.

## 6. Service 6 — Goal & Contextual Insight Assistant

- **Module:** `src/services/ai/services/goal-insights.ts`
- **Endpoint:** `POST /api/ai/goal-insights` (`{ persistSuggestions?, staleThresholdDays? }`)
- **Behavior:** Computes actual goal progress percentages, milestone counts, and staleness directly from PostgreSQL (never fabricates stats). Synthesizes grounded patterns and optional proposed next steps (`create_reminder`, `create_milestone`, `create_timeline_entry`). When `persistSuggestions: true`, persists rows strictly as `pending` in `public.ai_suggestions` for explicit user review.

## 7. Approval-Gated Action Executor

- **Module:** `src/services/ai/suggestions.ts`
- **Endpoint:** `POST /api/ai/suggestions/:id/decision` (`{ decision: 'approve' | 'reject' }`)
- **Allowlisted Actions:** `create_reminder`, `create_timeline_entry`, `add_tags`, `link_goal`, `create_milestone`, `link_related_memory`, `reflection_prompt`.
- **Idempotency:** Calls `public.claim_ai_suggestion_for_execution(uuid)` atomically so concurrent or duplicate approval requests return `409` and never execute twice.

## 8. Semantic Embedding Sync Endpoint

- **Module:** `src/services/ai/embeddings.ts`
- **Endpoint:** `POST /api/ai/embeddings/sync` (`{ entryIds?, includeArchived?, maxEntries? }`)
- **Behavior:** Bounded batch (`<= 25`), SHA-256 `content_hash` deduplication, model version change detection, failed-row retry tracking, and soft-deleted embedding cleanup.
