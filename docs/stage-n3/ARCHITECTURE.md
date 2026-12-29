# LIFELOG — Stage N3 AI Architecture

**Stage:** N3 — Grounded AI Intelligence, Semantic Memory & Intelligent Personal Assistant  
**Stack:** Next.js 16.5.3 Web PWA (`src/`) + Expo SDK 54 Mobile (`mobile/src/`) + Supabase PostgreSQL 17 (`pgvector 0.8.2`, RLS, Full-Text Search)

---

## 1. End-to-End Request Pipeline

Both Web (via SSR cookies) and Expo Mobile (via `Authorization: Bearer <supabase-jwt>`) call the exact same authenticated Next.js API routes under `/api/ai/*`. Mobile never instantiates an AI provider and never holds provider credentials.

```
Web PWA (SSR Cookie)  ─┐
                       ├──▶ src/lib/supabase/proxy.ts (fail-closed auth gate)
Expo Mobile (Bearer)  ─┘           │
                                   ▼
                     src/lib/supabase/request-auth.ts
                 (RLS-bound SupabaseClient + auth.getUser())
                                   │
                                   ▼
                        src/services/ai/guard.ts
        (user_settings.ai_enabled, audio_transcription_consent,
                24-hour per-user quota in ai_usage_logs)
                                   │
                                   ▼
                     src/lib/ai/memory-retrieval.ts
           (hybrid_search_memories RPC: pgvector HNSW + FTS,
          reflections, goals, milestones, hard context budget)
                                   │
                                   ▼
                      src/services/ai/provider.ts
           (Server-only Google / OpenAI / Anthropic adapter,
             timeout, bounded retry, strict Zod validation)
                                   │
                                   ▼
                      src/services/ai/grounding.ts
           (Citation ID verification, hallucination stripping,
            epistemic downgrading, insufficient-evidence guard)
                                   │
                                   ▼
                    Structured Response / Pending Suggestion
                (Approval-gated allowlisted execution via RPC)
```

---

## 2. Database Objects Added in Stage N3

Migration: `supabase/migrations/20261228152433_stage_n3_semantic_memory_and_ai_tables.sql`

| Object | Kind | Purpose |
|---|---|---|
| `extensions.vector` (`0.8.2`) | Extension | Vector storage and cosine similarity search |
| `public.ai_embeddings` | Table | One `extensions.vector(1536)` row per user `timeline_entry_id`, SHA-256 `content_hash`, model version, retry state, HNSW cosine index (`vector_cosine_ops`), `ON DELETE CASCADE` |
| `public.ai_suggestions` (extended) | Table | Non-destructive columns: `execution_status`, allowlisted `action_type`, `proposed_payload`, `source_references`, `applied_at`, `applied_result`, `execution_error`, `expires_at` |
| `public.ai_usage_logs` | Table | Metadata-only token/latency/status telemetry and 24-hour per-user quota enforcement; zero private content stored |
| `public.ai_summary_cache` | Table | Per-user scoped weekly/monthly summary cache invalidated automatically by `source_fingerprint` |
| `public.ai_related_dismissals` | Table | Cross-platform persistence of dismissed related-memory links |
| `public.hybrid_search_memories(...)` | `SECURITY INVOKER` RPC | Reciprocal Rank Fusion (RRF) over `ts_rank_cd` FTS + `pgvector` cosine distance, enforcing `auth.uid()`, deleted exclusion, archive flag, date bounds, and tag filters |
| `public.claim_ai_suggestion_for_execution(...)` | `SECURITY INVOKER` RPC | Atomic row-locked claim transitioning `pending` → `approved` while preventing duplicate concurrent execution |

---

## 3. Core Non-AI Independence

LIFELOG remains fully functional with `ai_enabled = false` or without `AI_API_KEY`:
- Timeline, Quick Capture, Memory Vault, LIFE PULSE reminders, Daily Reflection, Calendar, and deterministic Insights require zero AI.
- The Zero-style One-Line Capture Bar (`src/lib/capture/deterministic-parser.ts` & `mobile/src/lib/deterministic-capture.ts`) works offline and instantaneously via deterministic date/time/intent/tag parsing.
- Related Memory Discovery falls back seamlessly to PostgreSQL Full-Text Search, shared tags, and temporal proximity whenever embeddings are unavailable.
