# LIFELOG — Onboarding N1 Repository & Architecture Audit

**Audit Date:** 2026-12-29  
**Baseline Commit:** `217471f` (`main`)  
**Platforms:** Next.js `16.5.3` Web PWA (`src/`) + Expo SDK `54` Mobile (`mobile/src/`) + Hosted Supabase PostgreSQL `17.12` (`nlrwdbcpnhvhkhprbudr`)

---

## 1. Existing Onboarding & Authentication Inventory

### Web (`src/`)
- **Landing (`src/app/page.tsx`):** Currently displays a Phase 1 development checklist & integration readiness page (lacks Stage 1 Welcome & 3-slide Introduction experience). Authenticated users redirect to `/home`.
- **Auth Routes (`src/app/(auth)/`):** Split-panel monochrome layout (`layout.tsx`), `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify-email`.
  - Gaps vs. 16-screen prototype: `/signup` lacks password visibility toggles (`Eye`/`EyeOff`) and requires `displayName` upfront; `/verify-email` lacks copy-email pill and live *"I've verified my email"* server status refresh button.
- **Verification Callback & Success (`src/app/auth/callback/route.ts`, `src/app/auth/confirmed/page.tsx`):**
  - Callback already exchanges PKCE `code` or verifies `token_hash` OTP and routes un-onboarded users to `/onboarding`.
  - `/auth/confirmed` renders verification confirmation / hash-error fallback, ready to be refined into Screen 07 (*"Email verified! / Your account is now ready to set up."*) while preserving cross-device Expo Go guidance.
- **Onboarding (`src/app/onboarding/page.tsx`, `src/features/auth/components/onboarding-form.tsx`):**
  - Currently a single-page monolithic form collecting display name, timezone, theme, in-app notifications, web push toggle, and quiet hours.
  - Gaps vs. 16-screen prototype: Not stepped (missing Screens 08–16), no optional profile photo upload (`profiles.avatar_storage_path`), no AI contextual reminder preference toggle during setup, no OS/browser Notification Permission step separated from preference flags, no Feature Introduction screens (Your Timeline example, Quick Capture intro), no optional real First Memory capture step, no Completion screen, and no server-persisted mid-onboarding step resumption.
- **Route Protection (`src/lib/supabase/proxy.ts`, `src/lib/security/routes.ts`, `src/features/auth/server.ts`):**
  - `proxy.ts` enforces session checks via `getClaims()`; `requireAuthenticatedContext()` protects `/onboarding`; `requireOnboardedContext()` protects all dashboard pages and prevents un-onboarded access; completed users visiting `/onboarding` redirect to `/home`.

### Mobile (`mobile/src/`)
- **Entry Gate (`mobile/App.tsx`):** When `!state.signedIn || !state.onboardingCompleted`, renders `AuthOnboardingScreen`.
- **Auth & Setup (`mobile/src/screens/AuthOnboardingScreen.tsx`):**
  - Single-card Sign In / Create Account toggle + single-screen Profile Setup card.
  - Gaps vs. 16-screen prototype: Missing Stage 1 Welcome & 3-slide Introduction (Screens 01–04), password visibility toggles (Screen 05), dedicated Verification & Verification Success screens (Screens 06–07), stepped Personal Setup with optional avatar & full IANA/Asia/Manila timezone detection & Appearance preview (Screens 08–10), Reminder Preferences with AI toggle & Quiet Hours times (Screen 11), separate Expo Notification Permission step (Screen 12), Feature Intro & optional real First Memory capture with Text/Photo/Voice (Screens 13–15), Completion screen (Screen 16), and server-synced resumption.

---

## 2. Database Schema & RLS Audit (Live Supabase)

All required storage and database columns **already exist** with strict RLS (`(SELECT auth.uid()) = user_id`):

| Table / Bucket | Existing Reusable Fields | Used By Onboarding Stage |
|---|---|---|
| `public.profiles` | `display_name`, `avatar_storage_path`, `timezone`, `onboarding_completed_at` | Screens 08, 09, 16 |
| `public.user_settings` | `theme`, `in_app_notifications_enabled`, `web_push_enabled`, `ai_enabled`, `quiet_hours_start`, `quiet_hours_end`, `preferences` (`jsonb`) | Screens 10, 11, 12, Resumable State (`preferences.onboarding` & `preferences.notificationPermission`) |
| `public.timeline_entries` + `public.entry_attachments` | Unified entries + private media metadata | Screen 15 (Optional real First Memory) |
| `lifelog-media` (private Storage bucket) | `25 MB` limit, image/audio MIME allowlist, `${userId}/...` folder RLS | Screen 08 (optional avatar) & Screen 15 (optional photo/voice first memory) |
| `public.complete_user_onboarding(...)` RPC | Existing 7-param `SECURITY INVOKER` atomic onboarding RPC | Preserved intact for backwards compatibility + Screen 16 completion |

**Schema Conclusion:** **Zero new database tables or destructive migrations are required.** `user_settings.preferences` (`jsonb`) cleanly persists resumable `OnboardingState` (`status`, `currentStep`, `completedSteps`, `skippedSteps`, `updatedAt`, `completedAt`) and separate OS/browser `notificationPermission` metadata under existing RLS policies.

---

## 3. Design System Reconciliation (Section 3)

- LIFELOG currently uses a strict monochrome design token foundation (`src/styles/tokens.css` & `mobile/src/theme/tokens.ts`: pure white/black inversion contrast, 1px hairline borders, zero drop shadows, zero gradients, zero sparkle icons), including the newly adopted split-panel monochrome Web Auth (`/login`, `/signup`).
- Per Section 3 (*"Do not blindly replace existing brand tokens. Reconcile these suggestions with the current application theme"*):
  - All 16 onboarding screens adopt the exact layout composition, typography hierarchy, minimalist illustrations, progress indicators, and screen flow of the supplied prototype **reconciled cleanly to LIFELOG's monochrome Light & Dark tokens** so onboarding transitions seamlessly into the main dashboard with zero visual clash or theme flash.

---

## 4. Reusable Components & Services Identified

- **Web:** `ThemeToggle`, `Button`, `Input`, `Label`, `Select`, `Switch`, `Alert`, `Badge`, `SocialAuthButtons`, `AuthPrivacyNotice`, `getSupportedTimeZones()`, `isValidTimeZone()`, `validateAttachmentFile()`, `persistCreateEntry()`, `uploadAndRecordAttachment()`, `getBrowserPushStatus()`, `subscribeBrowserWebPush()`, `completeOnboardingAction`, `signUpAction`, `resendVerificationAction`.
- **Mobile:** `GlassBackdrop`, `GlassSurface`, `VoiceNotePlayer`, `useWorkspace()`, `authSignIn`, `authSignUp`, `authVerifyEmailOtp`, `authResendVerification`, `authRequestPasswordReset`, `createEntry`, `ensureNotificationPermission`, `cloudCompleteOnboarding`, `cloudUpdateProfile`, `cloudUpdateSettings`, `expo-image-picker`, `expo-audio`, `expo-notifications`.

---

## 5. Identified Risks & Mitigations

1. **Backwards Compatibility with Existing Tests (`131/131` passing):**
   - `tests/unit/auth-callback.test.ts` checks `/auth/callback` redirect behavior; `tests/integration/rls-profiles.test.ts` invokes `complete_user_onboarding` with 7 params; `tests/e2e/lifelog-e2e.spec.ts` Workflow 1 tests `/signup` + `/onboarding`.
   - **Mitigation:** Preserve exact 7-param `complete_user_onboarding` RPC signature; preserve `/auth/callback` test contract; update Playwright Workflow 1 to cover the complete multi-step onboarding journey (including refresh recovery and skipped steps!).
2. **Redirect Loop Prevention:**
   - Ensure `/` checks `getAuthenticatedAccountContext()` safely (redirecting to `/onboarding` when incomplete and `/home` when complete); `/onboarding` always redirects completed users to `/home`; `/verify-email` checks session safely without looping.
3. **Preference vs. OS Permission Separation (Screen 12):**
   - Toggling `Scheduled Reminders` in Screen 11 writes `user_settings.in_app_notifications_enabled`; tapping `Allow` or `Skip for now` in Screen 12 updates `user_settings.preferences.notificationPermission` (and `web_push_enabled` only if browser push subscription succeeds), never conflating OS permission denial with disabling user reminder preferences.
4. **Zero Fabricated Memories (Screens 13 & 15):**
   - Screen 13's timeline preview is strictly non-persistent UI explicitly badged *"Example preview"*; Screen 15 only persists entries explicitly submitted by the user and supports *"Skip for now"*.

---

## 6. Phased Execution Plan

- **N1 (Complete):** Audit documented above.
- **N2:** Shared onboarding domain types/schemas/state machine (`src/features/onboarding/*` + `mobile/src/onboarding/*`), Stage 1 Welcome & Intro Screens (01–04), Stage 2 Create Account / Verify Email / Verification Success (05–07) on Web & Mobile.
- **N3:** Server-persisted resumable onboarding state (`saveOnboardingStepAction` / `cloudSaveOnboardingState`) + Stage 3 Personal Setup (Screens 08–10 with optional private avatar, IANA auto-detect timezone, live theme preview) + Stage 4 Notifications (Screens 11–12 with separate OS permission tracking) on Web & Mobile.
- **N4:** Stage 5 Feature Introduction (Screens 13–15: clearly-labeled Timeline preview, Quick Capture showcase, real Text/Photo/Voice First Memory capture with skip) + Stage 6 Completion (Screen 16 -> atomic completion -> Dashboard) on Web & Mobile.
- **N5:** Unit tests, live integration tests, updated Playwright E2E covering the full 16-screen journey + refresh resumption + skipped steps, visual Light/Dark/Desktop/Mobile checks, Expo Hermes bundle check, `tsc` + `eslint` + `next build`, and Final Development Report (Sections A–F).
