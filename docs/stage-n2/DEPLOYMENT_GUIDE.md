# LIFELOG — Stage N2 Deployment Guide

## 1. Database Migrations (In Order)

All migrations are version-controlled in `supabase/migrations/`:

1. `20261226145339_phase1_auth_profiles_and_rls.sql`
2. `20261228140817_phase2_core_lifelog_schema_and_storage.sql`
3. `20261228143016_stage_n1_realtime_and_fts_rpc.sql`
4. `20261228145453_stage_n2_phase1_daily_reflection_rpc.sql`
5. `20261228150010_stage_n2_phase1_fix_reflection_rpc_ambiguity.sql`
6. `20261228150317_stage_n2_life_pulse_claiming_and_idempotency.sql`
7. `20261228150723_stage_n2_pg_cron_scheduler_and_vault.sql`

To push to a linked Supabase environment:

```bash
npx supabase db push
```

---

## 2. Supabase Vault Seeding (Per Environment)

`lifelog_pulse_worker_secret` is generated automatically inside Vault by migration `stage_n2_pg_cron_scheduler_and_vault` (zero hardcoded secrets in SQL).

Seed the project API URL once per environment in the Supabase SQL Editor:

```sql
SELECT vault.create_secret(
  'https://<your-project-ref>.supabase.co',
  'lifelog_project_url',
  'Hosted LIFELOG Supabase project API base URL'
);
```

*(Already seeded and verified live on `LifeLog` / `nlrwdbcpnhvhkhprbudr`.)*

---

## 3. Deploying Edge Functions

Deploy both Edge Functions (note `--no-verify-jwt` for `lifelog-pulse` because it validates `X-Lifelog-Pulse-Token` against Vault or constant-time `SUPABASE_SERVICE_ROLE_KEY`):

```bash
npx supabase functions deploy account-lifecycle
npx supabase functions deploy lifelog-pulse --no-verify-jwt
```

*(Both functions are already deployed and `ACTIVE` on `nlrwdbcpnhvhkhprbudr`.)*

---

## 4. Web Push VAPID Configuration

Generate a fresh RFC 8292 VAPID keypair per environment (never commit private keys):

```bash
npx web-push generate-vapid-keys --json
```

### Next.js Application (`.env.local` / Vercel Environment Variables)
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY` — Base64URL VAPID public key *(public — safe for browser)*
- `VAPID_PRIVATE_KEY` — Base64URL VAPID private key *(server-only — NEVER prefix with `NEXT_PUBLIC_`)*
- `VAPID_SUBJECT` — e.g., `mailto:notifications@lifelog.app`

### Supabase Edge Function Secrets (Required for Live Push Delivery from `lifelog-pulse`)
Set the same VAPID values in **Supabase Dashboard → Edge Functions → Secrets** (or via CLI):

```bash
npx supabase secrets set \
  VAPID_PUBLIC_KEY="<public-key>" \
  VAPID_PRIVATE_KEY="<private-key>" \
  VAPID_SUBJECT="mailto:notifications@lifelog.app"
```

> **Note:** Until `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` are set in Supabase Edge Function Secrets, `lifelog-pulse` still executes all reminders reliably for in-app notifications, logs, and recurrence, and skips outbound Web Push calls safely without failing reminders.

---

## 5. Verifying Scheduler & Service Worker

1. **Verify `pg_cron` job:**
   ```sql
   SELECT jobid, jobname, schedule, active FROM cron.job WHERE jobname = 'lifelog-pulse-every-minute';
   ```
2. **Verify recent runs:**
   ```sql
   SELECT id, trigger_source, claimed_count, processed_count, deferred_count, failed_count, status, started_at, finished_at
   FROM public.pulse_scheduler_runs
   ORDER BY started_at DESC
   LIMIT 10;
   ```
3. **Verify PWA Service Worker:**
   `GET /sw.js` returns `HTTP 200` with `Content-Type: application/javascript; charset=utf-8` and `Service-Worker-Allowed: /`.
