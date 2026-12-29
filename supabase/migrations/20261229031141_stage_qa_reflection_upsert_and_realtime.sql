-- ============================================================================
-- LIFELOG — Full-System QA Remediation Migration (Additive / Non-Destructive)
-- 1. Fix BUG-001: Make save_daily_reflection safely upsert same-day reflections
--    by reusing the existing (user_id, reflection_date) row and updating its
--    linked timeline_entries record atomically (eliminating 23505 crashes and
--    preventing duplicate timeline entries on same-day edits/retries).
-- 2. Expand supabase_realtime publication cleanly to include daily_reflections,
--    entry_tags, ai_related_dismissals, and notification_subscriptions.
-- ============================================================================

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
#variable_conflict use_column
DECLARE
  v_user_id uuid := (SELECT auth.uid());
  v_existing_reflection_id uuid;
  v_existing_entry_id uuid;
  v_entry_id uuid;
  v_reflection_id uuid;
  v_tag text;
  v_tag_id uuid;
  v_saved_reflection_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  -- Check if a daily reflection already exists for this user + calendar date (lock row)
  SELECT dr.id, dr.entry_id
  INTO v_existing_reflection_id, v_existing_entry_id
  FROM public.daily_reflections AS dr
  WHERE dr.user_id = v_user_id
    AND dr.reflection_date = p_reflection_date
  FOR UPDATE;

  -- Reuse existing linked timeline_entry if it still exists and belongs to the user
  IF v_existing_entry_id IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.timeline_entries AS te
    WHERE te.id = v_existing_entry_id
      AND te.user_id = v_user_id
      AND te.deleted_at IS NULL
  ) THEN
    v_entry_id := v_existing_entry_id;
  ELSE
    v_entry_id := COALESCE(p_entry_id, pg_catalog.gen_random_uuid());
  END IF;

  v_reflection_id := COALESCE(v_existing_reflection_id, p_reflection_id, pg_catalog.gen_random_uuid());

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
  ON CONFLICT (id) DO UPDATE SET
    title = EXCLUDED.title,
    content = EXCLUDED.content,
    status = 'completed',
    archived_at = NULL,
    is_draft = false,
    timezone = EXCLUDED.timezone
  WHERE public.timeline_entries.user_id = v_user_id;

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
  ON CONFLICT (user_id, reflection_date)
  DO UPDATE SET
    entry_id = EXCLUDED.entry_id,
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

-- Expand Supabase Realtime publication cleanly for full cross-device parity
DO $$
DECLARE
  tbl text;
  extra_tables text[] := ARRAY[
    'daily_reflections',
    'entry_tags',
    'ai_related_dismissals',
    'notification_subscriptions'
  ];
BEGIN
  FOREACH tbl IN ARRAY extra_tables LOOP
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
