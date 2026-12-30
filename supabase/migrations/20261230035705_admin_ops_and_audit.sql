-- LIFELOG Admin Operations & Audit Schema (Privacy-First, Zero-Trust)

-- 1. Append-only server-side admin audit log (RLS enabled with ZERO client policies)
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  action text NOT NULL CHECK (char_length(trim(action)) BETWEEN 2 AND 100),
  target_user_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admin_audit_logs_created_at_idx
  ON public.admin_audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS admin_audit_logs_admin_created_idx
  ON public.admin_audit_logs (admin_user_id, created_at DESC);

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.admin_audit_logs FROM anon, authenticated;

-- 2. Singleton platform operational controls (read-only for authenticated, server-only writes)
CREATE TABLE IF NOT EXISTS public.system_settings (
  id text PRIMARY KEY CHECK (id = 'default'),
  maintenance_mode boolean NOT NULL DEFAULT false,
  signups_enabled boolean NOT NULL DEFAULT true,
  ai_global_enabled boolean NOT NULL DEFAULT true,
  voice_reminders_enabled boolean NOT NULL DEFAULT true,
  ai_daily_limit_default integer NOT NULL DEFAULT 120 CHECK (ai_daily_limit_default BETWEEN 5 AND 2000),
  updated_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.system_settings (id)
VALUES ('default')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'system_settings'
      AND policyname = 'system_settings_authenticated_select'
  ) THEN
    CREATE POLICY system_settings_authenticated_select
      ON public.system_settings
      FOR SELECT
      TO authenticated
      USING (true);
  END IF;
END $$;

REVOKE INSERT, UPDATE, DELETE ON TABLE public.system_settings FROM anon, authenticated;
REVOKE SELECT ON TABLE public.system_settings FROM anon;
