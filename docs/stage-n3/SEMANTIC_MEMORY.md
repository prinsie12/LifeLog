# LIFELOG — Semantic Memory Infrastructure (`pgvector`)

## 1. Schema & Indexing

`public.ai_embeddings` stores one semantic vector per eligible user `timeline_entries` row:

- `timeline_entry_id uuid NOT NULL UNIQUE REFERENCES public.timeline_entries(id) ON DELETE CASCADE`
- `embedding extensions.vector(1536)` (compatible with Google `gemini-embedding-001` via `outputDimensionality: 1536` and OpenAI `text-embedding-3-small`)
- `embedding_model text NOT NULL` (explicit model versioning)
- `embedding_dimensions integer NOT NULL DEFAULT 1536`
- `content_hash text NOT NULL` (SHA-256 hex digest of canonical text document)
- `status text NOT NULL CHECK (status IN ('pending', 'ready', 'failed'))`
- `retry_count integer`, `last_error text` (error code only — zero private text)
- Partial HNSW index: `USING hnsw (embedding extensions.vector_cosine_ops) WHERE (embedding IS NOT NULL AND status = 'ready')`

## 2. Canonical Document Policy & Media Privacy

`buildEntryEmbeddingDocument()` extracts only user-authored textual fields (`type`, `start_at`, `title`, `collection`, `tags`, `content`, capped at `2400` chars). Binary photographs and voice audio recordings are **never** embedded automatically; any future audio transcription pipeline is strictly gated behind `user_settings.audio_transcription_consent`.

## 3. Lifecycle Guarantees

1. **Duplicate Prevention:** Unique constraint on `timeline_entry_id` plus pre-call skip when `status === 'ready'`, `content_hash` matches, and `embedding_model` matches.
2. **Update Detection:** Editing an entry's title, content, collection, or tags changes its SHA-256 `content_hash`, causing the next sync to re-embed only modified rows.
3. **Model Upgrades:** Changing `AI_EMBEDDING_MODEL` triggers controlled re-embedding of entries recorded under older model versions.
4. **Deletion Synchronization:**
   - Hard-deleting a timeline entry or user account immediately cascades deletion of `ai_embeddings` via PostgreSQL `ON DELETE CASCADE`.
   - Soft-deleted entries (`deleted_at IS NOT NULL`) are cleaned up during `syncEntryEmbeddings` and excluded unconditionally by `hybrid_search_memories`.
5. **Archived Entry Policy:** Archived entries (`archived_at IS NOT NULL` or `status = 'archived'`) are excluded from retrieval by default and only searched when the user explicitly opts in (`includeArchived: true`).

## 4. Hybrid Retrieval (`public.hybrid_search_memories`)

Executes as `SECURITY INVOKER` with `SET search_path = ''` and `OPERATOR(extensions.<=>)`:
- Combines PostgreSQL Full-Text Search (`ts_rank_cd` on `timeline_entries.search_vector` GIN index) and pgvector cosine similarity via **Reciprocal Rank Fusion** (`1 / (50 + fts_rank) * 1.0 + 1 / (50 + semantic_rank) * 1.15`).
- Pushes user ownership (`user_id = auth.uid()`), deleted status, archive filter, date bounds (`p_start_at`, `p_end_at`), tag filters (`p_tags`), and self-exclusion (`p_exclude_entry_id`) directly inside the SQL CTEs.
- Works gracefully even when `p_query_embedding IS NULL` (FTS-only fallback) or `p_query = ''` (semantic-only mode).
