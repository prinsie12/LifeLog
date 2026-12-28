# LIFELOG — Stage N2 Operations Runbook

## 1. Checking LIFE PULSE Health

### Recent Scheduler Executions
```sql
SELECT id, trigger_source, claimed_count, processed_count, deferred_count, retried_count, failed_count, status, error_message, started_at, finished_at
FROM public.pulse_scheduler_runs
ORDER BY started_at DESC
LIMIT 20;
```

### Recent `pg_net` HTTP Dispatches
```sql
SELECT id, status_code, error_msg, created
FROM net._http_response
ORDER BY created DESC
LIMIT 20;
```

### Active Claims, Retries & Dead-Lettered Reminders
```sql
SELECT id, status, processing_state, next_execution_at, active_occurrence_at, deferred_until, next_attempt_at, attempt_count, max_attempts, claim_expires_at, last_error
FROM public.reminders
WHERE processing_state IN ('claimed', 'deferred', 'retrying', 'dead_letter')
ORDER BY updated_at DESC
LIMIT 50;
```

---

## 2. Safely Pausing or Re-Enabling the Scheduler

Pause `lifelog-pulse-every-minute` without deleting migrations or data:

```sql
SELECT private.set_lifelog_pulse_schedule(false);
```

Re-enable the 1-minute schedule:

```sql
SELECT private.set_lifelog_pulse_schedule(true);
```

Verify active state:

```sql
SELECT jobid, jobname, schedule, active FROM cron.job WHERE jobname = 'lifelog-pulse-every-minute';
```

---

## 3. Manual Recovery / Re-Trigger

### Trigger an Immediate Worker Pass from SQL
```sql
SELECT private.invoke_lifelog_pulse();
```

### Recovering Dead-Lettered Reminders
Reminders that exhaust `max_attempts` transition to `processing_state = 'dead_letter'` (their `status` remains `'scheduled'` or `'snoozed'` — they are never silently deleted or completed).

- **User-driven recovery:** Rescheduling or snoozing the reminder automatically fires `reset_reminder_processing_before_update`, resetting `processing_state = 'idle'` and `attempt_count = 0`.
- **Operator bulk recovery (after fixing an upstream outage):**
  ```sql
  UPDATE public.reminders
  SET processing_state = 'idle', attempt_count = 0, next_attempt_at = now(), last_error = NULL
  WHERE processing_state = 'dead_letter'
    AND status IN ('scheduled', 'snoozed');
  ```

---

## 4. Rotating the Scoped Vault Worker Token

To rotate `lifelog_pulse_worker_secret` with zero downtime:

```sql
SELECT vault.update_secret(
  (SELECT id FROM vault.secrets WHERE name = 'lifelog_pulse_worker_secret'),
  encode(extensions.gen_random_bytes(32), 'hex')
);
```

Both `private.invoke_lifelog_pulse()` and `public.verify_pulse_worker_token()` read dynamically from `vault.decrypted_secrets`, so rotation takes effect immediately on the next tick without redeploying the Edge Function.

---

## 5. Known Limitations

1. **Scheduler Granularity:** `pg_cron` runs every 1 minute (`* * * * *`), so reminder execution latency is bounded to ~0–60 seconds after the due timestamp.
2. **`pg_net` Queue Visibility:** `pg_net` queues outgoing headers in `net.http_request_queue` briefly before dispatch. LIFELOG mitigates this by passing ONLY the scoped `lifelog_pulse_worker_secret` (never `SUPABASE_SERVICE_ROLE_KEY`).
3. **Web Push Delivery Semantics:** HTTP 201/202 from a browser push gateway means the push service accepted the message (`delivery_outcome = 'provider_accepted'`), not guaranteed screen display if the user's device is offline or OS Do-Not-Disturb is active.
4. **Live Edge Function VAPID Secrets:** Browser push delivery from `lifelog-pulse` requires setting `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` in Supabase Edge Function Secrets (local `.env.local` already has a generated dev keypair for Next.js subscription registration).
