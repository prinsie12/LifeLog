-- ============================================================================
-- LIFELOG — Stage N2 Phase 6: pg_cron + pg_net + Supabase Vault Scheduler
-- ============================================================================
-- Zero hardcoded secrets or project URLs in this migration.
-- `lifelog_pulse_worker_secret` is generated cryptographically inside Vault.
-- `lifelog_project_url` is seeded per environment (see DEPLOYMENT_GUIDE.md).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- 1. Generate scoped worker invocation secret inside Supabase Vault if missing
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM vault.secrets WHERE name = 'lifelog_pulse_worker_secret'
  ) THEN
    PERFORM vault.create_secret(
      pg_catalog.encode(extensions.gen_random_bytes(32), 'hex'),
      'lifelog_pulse_worker_secret',
      'Scoped auth token for pg_cron -> lifelog-pulse Edge Function invocations'
    );
  END IF;
END
$$;

-- 2. Private scheduler dispatcher (never exposed to PostgREST / anon / authenticated)
CREATE OR REPLACE FUNCTION private.invoke_lifelog_pulse()
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_url text;
  v_secret text;
  v_request_id bigint;
BEGIN
  SELECT decrypted_secret
  INTO v_url
  FROM vault.decrypted_secrets
  WHERE name = 'lifelog_project_url'
  LIMIT 1;

  SELECT decrypted_secret
  INTO v_secret
  FROM vault.decrypted_secrets
  WHERE name = 'lifelog_pulse_worker_secret'
  LIMIT 1;

  IF v_url IS NULL OR pg_catalog.btrim(v_url) = '' OR v_secret IS NULL OR pg_catalog.length(v_secret) < 16 THEN
    INSERT INTO public.pulse_scheduler_runs (
      trigger_source,
      worker_token,
      status,
      error_message,
      finished_at
    )
    VALUES (
      'pg_cron',
      pg_catalog.gen_random_uuid(),
      'failed',
      'Vault secrets lifelog_project_url or lifelog_pulse_worker_secret are not configured',
      now()
    );
    RETURN NULL;
  END IF;

  SELECT net.http_post(
    url := pg_catalog.rtrim(v_url, '/') || '/functions/v1/lifelog-pulse',
    headers := pg_catalog.jsonb_build_object(
      'Content-Type', 'application/json',
      'X-Lifelog-Pulse-Token', v_secret
    ),
    body := pg_catalog.jsonb_build_object(
      'triggerSource', 'pg_cron',
      'batchSize', 25,
      'leaseSeconds', 120
    ),
    timeout_milliseconds := 10000
  )
  INTO v_request_id;

  RETURN v_request_id;
END;
$$;

REVOKE ALL ON FUNCTION private.invoke_lifelog_pulse() FROM PUBLIC, anon, authenticated;

-- 3. Operational helper to safely enable or pause the recurring cron job
CREATE OR REPLACE FUNCTION private.set_lifelog_pulse_schedule(p_enabled boolean)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_job_id bigint;
BEGIN
  FOR v_job_id IN
    SELECT jobid FROM cron.job WHERE jobname = 'lifelog-pulse-every-minute'
  LOOP
    PERFORM cron.unschedule(v_job_id);
  END LOOP;

  IF p_enabled THEN
    PERFORM cron.schedule(
      'lifelog-pulse-every-minute',
      '* * * * *',
      'SELECT private.invoke_lifelog_pulse();'
    );
    RETURN 'scheduled';
  END IF;

  RETURN 'disabled';
END;
$$;

REVOKE ALL ON FUNCTION private.set_lifelog_pulse_schedule(boolean) FROM PUBLIC, anon, authenticated;

-- 4. Idempotently register the 1-minute LIFE PULSE schedule (no duplicate registrations)
SELECT private.set_lifelog_pulse_schedule(true);
