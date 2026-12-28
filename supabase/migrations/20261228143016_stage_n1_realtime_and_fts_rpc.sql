-- ============================================================================
-- LIFELOG — Stage N1: Supabase Realtime Publication & PostgreSQL FTS RPC
-- ============================================================================

-- 1. Enable Supabase Realtime publication + REPLICA IDENTITY FULL for live
--    cross-device sync across Web and Mobile (all tables strictly protected by RLS).
DO $$
DECLARE
  tbl text;
  realtime_tables text[] := ARRAY[
    'profiles',
    'user_settings',
    'timeline_entries',
    'entry_attachments',
    'entry_tag_assignments',
    'reminders',
    'reminder_logs',
    'notifications',
    'goals',
    'milestones',
    'ai_suggestions'
  ];
BEGIN
  FOREACH tbl IN ARRAY realtime_tables LOOP
    EXECUTE format('ALTER TABLE public.%I REPLICA IDENTITY FULL', tbl);
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    END IF;
  END LOOP;
END
$$;

-- 2. Authenticated SECURITY INVOKER PostgreSQL Full-Text Search RPC
--    Uses timeline_entries_search_gin_idx (GIN on search_vector) plus tag search,
--    strictly enforcing Row Level Security as the calling authenticated user.
CREATE OR REPLACE FUNCTION public.search_timeline_entries(
  p_query text,
  p_limit integer DEFAULT 100
)
RETURNS TABLE (
  entry_id uuid,
  rank real
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := (SELECT auth.uid());
  v_clean text := pg_catalog.btrim(COALESCE(p_query, ''));
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 100), 1), 250);
  v_tsq pg_catalog.tsquery;
  v_prefix_terms text;
  v_prefix_tsq pg_catalog.tsquery;
  v_tag_needle text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF v_clean = '' THEN
    RETURN;
  END IF;

  v_tsq := pg_catalog.websearch_to_tsquery('english', v_clean);
  v_tag_needle := pg_catalog.lower(pg_catalog.ltrim(v_clean, '#'));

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

  RETURN QUERY
  SELECT
    te.id AS entry_id,
    GREATEST(
      CASE
        WHEN v_tsq <> ''::pg_catalog.tsquery
          THEN COALESCE(pg_catalog.ts_rank_cd(te.search_vector, v_tsq), 0)
        ELSE 0
      END,
      CASE
        WHEN v_prefix_tsq IS NOT NULL
          THEN COALESCE(pg_catalog.ts_rank_cd(te.search_vector, v_prefix_tsq), 0) * 0.85
        ELSE 0
      END,
      0.1
    )::real AS rank
  FROM public.timeline_entries AS te
  WHERE te.user_id = v_user_id
    AND te.deleted_at IS NULL
    AND (
      (v_tsq <> ''::pg_catalog.tsquery AND te.search_vector @@ v_tsq)
      OR (v_prefix_tsq IS NOT NULL AND te.search_vector @@ v_prefix_tsq)
      OR (
        pg_catalog.length(v_tag_needle) >= 1
        AND EXISTS (
          SELECT 1
          FROM public.entry_tag_assignments AS eta
          JOIN public.entry_tags AS et
            ON et.id = eta.tag_id
          WHERE eta.entry_id = te.id
            AND eta.user_id = v_user_id
            AND et.user_id = v_user_id
            AND et.normalized_name LIKE '%' || v_tag_needle || '%'
        )
      )
    )
  ORDER BY rank DESC, te.start_at DESC
  LIMIT v_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.search_timeline_entries(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_timeline_entries(text, integer) TO authenticated;
