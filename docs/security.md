# LIFELOG — Security Architecture

LIFELOG stores deeply personal chronological memories, reflections, photographs, and voice recordings. Privacy and isolation are foundational invariants from Phase 0 onward.

---

## 1. Authentication & Session Lifecycle

- **Provider:** Supabase Auth with email verification (`enable_confirmations = true`), password recovery, and refresh token rotation (`enable_refresh_token_rotation = true`). Anonymous sign-ins are disabled.
- **API Keys:** Uses Supabase's modern **Publishable Key** (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) for browser/SSR user-scoped requests and **Secret Key** (`SUPABASE_SECRET_KEY`, server-only) strictly for background jobs and audited administrative workflows. Legacy `anon`/`service_role` keys are avoided.
- **Next.js 16 Proxy (`src/proxy.ts` + `src/lib/supabase/proxy.ts`):**
  - Refreshes expiring tokens on matched requests using `supabase.auth.getClaims()`.
  - Applies all cookie mutations AND cache-control headers (`Cache-Control`, `Expires`, `Pragma`) provided by `@supabase/ssr`'s `setAll(cookiesToSet, headers)` to prevent CDN session caching/leakage.
  - Fails closed on all protected page routes (`/home`, `/timeline`, `/pulse`, `/vault`, `/calendar`, `/insights`, `/settings`) and all protected `/api/*` endpoints.
- **Server Authorization:**
  - Never trust `supabase.auth.getSession()` on the server for authorization decisions.
  - Use `supabase.auth.getClaims()` for fast JWT-verified route/data gating and `supabase.auth.getUser()` for high-sensitivity mutations (password change, data export, account deletion).
  - Never accept or trust `user_id` from browser payloads; always derive `user_id` from the verified server session.
  - Never use user-editable `user_metadata` for authorization decisions.

---

## 2. Database & Row Level Security (RLS)

Every table in the `public` schema MUST:

1. Enable RLS (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`).
2. Define explicit per-command policies (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) scoped with `TO authenticated` (never deprecated `auth.role()`).
3. Wrap `auth.uid()` in a scalar subquery: `(SELECT auth.uid()) = user_id`.
4. Include **both** `USING` and `WITH CHECK` clauses on `UPDATE` policies so rows cannot be reassigned to another `user_id`.
5. Avoid `SECURITY DEFINER` in `public`; default to `SECURITY INVOKER`. Any privileged helper required for atomic background job claiming lives in a non-exposed `private` schema with `REVOKE EXECUTE ... FROM PUBLIC, anon, authenticated`.
6. Use `WITH (security_invoker = true)` on any Postgres view.

---

## 3. Private Storage & Media Security (Deployed)

- Personal images and audio recordings are stored in a **private** Supabase Storage bucket (`lifelog-media`, `public = false`, 25 MB limit, 12 allowed image/audio MIME types).
- Permanent public URLs are strictly prohibited.
- All uploads validate:
  - Authenticated ownership (`{user_id}/{entry_id}/{attachment_id}-{fileName}`).
  - Permitted MIME allowlist (`image/jpeg`, `image/png`, `image/webp`, `image/heic`, `image/heif`, `audio/webm`, `audio/mp4`, `audio/m4a`, `audio/x-m4a`, `audio/mpeg`, `audio/ogg`, `audio/wav`).
  - Strict file-size limits and bucket-level MIME validation.
- Media reads issue **short-lived expiring signed URLs** (`createSignedUrl(path, 3600)`) after authenticated ownership verification.
- Storage RLS grants `SELECT`, `INSERT`, `UPDATE`, and `DELETE` scoped strictly to `bucket_id = 'lifelog-media' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text`.

---

## 4. Application & HTTP Security

- **Compile-time Secret Boundary:** Server-only modules (`src/lib/env.server.ts`, `src/lib/supabase/server.ts`, `src/lib/supabase/admin.ts`, `src/services/ai/provider.ts`) import `'server-only'` so accidental client imports fail at build time.
- **Security Headers (`next.config.ts`):** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (same-origin microphone only for voice capture), and HSTS in production.
- **Open-Redirect Protection:** Post-login `next` query parameters are sanitized in `src/lib/security/routes.ts` to allow only relative same-origin paths.
- **Input Validation:** Every Route Handler and Server Action validates inputs with strict Zod schemas before touching the database.
- **Rate Limiting:** Distributed rate limiting (Upstash Redis or equivalent) enforced on authentication, upload signing, AI generation, and mutation endpoints before production release (Phase 8).
- **Safe Error Handling:** Server errors log structured diagnostic codes internally without exposing stack traces, SQL errors, or personal memory contents to clients or third-party log aggregators.

---

## 5. AI Privacy & Safety Boundaries (Phase 6)

- AI credentials exist exclusively on the server (`AI_API_KEY` without `NEXT_PUBLIC_` prefix).
- AI services receive only the **minimum relevant entries** required for the requested operation.
- All structured outputs are validated against strict Zod schemas.
- AI can **never** fabricate memories, mutate/delete user records, access cross-account records, or create reminders without explicit user approval (`reminders.source = 'ai_approved'`).
- Users have an explicit toggle to disable all AI features (`user_settings.ai_enabled`) and a separate opt-in toggle for audio transcription (`user_settings.audio_transcription_consent`).

---

## 6. Verification & Compliance Requirements

- **Cross-Account Isolation Suite (Verified Live):** Automated integration tests ([rls-profiles.test.ts](file:///c:/LifeLogApp/tests/integration/rls-profiles.test.ts) and [rls-core-and-storage.test.ts](file:///c:/LifeLogApp/tests/integration/rls-core-and-storage.test.ts)) with two independent test accounts verifying Account B cannot read, update, spoof, delete, search via FTS RPC, or sign/access private `lifelog-media` storage objects belonging to Account A across all 14 tables.
- **Account Deletion & Data Export (Deployed & Verified Live):**
  - Web Route Handlers (`GET /api/account/export`, `POST /api/account/delete`) and Supabase Edge Function (`account-lifecycle`) for Mobile clients, verified by [account-lifecycle.test.ts](file:///c:/LifeLogApp/tests/integration/account-lifecycle.test.ts).
  - Full user data export across all 14 user-owned tables strictly via the caller's RLS session.
  - Permanent account deletion requires explicit `DELETE` confirmation, deletes all private `lifelog-media` storage objects, revokes active sessions globally first, cascades all 14 database tables, and removes the `auth.users` identity via the server-only admin client.
- **Privacy Disclosure:** Clear privacy policy and AI data-processing disclosure surfaced prior to production launch (Stage N4).
