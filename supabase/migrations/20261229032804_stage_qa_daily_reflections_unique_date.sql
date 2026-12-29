-- Replace non-unique (user_id, reflection_date) index with a unique index so
-- save_daily_reflection ON CONFLICT (user_id, reflection_date) works atomically
-- and prevents concurrent same-day duplicate reflection records.
DROP INDEX IF EXISTS public.daily_reflections_user_date_idx;
CREATE UNIQUE INDEX IF NOT EXISTS daily_reflections_user_date_unique_idx
  ON public.daily_reflections (user_id, reflection_date);
