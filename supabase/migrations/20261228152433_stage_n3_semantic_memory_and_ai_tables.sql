-- ============================================================================
-- LIFELOG — Stage N3: pgvector Semantic Memory, AI Tables & Hybrid Search RPCs
-- ============================================================================

-- 1. Enable pgvector in the extensions schema
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

-- 2. Semantic Memory Embeddings (one active vector per user timeline entry)
CREATE TABLE IF NOT EXISTS public.ai_embeddings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  timeline_entry_id uuid NOT NULL UNIQUE REFERENCES public.timeline_entries (id) ON DELETE CASCADE,
  embedding extensions.vector(1536),
  embedding_model text NOT NULL CHECK (char_length(trim(embedding_model)) BETWEEN 1 AND 120),
  embedding_dimensions integer NOT NULL DEFAULT 1536 CHECK (embedding_dimensions > 0 AND embedding_dimensions <= 2000),
  content_hash text NOT NULL CHECK (char_length(trim(content_hash)) BETWEEN 8 AND 128),
  status text NOT NULL DEFAULT 'ready' CHECK (status IN ('pending', 'ready', 'failed')),
  retry_count integer NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_embeddings_user_status_idx
  ON public.ai_embeddings (user_id, status, updated_at DESC);

CREATE INDEX IF NOT EXISTS ai_embeddings_user_model_idx
  ON public.ai_embeddings (user_id, embedding_model);

CREATE INDEX IF NOT EXISTS ai_embeddings_hnsw_cosine_idx
  ON public.ai_embeddings
  USING hnsw (embedding extensions.vector_cosine_ops)
  WHERE (embedding IS NOT NULL AND status = 'ready');

CREATE OR REPLACE TRIGGER set_ai_embeddings_updated_at
  BEFORE UPDATE ON public.ai_embeddings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.ai_embeddings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.ai_embeddings FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_embeddings TO authenticated;

CREATE POLICY "ai_embeddings_select_own"
  ON public.ai_embeddings
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "ai_embeddings_insert_own"
  ON public.ai_embeddings
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
      SELECT 1
      FROM public.timeline_entries AS te
      WHERE te.id = timeline_entry_id
        AND te.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "ai_embeddings_update_own"
  ON public.ai_embeddings
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
      SELECT 1
      FROM public.timeline_entries AS te
      WHERE te.id = timeline_entry_id
        AND te.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "ai_embeddings_delete_own"
  ON public.ai_embeddings
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 3. Extend public.ai_suggestions non-destructively for structured approval-gated actions
ALTER TABLE public.ai_suggestions
  ADD COLUMN IF NOT EXISTS execution_status text NOT NULL DEFAULT 'pending'
    CHECK (execution_status IN ('pending', 'approved', 'rejected', 'expired', 'applied', 'failed')),
  ADD COLUMN IF NOT EXISTS action_type text NOT NULL DEFAULT 'create_reminder'
    CHECK (action_type IN (
      'create_reminder',
      'create_timeline_entry',
      'add_tags',
      'link_goal',
      'create_milestone',
      'link_related_memory',
      'reflection_prompt'
    )),
  ADD COLUMN IF NOT EXISTS proposed_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS source_references jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS applied_at timestamptz,
  ADD COLUMN IF NOT EXISTS applied_result jsonb,
  ADD COLUMN IF NOT EXISTS execution_error text,
  ADD COLUMN IF NOT EXISTS expires_at timestamptz;

UPDATE public.ai_suggestions
SET
  execution_status = 'applied',
  applied_at = COALESCE(applied_at, approved_at, updated_at)
WHERE status = 'approved'
  AND execution_status = 'pending';

UPDATE public.ai_suggestions
SET execution_status = 'rejected'
WHERE status = 'dismissed'
  AND execution_status = 'pending';

CREATE INDEX IF NOT EXISTS ai_suggestions_user_exec_status_idx
  ON public.ai_suggestions (user_id, execution_status, created_at DESC);

-- 4. AI Usage Logs (strictly metadata for token tracking & per-user quotas; ZERO private content)
CREATE TABLE IF NOT EXISTS public.ai_usage_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  operation text NOT NULL CHECK (char_length(trim(operation)) BETWEEN 1 AND 80),
  provider text NOT NULL CHECK (char_length(trim(provider)) BETWEEN 1 AND 40),
  model text NOT NULL CHECK (char_length(trim(model)) BETWEEN 1 AND 120),
  status text NOT NULL CHECK (status IN ('succeeded', 'failed', 'blocked')),
  prompt_tokens integer NOT NULL DEFAULT 0 CHECK (prompt_tokens >= 0),
  completion_tokens integer NOT NULL DEFAULT 0 CHECK (completion_tokens >= 0),
  total_tokens integer NOT NULL DEFAULT 0 CHECK (total_tokens >= 0),
  latency_ms integer NOT NULL DEFAULT 0 CHECK (latency_ms >= 0),
  error_code text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_usage_logs_user_created_idx
  ON public.ai_usage_logs (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS ai_usage_logs_user_op_created_idx
  ON public.ai_usage_logs (user_id, operation, created_at DESC);

ALTER TABLE public.ai_usage_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.ai_usage_logs FROM anon;
GRANT SELECT, INSERT ON public.ai_usage_logs TO authenticated;

CREATE POLICY "ai_usage_logs_select_own"
  ON public.ai_usage_logs
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "ai_usage_logs_insert_own"
  ON public.ai_usage_logs
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 5. Per-User Scoped AI Summary Cache (never cross-user; invalidated by source_fingerprint)
CREATE TABLE IF NOT EXISTS public.ai_summary_cache (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  period_type text NOT NULL CHECK (period_type IN ('weekly', 'monthly')),
  period_start date NOT NULL,
  period_end date NOT NULL,
  timezone text NOT NULL CHECK (char_length(trim(timezone)) BETWEEN 1 AND 100),
  source_fingerprint text NOT NULL CHECK (char_length(trim(source_fingerprint)) BETWEEN 8 AND 128),
  payload jsonb NOT NULL,
  model text NOT NULL CHECK (char_length(trim(model)) BETWEEN 1 AND 120),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ai_summary_cache_user_period_key UNIQUE (user_id, period_type, period_start, period_end, timezone)
);

CREATE OR REPLACE TRIGGER set_ai_summary_cache_updated_at
  BEFORE UPDATE ON public.ai_summary_cache
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.ai_summary_cache ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.ai_summary_cache FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_summary_cache TO authenticated;

CREATE POLICY "ai_summary_cache_select_own"
  ON public.ai_summary_cache
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "ai_summary_cache_insert_own"
  ON public.ai_summary_cache
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "ai_summary_cache_update_own"
  ON public.ai_summary_cache
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "ai_summary_cache_delete_own"
  ON public.ai_summary_cache
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 6. Dismissed Related-Memory Links (persists user dismissals across Web & Mobile)
CREATE TABLE IF NOT EXISTS public.ai_related_dismissals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  source_entry_id uuid NOT NULL REFERENCES public.timeline_entries (id) ON DELETE CASCADE,
  target_entry_id uuid NOT NULL REFERENCES public.timeline_entries (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ai_related_dismissals_unique_pair UNIQUE (user_id, source_entry_id, target_entry_id),
  CONSTRAINT ai_related_dismissals_no_self CHECK (source_entry_id <> target_entry_id)
);

CREATE INDEX IF NOT EXISTS ai_related_dismissals_source_idx
  ON public.ai_related_dismissals (source_entry_id);

CREATE INDEX IF NOT EXISTS ai_related_dismissals_target_idx
  ON public.ai_related_dismissals (target_entry_id);

ALTER TABLE public.ai_related_dismissals ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.ai_related_dismissals FROM anon;
GRANT SELECT, INSERT, DELETE ON public.ai_related_dismissals TO authenticated;

CREATE POLICY "ai_related_dismissals_select_own"
  ON public.ai_related_dismissals
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "ai_related_dismissals_insert_own"
  ON public.ai_related_dismissals
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
      SELECT 1
      FROM public.timeline_entries AS s
      WHERE s.id = source_entry_id
        AND s.user_id = (SELECT auth.uid())
    )
    AND EXISTS (
      SELECT 1
      FROM public.timeline_entries AS t
      WHERE t.id = target_entry_id
        AND t.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "ai_related_dismissals_delete_own"
  ON public.ai_related_dismissals
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 7. Hybrid Semantic + Full-Text Memory Search RPC (SECURITY INVOKER, strictly RLS-enforced)
CREATE OR REPLACE FUNCTION public.hybrid_search_memories(
  p_query text DEFAULT '',
  p_query_embedding extensions.vector(1536) DEFAULT NULL,
  p_limit integer DEFAULT 12,
  p_include_archived boolean DEFAULT false,
  p_start_at timestamptz DEFAULT NULL,
  p_end_at timestamptz DEFAULT NULL,
  p_tags text[] DEFAULT NULL,
  p_exclude_entry_id uuid DEFAULT NULL
)
RETURNS TABLE (
  entry_id uuid,
  fts_rank real,
  semantic_similarity real,
  hybrid_score real
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
#variable_conflict use_column
DECLARE
  v_user_id uuid := (SELECT auth.uid());
  v_clean text := pg_catalog.btrim(COALESCE(p_query, ''));
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 12), 1), 50);
  v_tsq pg_catalog.tsquery;
  v_prefix_terms text;
  v_prefix_tsq pg_catalog.tsquery;
  v_norm_tags text[];
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF v_clean <> '' THEN
    v_tsq := pg_catalog.websearch_to_tsquery('english', v_clean);
    SELECT pg_catalog.string_agg(tok || ':*', ' & ')
    INTO v_prefix_terms
    FROM (
      SELECT tok
      FROM pg_catalog.regexp_split_to_table(
        pg_catalog.regexp_replace(v_clean, '[^a-zA-Z0-9\s]+', ' ', 'g'),
        '\s+'
      ) AS tok
      WHERE pg_catalog.length(tok) >= 2
      LIMIT 8
    ) AS tokens;

    IF v_prefix_terms IS NOT NULL AND v_prefix_terms <> '' THEN
      v_prefix_tsq := pg_catalog.to_tsquery('english', v_prefix_terms);
    END IF;
  END IF;

  IF p_tags IS NOT NULL AND pg_catalog.array_length(p_tags, 1) > 0 THEN
    SELECT pg_catalog.array_agg(pg_catalog.lower(pg_catalog.btrim(pg_catalog.ltrim(t, '#'))))
    INTO v_norm_tags
    FROM pg_catalog.unnest(p_tags) AS t
    WHERE pg_catalog.btrim(pg_catalog.ltrim(t, '#')) <> '';
  END IF;

  RETURN QUERY
  WITH eligible AS (
    SELECT te.id, te.search_vector, te.start_at
    FROM public.timeline_entries AS te
    WHERE te.user_id = v_user_id
      AND te.deleted_at IS NULL
      AND (p_include_archived OR (te.archived_at IS NULL AND te.status <> 'archived'))
      AND (p_start_at IS NULL OR te.start_at >= p_start_at)
      AND (p_end_at IS NULL OR te.start_at <= p_end_at)
      AND (p_exclude_entry_id IS NULL OR te.id <> p_exclude_entry_id)
      AND (
        v_norm_tags IS NULL
        OR EXISTS (
          SELECT 1
          FROM public.entry_tag_assignments AS eta
          JOIN public.entry_tags AS et
            ON et.id = eta.tag_id
          WHERE eta.entry_id = te.id
            AND eta.user_id = v_user_id
            AND et.user_id = v_user_id
            AND et.normalized_name = ANY(v_norm_tags)
        )
      )
  ),
  fts_matches AS (
    SELECT
      e.id AS entry_id,
      GREATEST(
        CASE
          WHEN v_tsq IS NOT NULL AND v_tsq <> ''::pg_catalog.tsquery
            THEN COALESCE(pg_catalog.ts_rank_cd(e.search_vector, v_tsq), 0)
          ELSE 0
        END,
        CASE
          WHEN v_prefix_tsq IS NOT NULL
            THEN COALESCE(pg_catalog.ts_rank_cd(e.search_vector, v_prefix_tsq), 0) * 0.85
          ELSE 0
        END
      )::real AS score,
      ROW_NUMBER() OVER (
        ORDER BY GREATEST(
          CASE
            WHEN v_tsq IS NOT NULL AND v_tsq <> ''::pg_catalog.tsquery
              THEN COALESCE(pg_catalog.ts_rank_cd(e.search_vector, v_tsq), 0)
            ELSE 0
          END,
          CASE
            WHEN v_prefix_tsq IS NOT NULL
              THEN COALESCE(pg_catalog.ts_rank_cd(e.search_vector, v_prefix_tsq), 0) * 0.85
            ELSE 0
          END
        ) DESC, e.start_at DESC
      ) AS rank_ix
    FROM eligible AS e
    WHERE v_clean <> ''
      AND (
        (v_tsq IS NOT NULL AND v_tsq <> ''::pg_catalog.tsquery AND e.search_vector @@ v_tsq)
        OR (v_prefix_tsq IS NOT NULL AND e.search_vector @@ v_prefix_tsq)
      )
    LIMIT v_limit * 3
  ),
  semantic_matches AS (
    SELECT
      ae.timeline_entry_id AS entry_id,
      (1.0 - (ae.embedding OPERATOR(extensions.<=>) p_query_embedding))::real AS similarity,
      ROW_NUMBER() OVER (
        ORDER BY (ae.embedding OPERATOR(extensions.<=>) p_query_embedding) ASC
      ) AS rank_ix
    FROM public.ai_embeddings AS ae
    JOIN eligible AS e
      ON e.id = ae.timeline_entry_id
    WHERE p_query_embedding IS NOT NULL
      AND ae.user_id = v_user_id
      AND ae.status = 'ready'
      AND ae.embedding IS NOT NULL
    ORDER BY (ae.embedding OPERATOR(extensions.<=>) p_query_embedding) ASC
    LIMIT v_limit * 3
  ),
  fused AS (
    SELECT
      COALESCE(f.entry_id, s.entry_id) AS entry_id,
      COALESCE(f.score, 0)::real AS fts_rank,
      COALESCE(s.similarity, 0)::real AS semantic_similarity,
      (
        COALESCE(1.0 / (50.0 + f.rank_ix), 0.0) * 1.0 +
        COALESCE(1.0 / (50.0 + s.rank_ix), 0.0) * 1.15
      )::real AS hybrid_score
    FROM fts_matches AS f
    FULL OUTER JOIN semantic_matches AS s
      ON f.entry_id = s.entry_id
  )
  SELECT
    fused.entry_id,
    fused.fts_rank,
    fused.semantic_similarity,
    fused.hybrid_score
  FROM fused
  JOIN eligible AS e
    ON e.id = fused.entry_id
  ORDER BY fused.hybrid_score DESC, e.start_at DESC
  LIMIT v_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.hybrid_search_memories(
  text,
  extensions.vector,
  integer,
  boolean,
  timestamptz,
  timestamptz,
  text[],
  uuid
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.hybrid_search_memories(
  text,
  extensions.vector,
  integer,
  boolean,
  timestamptz,
  timestamptz,
  text[],
  uuid
) TO authenticated;

-- 8. Atomic Approval Claim RPC (prevents duplicate concurrent execution of an AI suggestion)
CREATE OR REPLACE FUNCTION public.claim_ai_suggestion_for_execution(
  p_suggestion_id uuid
)
RETURNS TABLE (
  id uuid,
  user_id uuid,
  suggestion_type text,
  action_type text,
  title text,
  rationale text,
  suggested_at timestamptz,
  source_entry_ids uuid[],
  source_references jsonb,
  proposed_payload jsonb,
  execution_status text
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
#variable_conflict use_column
DECLARE
  v_user_id uuid := (SELECT auth.uid());
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  -- Mark expired pending suggestion if past expiration
  UPDATE public.ai_suggestions
  SET
    execution_status = 'expired',
    status = 'dismissed',
    dismissed_at = COALESCE(dismissed_at, now())
  WHERE id = p_suggestion_id
    AND user_id = v_user_id
    AND execution_status = 'pending'
    AND expires_at IS NOT NULL
    AND expires_at <= now();

  -- Atomically claim pending suggestion for single execution
  RETURN QUERY
  UPDATE public.ai_suggestions
  SET
    status = 'approved',
    execution_status = 'approved',
    approved_at = now(),
    execution_error = NULL
  WHERE id = p_suggestion_id
    AND user_id = v_user_id
    AND status = 'pending'
    AND execution_status = 'pending'
    AND (expires_at IS NULL OR expires_at > now())
  RETURNING
    ai_suggestions.id,
    ai_suggestions.user_id,
    ai_suggestions.suggestion_type,
    ai_suggestions.action_type,
    ai_suggestions.title,
    ai_suggestions.rationale,
    ai_suggestions.suggested_at,
    ai_suggestions.source_entry_ids,
    ai_suggestions.source_references,
    ai_suggestions.proposed_payload,
    ai_suggestions.execution_status;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_ai_suggestion_for_execution(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_ai_suggestion_for_execution(uuid) TO authenticated;
