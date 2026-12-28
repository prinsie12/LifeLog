-- ============================================================================
-- LIFELOG — Stage N2 Phase 1: Atomic Daily Reflection Persistence RPC
-- ============================================================================

-- Prevent duplicate daily_reflections rows for the same timeline entry on retry
CREATE UNIQUE INDEX IF NOT EXISTS daily_reflections_user_entry_key
  ON public.daily_reflections (user_id, entry_id)
  WHERE entry_id IS NOT NULL;

-- Atomic SECURITY INVOKER RPC used by both Web and Mobile to persist a daily
-- reflection across timeline_entries, daily_reflections, and tags in a single
-- RLS-enforced transaction without creating duplicates on retry.
CREATE OR REPLACE FUNCTION public.save_daily_reflection(
  p_entry_id uuid,
  p_reflection_id uuid,
  p_title text,
  p_content text,
  p_start_at timestamptz,
  p_timezone text,
  p_reflection_date date,
  p_responses jsonb,
  p_mood_score smallint DEFAULT NULL,
  p_tags text[] DEFAULT ARRAY['reflection', 'daily']::text[]
)
RETURNS TABLE (
  entry_id uuid,
  reflection_id uuid
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := (SELECT auth.uid());
  v_entry_id uuid := COALESCE(p_entry_id, pg_catalog.gen_random_uuid());
  v_reflection_id uuid := COALESCE(p_reflection_id, pg_catalog.gen_random_uuid());
  v_tag text;
  v_tag_id uuid;
  v_saved_reflection_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.timeline_entries (
    id,
    user_id,
    type,
    title,
    content,
    status,
    start_at,
    timezone,
    is_all_day,
    is_draft,
    hidden_from_on_this_day,
    collection
  )
  VALUES (
    v_entry_id,
    v_user_id,
    'reflection',
    pg_catalog.btrim(p_title),
    COALESCE(p_content, ''),
    'completed',
    p_start_at,
    COALESCE(NULLIF(pg_catalog.btrim(p_timezone), ''), 'UTC'),
    false,
    false,
    false,
    'Reflections'
  )
  ON CONFLICT (id) DO NOTHING;

  -- Verify caller actually owns v_entry_id (blocks attaching to another user's entry UUID)
  IF NOT EXISTS (
    SELECT 1
    FROM public.timeline_entries AS te
    WHERE te.id = v_entry_id
      AND te.user_id = v_user_id
  ) THEN
    RAISE EXCEPTION 'Timeline entry ownership verification failed' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.daily_reflections (
    id,
    user_id,
    entry_id,
    reflection_date,
    responses,
    mood_score
  )
  VALUES (
    v_reflection_id,
    v_user_id,
    v_entry_id,
    p_reflection_date,
    COALESCE(p_responses, '[]'::jsonb),
    p_mood_score
  )
  ON CONFLICT (user_id, entry_id) WHERE entry_id IS NOT NULL
  DO UPDATE SET
    reflection_date = EXCLUDED.reflection_date,
    responses = EXCLUDED.responses,
    mood_score = EXCLUDED.mood_score
  RETURNING id INTO v_saved_reflection_id;

  IF p_tags IS NOT NULL THEN
    FOREACH v_tag IN ARRAY p_tags LOOP
      v_tag := pg_catalog.lower(pg_catalog.btrim(COALESCE(v_tag, '')));
      IF pg_catalog.length(v_tag) BETWEEN 1 AND 60 THEN
        INSERT INTO public.entry_tags (user_id, name, normalized_name)
        VALUES (v_user_id, v_tag, v_tag)
        ON CONFLICT (user_id, normalized_name) DO UPDATE
          SET name = EXCLUDED.name
        RETURNING id INTO v_tag_id;

        INSERT INTO public.entry_tag_assignments (user_id, entry_id, tag_id)
        VALUES (v_user_id, v_entry_id, v_tag_id)
        ON CONFLICT (entry_id, tag_id) DO NOTHING;
      END IF;
    END LOOP;
  END IF;

  RETURN QUERY SELECT v_entry_id, v_saved_reflection_id;
END;
$$;

REVOKE ALL ON FUNCTION public.save_daily_reflection(uuid, uuid, text, text, timestamptz, text, date, jsonb, smallint, text[])
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_daily_reflection(uuid, uuid, text, text, timestamptz, text, date, jsonb, smallint, text[])
  TO authenticated;
