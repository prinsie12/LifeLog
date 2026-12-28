-- ============================================================================
-- LIFELOG — Stage N2 Phases 2-3: Atomic LIFE PULSE Claiming, Idempotency & RPCs
-- ============================================================================

-- 1. Extend reminders with claim leasing, retry tracking, quiet-hours deferral,
--    and deterministic active occurrence tracking (preserving existing status values).
ALTER TABLE public.reminders
  ADD COLUMN IF NOT EXISTS processing_state text NOT NULL DEFAULT 'idle'
    CHECK (processing_state IN ('idle', 'claimed', 'deferred', 'retrying', 'dead_letter')),
  ADD COLUMN IF NOT EXISTS active_occurrence_at timestamptz,
  ADD COLUMN IF NOT EXISTS next_attempt_at timestamptz,
  ADD COLUMN IF NOT EXISTS deferred_until timestamptz,
  ADD COLUMN IF NOT EXISTS claimed_at timestamptz,
  ADD COLUMN IF NOT EXISTS claim_token uuid,
  ADD COLUMN IF NOT EXISTS claim_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS attempt_count integer NOT NULL DEFAULT 0
    CHECK (attempt_count >= 0),
  ADD COLUMN IF NOT EXISTS max_attempts integer NOT NULL DEFAULT 5
    CHECK (max_attempts BETWEEN 1 AND 20),
  ADD COLUMN IF NOT EXISTS last_attempt_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_error text,
  ADD COLUMN IF NOT EXISTS last_processed_at timestamptz;

CREATE INDEX IF NOT EXISTS reminders_claimable_due_idx
  ON public.reminders (COALESCE(next_attempt_at, next_execution_at), claim_expires_at)
  WHERE status IN ('scheduled', 'snoozed')
    AND processing_state <> 'dead_letter'
    AND next_execution_at IS NOT NULL;

-- Reset worker processing state cleanly when a user completes, dismisses,
-- cancels, or explicitly reschedules/snoozes a reminder outside an active claim.
CREATE OR REPLACE FUNCTION public.reset_reminder_processing_on_user_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NEW.status IN ('completed', 'dismissed', 'cancelled') THEN
    NEW.processing_state := 'idle';
    NEW.active_occurrence_at := NULL;
    NEW.next_attempt_at := NULL;
    NEW.deferred_until := NULL;
    NEW.claimed_at := NULL;
    NEW.claim_token := NULL;
    NEW.claim_expires_at := NULL;
  ELSIF OLD.next_execution_at IS DISTINCT FROM NEW.next_execution_at
    AND NEW.claim_token IS NULL
    AND OLD.claim_token IS NULL THEN
    NEW.processing_state := 'idle';
    NEW.active_occurrence_at := NULL;
    NEW.next_attempt_at := NULL;
    NEW.deferred_until := NULL;
    NEW.attempt_count := 0;
    NEW.last_error := NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER reset_reminder_processing_before_update
  BEFORE UPDATE ON public.reminders
  FOR EACH ROW
  EXECUTE FUNCTION public.reset_reminder_processing_on_user_change();

-- 2. Database-level idempotency on notifications (max 1 logical notification per occurrence)
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS occurrence_key text,
  ADD COLUMN IF NOT EXISTS action_url text;

CREATE UNIQUE INDEX IF NOT EXISTS notifications_user_occurrence_key
  ON public.notifications (user_id, occurrence_key)
  WHERE occurrence_key IS NOT NULL;

-- 3. Extend reminder_logs with deterministic occurrence_key, detailed delivery_outcome
--    (distinguishing push provider acceptance from human receipt), attempt_count,
--    HTTP provider status code, and subscription FK.
ALTER TABLE public.reminder_logs
  ADD COLUMN IF NOT EXISTS occurrence_key text,
  ADD COLUMN IF NOT EXISTS delivery_outcome text NOT NULL DEFAULT 'delivered'
    CHECK (delivery_outcome IN (
      'delivered',
      'provider_accepted',
      'deferred',
      'retrying',
      'permanent_failed',
      'expired_subscription'
    )),
  ADD COLUMN IF NOT EXISTS attempt_count integer NOT NULL DEFAULT 1
    CHECK (attempt_count >= 1),
  ADD COLUMN IF NOT EXISTS provider_status_code integer,
  ADD COLUMN IF NOT EXISTS subscription_id uuid
    REFERENCES public.notification_subscriptions (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS reminder_logs_subscription_id_idx
  ON public.reminder_logs (subscription_id)
  WHERE subscription_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS reminder_logs_in_app_occurrence_key
  ON public.reminder_logs (reminder_id, occurrence_key, channel)
  WHERE occurrence_key IS NOT NULL
    AND channel = 'in_app'
    AND delivery_outcome = 'delivered';

-- 4. Extend notification_subscriptions for Web Push expiration, revocation & failure tracking
ALTER TABLE public.notification_subscriptions
  ADD COLUMN IF NOT EXISTS expiration_time timestamptz,
  ADD COLUMN IF NOT EXISTS last_used_at timestamptz,
  ADD COLUMN IF NOT EXISTS failure_count integer NOT NULL DEFAULT 0
    CHECK (failure_count >= 0),
  ADD COLUMN IF NOT EXISTS last_error text,
  ADD COLUMN IF NOT EXISTS revoked_at timestamptz;

CREATE INDEX IF NOT EXISTS notification_subscriptions_user_active_idx
  ON public.notification_subscriptions (user_id, channel)
  WHERE is_active = true AND revoked_at IS NULL;

-- 5. Operational scheduler health log (strictly service_role only; RLS enabled, zero client grants)
CREATE TABLE IF NOT EXISTS public.pulse_scheduler_runs (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  trigger_source text NOT NULL
    CHECK (trigger_source IN ('pg_cron', 'manual', 'test', 'recovery')),
  worker_token uuid NOT NULL,
  claimed_count integer NOT NULL DEFAULT 0 CHECK (claimed_count >= 0),
  processed_count integer NOT NULL DEFAULT 0 CHECK (processed_count >= 0),
  deferred_count integer NOT NULL DEFAULT 0 CHECK (deferred_count >= 0),
  retried_count integer NOT NULL DEFAULT 0 CHECK (retried_count >= 0),
  failed_count integer NOT NULL DEFAULT 0 CHECK (failed_count >= 0),
  status text NOT NULL DEFAULT 'running'
    CHECK (status IN ('running', 'succeeded', 'partial_failure', 'failed')),
  error_message text,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);

CREATE INDEX IF NOT EXISTS pulse_scheduler_runs_started_idx
  ON public.pulse_scheduler_runs (started_at DESC);

ALTER TABLE public.pulse_scheduler_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pulse_scheduler_runs FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.pulse_scheduler_runs TO service_role;

-- 6. Atomic due-reminder claiming RPC using FOR UPDATE SKIP LOCKED
CREATE OR REPLACE FUNCTION public.claim_due_reminders(
  p_batch_size integer DEFAULT 25,
  p_lease_seconds integer DEFAULT 120,
  p_now timestamptz DEFAULT now()
)
RETURNS TABLE (
  reminder_id uuid,
  user_id uuid,
  entry_id uuid,
  title text,
  description text,
  scheduled_at timestamptz,
  reminder_timezone text,
  recurrence_rule text,
  status text,
  source text,
  next_execution_at timestamptz,
  active_occurrence_at timestamptz,
  deferred_until timestamptz,
  attempt_count integer,
  max_attempts integer,
  claim_token uuid,
  claim_expires_at timestamptz,
  profile_timezone text,
  in_app_notifications_enabled boolean,
  web_push_enabled boolean,
  quiet_hours_start time,
  quiet_hours_end time
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
DECLARE
  v_limit integer := LEAST(GREATEST(COALESCE(p_batch_size, 25), 1), 100);
  v_lease integer := LEAST(GREATEST(COALESCE(p_lease_seconds, 120), 15), 900);
  v_claim_token uuid := pg_catalog.gen_random_uuid();
  v_expires_at timestamptz := p_now + pg_catalog.make_interval(secs => v_lease);
BEGIN
  RETURN QUERY
  WITH eligible AS (
    SELECT r.id
    FROM public.reminders AS r
    WHERE r.status IN ('scheduled', 'snoozed')
      AND r.processing_state <> 'dead_letter'
      AND r.next_execution_at IS NOT NULL
      AND COALESCE(r.next_attempt_at, r.next_execution_at) <= p_now
      AND (r.claim_expires_at IS NULL OR r.claim_expires_at <= p_now)
    ORDER BY COALESCE(r.next_attempt_at, r.next_execution_at) ASC, r.id ASC
    LIMIT v_limit
    FOR UPDATE SKIP LOCKED
  ),
  claimed AS (
    UPDATE public.reminders AS r
    SET
      processing_state = 'claimed',
      claimed_at = p_now,
      claim_token = v_claim_token,
      claim_expires_at = v_expires_at,
      active_occurrence_at = COALESCE(r.active_occurrence_at, r.next_execution_at),
      last_attempt_at = p_now
    FROM eligible
    WHERE r.id = eligible.id
    RETURNING r.*
  )
  SELECT
    c.id AS reminder_id,
    c.user_id,
    c.entry_id,
    c.title,
    c.description,
    c.scheduled_at,
    c.timezone AS reminder_timezone,
    c.recurrence_rule,
    c.status,
    c.source,
    c.next_execution_at,
    c.active_occurrence_at,
    c.deferred_until,
    c.attempt_count,
    c.max_attempts,
    c.claim_token,
    c.claim_expires_at,
    COALESCE(p.timezone, c.timezone, 'UTC') AS profile_timezone,
    COALESCE(us.in_app_notifications_enabled, true) AS in_app_notifications_enabled,
    COALESCE(us.web_push_enabled, false) AS web_push_enabled,
    us.quiet_hours_start,
    us.quiet_hours_end
  FROM claimed AS c
  LEFT JOIN public.profiles AS p ON p.user_id = c.user_id
  LEFT JOIN public.user_settings AS us ON us.user_id = c.user_id
  ORDER BY COALESCE(c.next_attempt_at, c.next_execution_at) ASC, c.id ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_due_reminders(integer, integer, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_due_reminders(integer, integer, timestamptz)
  TO service_role;

-- 7. Atomic idempotent completion RPC (fenced by claim_token)
CREATE OR REPLACE FUNCTION public.complete_claimed_reminder(
  p_reminder_id uuid,
  p_claim_token uuid,
  p_occurrence_key text,
  p_occurrence_at timestamptz,
  p_next_execution_at timestamptz,
  p_notification_title text,
  p_notification_body text,
  p_action_url text DEFAULT '/pulse',
  p_create_in_app boolean DEFAULT true,
  p_processed_at timestamptz DEFAULT now()
)
RETURNS TABLE (
  applied boolean,
  notification_id uuid,
  notification_created boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
DECLARE
  v_rem public.reminders%ROWTYPE;
  v_notif_id uuid := NULL;
  v_notif_created boolean := false;
BEGIN
  SELECT *
  INTO v_rem
  FROM public.reminders
  WHERE id = p_reminder_id
    AND claim_token = p_claim_token
    AND status IN ('scheduled', 'snoozed')
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, NULL::uuid, false;
    RETURN;
  END IF;

  IF p_create_in_app THEN
    INSERT INTO public.notifications (
      user_id,
      reminder_id,
      entry_id,
      title,
      body,
      occurrence_key,
      action_url
    )
    VALUES (
      v_rem.user_id,
      v_rem.id,
      v_rem.entry_id,
      p_notification_title,
      COALESCE(p_notification_body, ''),
      p_occurrence_key,
      COALESCE(NULLIF(pg_catalog.btrim(p_action_url), ''), '/pulse')
    )
    ON CONFLICT (user_id, occurrence_key) WHERE occurrence_key IS NOT NULL
    DO NOTHING
    RETURNING id INTO v_notif_id;

    IF v_notif_id IS NOT NULL THEN
      v_notif_created := true;
    ELSE
      SELECT n.id INTO v_notif_id
      FROM public.notifications AS n
      WHERE n.user_id = v_rem.user_id
        AND n.occurrence_key = p_occurrence_key
      LIMIT 1;
    END IF;

    INSERT INTO public.reminder_logs (
      user_id,
      reminder_id,
      scheduled_for,
      channel,
      delivery_status,
      delivery_outcome,
      occurrence_key,
      attempt_count,
      delivered_at
    )
    VALUES (
      v_rem.user_id,
      v_rem.id,
      p_occurrence_at,
      'in_app',
      'delivered',
      'delivered',
      p_occurrence_key,
      GREATEST(v_rem.attempt_count + 1, 1),
      p_processed_at
    )
    ON CONFLICT (reminder_id, occurrence_key, channel)
      WHERE occurrence_key IS NOT NULL
        AND channel = 'in_app'
        AND delivery_outcome = 'delivered'
    DO NOTHING;
  END IF;

  IF p_next_execution_at IS NOT NULL THEN
    UPDATE public.reminders
    SET
      status = 'scheduled',
      snoozed_until = NULL,
      next_execution_at = p_next_execution_at,
      processing_state = 'idle',
      active_occurrence_at = NULL,
      next_attempt_at = NULL,
      deferred_until = NULL,
      claimed_at = NULL,
      claim_token = NULL,
      claim_expires_at = NULL,
      attempt_count = 0,
      last_error = NULL,
      last_processed_at = p_processed_at
    WHERE id = v_rem.id;
  ELSE
    UPDATE public.reminders
    SET
      status = 'completed',
      snoozed_until = NULL,
      next_execution_at = NULL,
      processing_state = 'idle',
      active_occurrence_at = NULL,
      next_attempt_at = NULL,
      deferred_until = NULL,
      claimed_at = NULL,
      claim_token = NULL,
      claim_expires_at = NULL,
      attempt_count = 0,
      last_error = NULL,
      last_processed_at = p_processed_at
    WHERE id = v_rem.id;
  END IF;

  RETURN QUERY SELECT true, v_notif_id, v_notif_created;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_claimed_reminder(uuid, uuid, text, timestamptz, timestamptz, text, text, text, boolean, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_claimed_reminder(uuid, uuid, text, timestamptz, timestamptz, text, text, text, boolean, timestamptz)
  TO service_role;

-- 8. Atomic quiet-hours deferral RPC (preserves active_occurrence_at without burning attempts)
CREATE OR REPLACE FUNCTION public.defer_claimed_reminder(
  p_reminder_id uuid,
  p_claim_token uuid,
  p_occurrence_key text,
  p_occurrence_at timestamptz,
  p_deferred_until timestamptz,
  p_reason text DEFAULT 'Deferred until quiet hours end',
  p_now timestamptz DEFAULT now()
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
DECLARE
  v_rem public.reminders%ROWTYPE;
BEGIN
  SELECT *
  INTO v_rem
  FROM public.reminders
  WHERE id = p_reminder_id
    AND claim_token = p_claim_token
    AND status IN ('scheduled', 'snoozed')
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  UPDATE public.reminders
  SET
    processing_state = 'deferred',
    active_occurrence_at = p_occurrence_at,
    deferred_until = p_deferred_until,
    next_attempt_at = p_deferred_until,
    claimed_at = NULL,
    claim_token = NULL,
    claim_expires_at = NULL
  WHERE id = v_rem.id;

  INSERT INTO public.reminder_logs (
    user_id,
    reminder_id,
    scheduled_for,
    channel,
    delivery_status,
    delivery_outcome,
    occurrence_key,
    attempt_count,
    error_message,
    delivered_at
  )
  VALUES (
    v_rem.user_id,
    v_rem.id,
    p_occurrence_at,
    'in_app',
    'deferred',
    'deferred',
    p_occurrence_key,
    GREATEST(v_rem.attempt_count + 1, 1),
    pg_catalog.left(COALESCE(p_reason, 'Deferred due to quiet hours'), 500),
    p_now
  );

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.defer_claimed_reminder(uuid, uuid, text, timestamptz, timestamptz, text, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.defer_claimed_reminder(uuid, uuid, text, timestamptz, timestamptz, text, timestamptz)
  TO service_role;

-- 9. Atomic failure / bounded retry / dead-letter RPC (never deletes or completes reminder)
CREATE OR REPLACE FUNCTION public.fail_claimed_reminder(
  p_reminder_id uuid,
  p_claim_token uuid,
  p_occurrence_key text,
  p_occurrence_at timestamptz,
  p_channel text,
  p_error_message text,
  p_is_permanent boolean DEFAULT false,
  p_retry_after_seconds integer DEFAULT 60,
  p_provider_status_code integer DEFAULT NULL,
  p_subscription_id uuid DEFAULT NULL,
  p_now timestamptz DEFAULT now()
)
RETURNS TABLE (
  applied boolean,
  attempt_count integer,
  dead_lettered boolean,
  next_attempt_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
DECLARE
  v_rem public.reminders%ROWTYPE;
  v_next_attempts integer;
  v_dead_letter boolean;
  v_next_retry timestamptz := NULL;
  v_safe_channel text := CASE
    WHEN p_channel IN ('in_app', 'web_push', 'device_local', 'email') THEN p_channel
    ELSE 'in_app'
  END;
BEGIN
  SELECT *
  INTO v_rem
  FROM public.reminders
  WHERE id = p_reminder_id
    AND claim_token = p_claim_token
    AND status IN ('scheduled', 'snoozed')
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 0, false, NULL::timestamptz;
    RETURN;
  END IF;

  v_next_attempts := v_rem.attempt_count + 1;
  v_dead_letter := COALESCE(p_is_permanent, false) OR v_next_attempts >= v_rem.max_attempts;

  IF NOT v_dead_letter THEN
    v_next_retry := p_now + pg_catalog.make_interval(secs => LEAST(GREATEST(COALESCE(p_retry_after_seconds, 60), 15), 86400));
  END IF;

  UPDATE public.reminders
  SET
    processing_state = CASE WHEN v_dead_letter THEN 'dead_letter' ELSE 'retrying' END,
    active_occurrence_at = p_occurrence_at,
    attempt_count = v_next_attempts,
    next_attempt_at = v_next_retry,
    last_attempt_at = p_now,
    last_error = pg_catalog.left(COALESCE(p_error_message, 'Unknown execution error'), 500),
    claimed_at = NULL,
    claim_token = NULL,
    claim_expires_at = NULL
  WHERE id = v_rem.id;

  INSERT INTO public.reminder_logs (
    user_id,
    reminder_id,
    scheduled_for,
    channel,
    delivery_status,
    delivery_outcome,
    occurrence_key,
    attempt_count,
    provider_status_code,
    subscription_id,
    error_message,
    delivered_at
  )
  VALUES (
    v_rem.user_id,
    v_rem.id,
    p_occurrence_at,
    v_safe_channel,
    'failed',
    CASE WHEN v_dead_letter THEN 'permanent_failed' ELSE 'retrying' END,
    p_occurrence_key,
    v_next_attempts,
    p_provider_status_code,
    p_subscription_id,
    pg_catalog.left(COALESCE(p_error_message, 'Unknown execution error'), 500),
    p_now
  );

  RETURN QUERY SELECT true, v_next_attempts, v_dead_letter, v_next_retry;
END;
$$;

REVOKE ALL ON FUNCTION public.fail_claimed_reminder(uuid, uuid, text, timestamptz, text, text, boolean, integer, integer, uuid, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fail_claimed_reminder(uuid, uuid, text, timestamptz, text, text, boolean, integer, integer, uuid, timestamptz)
  TO service_role;

-- 10. Per-subscription Web Push delivery outcome logger + expired subscription revocation
CREATE OR REPLACE FUNCTION public.record_push_delivery_result(
  p_user_id uuid,
  p_reminder_id uuid,
  p_subscription_id uuid,
  p_occurrence_key text,
  p_occurrence_at timestamptz,
  p_outcome text,
  p_attempt_count integer DEFAULT 1,
  p_provider_status_code integer DEFAULT NULL,
  p_error_message text DEFAULT NULL,
  p_now timestamptz DEFAULT now()
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
DECLARE
  v_outcome text := CASE
    WHEN p_outcome IN ('provider_accepted', 'retrying', 'permanent_failed', 'expired_subscription')
      THEN p_outcome
    ELSE 'permanent_failed'
  END;
  v_status text := CASE WHEN v_outcome = 'provider_accepted' THEN 'delivered' ELSE 'failed' END;
BEGIN
  INSERT INTO public.reminder_logs (
    user_id,
    reminder_id,
    scheduled_for,
    channel,
    delivery_status,
    delivery_outcome,
    occurrence_key,
    attempt_count,
    provider_status_code,
    subscription_id,
    error_message,
    delivered_at
  )
  VALUES (
    p_user_id,
    p_reminder_id,
    p_occurrence_at,
    'web_push',
    v_status,
    v_outcome,
    p_occurrence_key,
    GREATEST(COALESCE(p_attempt_count, 1), 1),
    p_provider_status_code,
    p_subscription_id,
    pg_catalog.left(p_error_message, 500),
    p_now
  );

  IF p_subscription_id IS NOT NULL THEN
    IF v_outcome = 'provider_accepted' THEN
      UPDATE public.notification_subscriptions
      SET last_used_at = p_now, failure_count = 0, last_error = NULL
      WHERE id = p_subscription_id AND user_id = p_user_id;
    ELSIF v_outcome = 'expired_subscription' THEN
      UPDATE public.notification_subscriptions
      SET
        is_active = false,
        revoked_at = p_now,
        failure_count = failure_count + 1,
        last_error = pg_catalog.left(COALESCE(p_error_message, 'Push subscription expired'), 500)
      WHERE id = p_subscription_id AND user_id = p_user_id;
    ELSE
      UPDATE public.notification_subscriptions
      SET
        failure_count = failure_count + 1,
        last_error = pg_catalog.left(p_error_message, 500)
      WHERE id = p_subscription_id AND user_id = p_user_id;
    END IF;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.record_push_delivery_result(uuid, uuid, uuid, text, timestamptz, text, integer, integer, text, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_push_delivery_result(uuid, uuid, uuid, text, timestamptz, text, integer, integer, text, timestamptz)
  TO service_role;

-- 11. Scoped Vault worker secret verification RPC (prevents exposing service_role in pg_net queue)
CREATE OR REPLACE FUNCTION public.verify_pulse_worker_token(p_token text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_expected text;
BEGIN
  IF p_token IS NULL OR pg_catalog.length(p_token) < 16 THEN
    RETURN false;
  END IF;

  SELECT decrypted_secret
  INTO v_expected
  FROM vault.decrypted_secrets
  WHERE name = 'lifelog_pulse_worker_secret'
  LIMIT 1;

  IF v_expected IS NULL OR pg_catalog.length(v_expected) < 16 THEN
    RETURN false;
  END IF;

  -- Constant-length digest comparison to avoid timing leakage
  RETURN extensions.digest(p_token, 'sha256') = extensions.digest(v_expected, 'sha256');
END;
$$;

REVOKE ALL ON FUNCTION public.verify_pulse_worker_token(text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_pulse_worker_token(text)
  TO service_role;
