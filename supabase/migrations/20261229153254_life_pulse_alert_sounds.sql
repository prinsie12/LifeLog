-- LIFE PULSE 2.0: Per-reminder alert sound preset and optional private custom audio clip path
ALTER TABLE public.reminders
  ADD COLUMN IF NOT EXISTS alert_sound text NOT NULL DEFAULT 'default',
  ADD COLUMN IF NOT EXISTS custom_sound_path text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'reminders_alert_sound_check'
      AND conrelid = 'public.reminders'::regclass
  ) THEN
    ALTER TABLE public.reminders
      ADD CONSTRAINT reminders_alert_sound_check
      CHECK (alert_sound IN ('default', 'gentle_chime', 'crisp_bell', 'pixel_ping', 'vibrate', 'silent', 'custom'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'reminders_custom_sound_path_check'
      AND conrelid = 'public.reminders'::regclass
  ) THEN
    ALTER TABLE public.reminders
      ADD CONSTRAINT reminders_custom_sound_path_check
      CHECK (custom_sound_path IS NULL OR char_length(trim(custom_sound_path)) BETWEEN 1 AND 512);
  END IF;
END $$;
