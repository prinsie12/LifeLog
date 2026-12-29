# LIFELOG — Stage N3 Deployment & Operations Guide

## 1. Database Migration (Already Applied to Live `LifeLog` Project)

Migration file: `supabase/migrations/20261228152433_stage_n3_semantic_memory_and_ai_tables.sql`

- Applied cleanly to live Supabase project `nlrwdbcpnhvhkhprbudr` (`eu-west-1`, PostgreSQL 17.12).
- Enables `pgvector` (`0.8.2`) in schema `extensions`, creates `ai_embeddings`, `ai_usage_logs`, `ai_summary_cache`, `ai_related_dismissals`, extends `ai_suggestions`, and installs `hybrid_search_memories` + `claim_ai_suggestion_for_execution`.

To apply to a fresh Supabase environment:
```bash
supabase db push
```

## 2. Server Environment Configuration (Web / Vercel / `.env.local`)

Configure strictly server-side (NEVER prefix with `NEXT_PUBLIC_`):

```env
# Choose one: google | openai | anthropic
AI_PROVIDER=google
AI_API_KEY=<your-server-side-api-key>

# Optional model overrides (defaults: gemini-2.5-flash / gpt-4o-mini / claude-3-5-haiku-latest)
AI_MODEL=gemini-2.5-flash
AI_EMBEDDING_MODEL=gemini-embedding-001

# Cost & reliability controls
AI_DAILY_REQUEST_LIMIT=120
AI_REQUEST_TIMEOUT_MS=25000
```

> **Note on Embeddings by Provider:**
> - `google` (`gemini-embedding-001`, 1536-dim) and `openai` (`text-embedding-3-small`, 1536-dim) support both structured generation and pgvector embeddings natively.
> - `anthropic` supports structured generation cleanly and falls back to PostgreSQL Full-Text Search + tag + date retrieval for memory search and related memories.

## 3. Mobile Environment Configuration (`mobile/.env`)

Mobile shares the Next.js server AI API via Bearer JWT and NEVER stores AI API keys:

```env
EXPO_PUBLIC_SUPABASE_URL=https://nlrwdbcpnhvhkhprbudr.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
EXPO_PUBLIC_AUTH_REDIRECT_URL=http://<LAN-IP-OR-PROD-DOMAIN>/auth/confirmed
EXPO_PUBLIC_API_URL=http://<LAN-IP-OR-PROD-DOMAIN>
```

For production deployment on Vercel, set `EXPO_PUBLIC_API_URL=https://<your-vercel-domain>`.

## 4. Verification Checklist After Setting `AI_API_KEY`

1. Verify `GET /api/health` reports `stage: "N3"` and `integrations.aiProvider: true`.
2. Sign in to LIFELOG, open **Settings**, and toggle **AI assistance** ON (`user_settings.ai_enabled = true`).
3. Open **Life Insights → 05 Personal Intelligence** and click **Sync semantic index** (`POST /api/ai/embeddings/sync`).
4. Ask a grounded question about an existing entry and confirm clickable verified citations appear.
5. Generate a Weekly summary and confirm a second request returns `Cached (source unchanged)`.
6. Edit or add an entry in that week and confirm the summary regenerates automatically (`Freshly grounded`).
7. Queue a goal insight suggestion and approve it in **LIFE PULSE**; verify a reminder is created once (`source = ai_approved`) and cannot be applied twice.

## 5. Known Limitations & Operational Notes

- External live LLM calls require populating `AI_PROVIDER` and `AI_API_KEY` on the server; without them, deterministic 1-line capture, FTS + tag related memories, and all non-AI LIFELOG modules continue working, while LLM-dependent endpoints return typed `503 AI_NOT_CONFIGURED`.
- Audio transcription for voice notes is intentionally not auto-invoked; it remains gated behind `user_settings.audio_transcription_consent`.
- Per-user daily quotas are enforced via `public.ai_usage_logs` (`AI_DAILY_REQUEST_LIMIT`). For multi-region high-throughput bursts, optional Upstash Redis rate limiting (`UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`) can be layered in front of `/api/ai/*`.
