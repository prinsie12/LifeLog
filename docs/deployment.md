# LIFELOG — Deployment & Environment Guide

## 1. Target Production Stack

- **Web Application:** Vercel (Next.js 16 App Router)
- **Database, Auth, Storage & Realtime:** Hosted Supabase Project (PostgreSQL 17)
- **Durable Background Jobs:** Trigger.dev (Phase 4+)
- **Rate Limiting & Error Monitoring:** Upstash Redis + Sentry (Phase 8)

---

## 2. Environment Variable Matrix

All variables are documented in `.env.example`.

| Variable | Visibility | Phase Required | Purpose |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | Public | Phase 0+ | Canonical site origin for auth callbacks & notification links |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Phase 1+ | Supabase project API URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public | Phase 1+ | Supabase publishable client key (RLS-enforced) |
| `SUPABASE_SECRET_KEY` | **Server-only** | Phase 1 / 4+ | Privileged key strictly for Trigger.dev workers & audited account deletion |
| `TRIGGER_PROJECT_ID` | **Server-only** | Phase 4+ | Trigger.dev project identifier |
| `TRIGGER_SECRET_KEY` | **Server-only** | Phase 4+ | Trigger.dev authentication token |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Public | Phase 4+ | Browser Web Push subscription public key |
| `VAPID_PRIVATE_KEY` | **Server-only** | Phase 4+ | Web Push signing key |
| `VAPID_SUBJECT` | **Server-only** | Phase 4+ | Contact `mailto:` or `https:` URI for Web Push |
| `AI_PROVIDER` | **Server-only** | Phase 6+ (Opt.) | Provider identifier (`openai`, `anthropic`, or `google`) |
| `AI_API_KEY` | **Server-only** | Phase 6+ (Opt.) | Server-side AI API key |
| `AI_MODEL_DEFAULT` | **Server-only** | Phase 6+ (Opt.) | Default model identifier |
| `UPSTASH_REDIS_REST_URL` | **Server-only** | Phase 8 | Distributed rate limiter endpoint |
| `UPSTASH_REDIS_REST_TOKEN` | **Server-only** | Phase 8 | Distributed rate limiter token |
| `SENTRY_DSN` | **Server-only** | Phase 8 | Production error tracking DSN |

---

## 3. User Actions Required Before Phase 1

No external credentials have been invented or assumed during Phase 0. Before starting Phase 1 (Authentication, Profiles, and RLS), complete one of the following setups:

### Option A — Hosted Supabase Project (Recommended for cloud parity)
1. Create a Supabase project in the Supabase Dashboard.
2. In **Project Settings -> API Keys**, copy:
   - Project URL -> `NEXT_PUBLIC_SUPABASE_URL`
   - Publishable Key (`sb_publishable_...`) -> `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - Secret Key (`sb_secret_...`) -> `SUPABASE_SECRET_KEY`
3. Copy `.env.example` to `.env.local` and populate those values.
4. Configure Auth redirect URLs in Supabase Dashboard -> **Authentication -> URL Configuration**:
   - Site URL: `http://localhost:3000`
   - Additional Redirect URLs: `http://localhost:3000/auth/callback`, `http://localhost:3000/reset-password`
5. Link the local CLI using a **scoped Personal Access Token** (`SUPABASE_ACCESS_TOKEN`) and push the Phase 1 migration:
   ```bash
   npx supabase link --project-ref <your-project-ref>
   npm run db:push
   npm run db:advisors
   ```
6. Run the automated two-account cross-account RLS isolation suite against your Supabase dev project:
   ```bash
   npm run test:integration
   ```

### Option B — Local Supabase via Docker
1. Ensure Docker Desktop is running locally.
2. Run `npx supabase start` in the repository root.
3. Copy the local API URL, Publishable Key, and Secret Key into `.env.local`.

---

## 4. Local Development & Verification Commands

```bash
# Install dependencies (locked via package-lock.json)
npm install

# Run development server
npm run dev

# Static verification gates
npm run typecheck
npm run lint
npm test
npm run build
```

---

## 5. Production Deployment Checklist (Phase 8 Gate)

- [ ] Separate Supabase projects (or branches) for Staging and Production.
- [ ] All SQL migrations applied via CI/CD (`supabase db push`) with zero `supabase db advisors` critical findings.
- [ ] Email verification and custom SMTP configured in Supabase Auth.
- [ ] Trigger.dev production workers deployed and recovery sweeper verified.
- [ ] Vercel environment variables configured per environment (`Preview` vs `Production`).
- [ ] Cross-account security test suite passing against staging.
- [ ] Health endpoint (`/api/health`) monitored and Sentry alerts configured.
