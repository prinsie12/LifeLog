# LIFELOG — Stage N3 Privacy, Consent & Security Architecture

## 1. Privacy & Consent Controls

| Control | Storage / Enforcement | Behavior |
|---|---|---|
| `ai_enabled` | `public.user_settings` (default `false`), enforced server-side in `src/services/ai/guard.ts` | When `false`, all personal AI synthesis & embedding sync routes fail closed with `403 AI_DISABLED`. Core LIFELOG and deterministic capture remain 100% functional. |
| `audio_transcription_consent` | `public.user_settings` (default `false`), enforced in `assertAiAccess(..., { requiresAudioConsent: true })` | Blocks any AI audio processing (`403 AI_CONSENT_REQUIRED`) unless explicitly granted. `buildEntryEmbeddingDocument()` excludes binary photos and audio files by default. |
| Approval-Gated Mutations | `public.ai_suggestions` + `public.claim_ai_suggestion_for_execution` + allowlist in `src/services/ai/suggestions.ts` | AI cannot delete records, modify saved memories, or create reminders/entries/milestones without explicit user approval. |

## 2. Database Row Level Security & Isolation

- Every Stage N3 table (`ai_embeddings`, `ai_usage_logs`, `ai_summary_cache`, `ai_related_dismissals`, and extended `ai_suggestions`) has RLS enabled, zero `anon` privileges, and strict `(SELECT auth.uid()) = user_id` policies.
- `ai_embeddings` and `ai_related_dismissals` `INSERT`/`UPDATE` policies additionally verify ownership of the referenced `timeline_entries` row(s) in `WITH CHECK`, preventing cross-account foreign-key attachment even if a UUID were guessed.
- `hybrid_search_memories` and `claim_ai_suggestion_for_execution` are `SECURITY INVOKER` with `SET search_path = ''`, granted exclusively to `authenticated`.
- Supabase security & performance advisors verified **0 warnings** across all LIFELOG tables, indexes, and RPCs.

## 3. Credential Isolation & Zero-Content Logging

- `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL`, and `AI_EMBEDDING_MODEL` are strictly server-only (`import 'server-only'`, never prefixed with `NEXT_PUBLIC_` or `EXPO_PUBLIC_`).
- Mobile calls `/api/ai/*` over authenticated Bearer JWT headers and never bundles AI credentials or provider SDKs.
- `public.ai_usage_logs` records strictly operational metadata (`operation`, `provider`, `model`, `status`, token counts, latency, error code). Prompts, personal entries, reflections, and AI responses are **never** written to logs.

## 4. Data Deletion, Export & External Provider Disclosure

- **Account Deletion:** Deleting an account removes all private storage files, revokes global sessions, and cascades deletion across `ai_embeddings`, `ai_suggestions`, `ai_usage_logs`, `ai_summary_cache`, and `ai_related_dismissals` via `ON DELETE CASCADE`.
- **Personal Data Export:** `src/services/account/account-lifecycle.ts` exports all user-owned Stage N3 metadata (`aiSuggestions`, `aiEmbeddings` metadata, `aiUsageLogs`, `aiSummaryCache`, `aiRelatedDismissals`) strictly via the caller's RLS session.
- **External AI Provider Processing:** When a user enables AI and server credentials are configured (`google`, `openai`, or `anthropic`), only the bounded minimum retrieved text context (`<= 9,500` chars) for that request is transmitted over HTTPS to the configured provider API. Configure commercial/API accounts with zero-data-retention / no-training API terms before production release and disclose the active provider in the privacy policy.
