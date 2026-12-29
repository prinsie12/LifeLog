-- LIFE PULSE 2.0+: Alert repeat count (0 = loop until max duration, 1..10 = exact repeats) and max alert duration in seconds
ALTER TABLE public.reminders
  ADD COLUMN IF NOT EXISTS alert_repeat_count integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS alert_duration_seconds integer NOT NULL DEFAULT 15;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'reminders_alert_repeat_count_check'
      AND conrelid = 'public.reminders'::regclass
  ) THEN
    ALTER TABLE public.reminders
      ADD CONSTRAINT reminders_alert_repeat_count_check
      CHECK (alert_repeat_count BETWEEN 0 AND 10);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'reminders_alert_duration_seconds_check'
      AND conrelid = 'public.reminders'::regclass
  ) THEN
    ALTER TABLE public.reminders
      ADD CONSTRAINT reminders_alert_duration_seconds_check
      CHECK (alert_duration_seconds BETWEEN 3 AND 60);
  END IF;
END $$;
