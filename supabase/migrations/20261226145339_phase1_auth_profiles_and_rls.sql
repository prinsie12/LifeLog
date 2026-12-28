-- ============================================================================
-- LIFELOG — Phase 1 Migration: Profiles, User Settings & Row Level Security
-- ============================================================================
-- Security invariants:
-- 1. RLS enabled on every table in `public`.
-- 2. Explicit per-command policies scoped with `TO authenticated` (never auth.role()).
-- 3. `(SELECT auth.uid()) = user_id` cached subquery pattern for RLS performance.
-- 4. Both USING and WITH CHECK on UPDATE policies to prevent ownership reassignment.
-- 5. Privileged signup trigger function lives in non-exposed `private` schema with
--    EXECUTE revoked from PUBLIC, anon, and authenticated.
-- ============================================================================

-- 1. Non-exposed schema for internal privileged trigger functions
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;

-- 2. Shared SECURITY INVOKER updated_at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 3. Profiles table (1:1 with auth.users)
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  display_name text NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 1 AND 120),
  avatar_storage_path text,
  timezone text NOT NULL DEFAULT 'UTC' CHECK (char_length(trim(timezone)) BETWEEN 1 AND 100),
  onboarding_completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profiles_user_id_key UNIQUE (user_id)
);

CREATE TRIGGER set_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 4. User settings table (1:1 with auth.users)
CREATE TABLE public.user_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  theme text NOT NULL DEFAULT 'system' CHECK (theme IN ('light', 'dark', 'system')),
  ai_enabled boolean NOT NULL DEFAULT true,
  audio_transcription_consent boolean NOT NULL DEFAULT false,
  in_app_notifications_enabled boolean NOT NULL DEFAULT true,
  web_push_enabled boolean NOT NULL DEFAULT false,
  quiet_hours_start time,
  quiet_hours_end time,
  preferences jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_settings_user_id_key UNIQUE (user_id),
  CONSTRAINT user_settings_quiet_hours_pair CHECK (
    (quiet_hours_start IS NULL AND quiet_hours_end IS NULL)
    OR (
      quiet_hours_start IS NOT NULL
      AND quiet_hours_end IS NOT NULL
      AND quiet_hours_start <> quiet_hours_end
    )
  )
);

CREATE TRIGGER set_user_settings_updated_at
  BEFORE UPDATE ON public.user_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 5. Explicit table grants (deny anon, allow authenticated under RLS)
REVOKE ALL ON public.profiles FROM anon;
REVOKE ALL ON public.user_settings FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_settings TO authenticated;

-- 6. Row Level Security — profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "profiles_select_own"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "profiles_insert_own"
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "profiles_update_own"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "profiles_delete_own"
  ON public.profiles
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 7. Row Level Security — user_settings
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "user_settings_select_own"
  ON public.user_settings
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "user_settings_insert_own"
  ON public.user_settings
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "user_settings_update_own"
  ON public.user_settings
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "user_settings_delete_own"
  ON public.user_settings
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 8. Provision baseline profile + user_settings on new auth.users signup
--    Note: raw_user_meta_data is used ONLY for cosmetic initial display_name,
--    never for any authorization decision.
CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  initial_name text;
BEGIN
  initial_name := left(
    COALESCE(
      NULLIF(trim(NEW.raw_user_meta_data ->> 'display_name'), ''),
      NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
      'LIFELOG Member'
    ),
    120
  );

  INSERT INTO public.profiles (user_id, display_name, timezone)
  VALUES (NEW.id, initial_name, 'UTC')
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.user_settings (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION private.handle_new_user() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION private.handle_new_user();

-- 9. Atomic SECURITY INVOKER onboarding RPC (single transaction, RLS-enforced)
CREATE OR REPLACE FUNCTION public.complete_user_onboarding(
  p_display_name text,
  p_timezone text,
  p_theme text,
  p_in_app_notifications_enabled boolean,
  p_web_push_enabled boolean,
  p_quiet_hours_start time,
  p_quiet_hours_end time
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := (SELECT auth.uid());
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.profiles (
    user_id,
    display_name,
    timezone,
    onboarding_completed_at
  )
  VALUES (
    v_user_id,
    trim(p_display_name),
    trim(p_timezone),
    now()
  )
  ON CONFLICT (user_id) DO UPDATE
  SET
    display_name = EXCLUDED.display_name,
    timezone = EXCLUDED.timezone,
    onboarding_completed_at = COALESCE(public.profiles.onboarding_completed_at, now());

  INSERT INTO public.user_settings (
    user_id,
    theme,
    in_app_notifications_enabled,
    web_push_enabled,
    quiet_hours_start,
    quiet_hours_end
  )
  VALUES (
    v_user_id,
    p_theme,
    p_in_app_notifications_enabled,
    p_web_push_enabled,
    p_quiet_hours_start,
    p_quiet_hours_end
  )
  ON CONFLICT (user_id) DO UPDATE
  SET
    theme = EXCLUDED.theme,
    in_app_notifications_enabled = EXCLUDED.in_app_notifications_enabled,
    web_push_enabled = EXCLUDED.web_push_enabled,
    quiet_hours_start = EXCLUDED.quiet_hours_start,
    quiet_hours_end = EXCLUDED.quiet_hours_end;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_user_onboarding(text, text, text, boolean, boolean, time, time)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_user_onboarding(text, text, text, boolean, boolean, time, time)
  TO authenticated;
