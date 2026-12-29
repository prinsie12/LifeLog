# LIFELOG — Web vs. Mobile Cross-Platform Parity Matrix

**Audit Date:** 2026-12-29  
**Web Client:** Next.js `16.5.3` + React `19.3.1` (`src/`)  
**Mobile Client:** Expo SDK `54` + React Native (`mobile/src/`)  
**Shared Backend:** Hosted Supabase `LifeLog` (`nlrwdbcpnhvhkhprbudr`, PostgreSQL `17.12`, `pgvector 0.8.2`, Supabase Storage, Supabase Realtime)

---

## Parity Status Legend
- **FULL PARITY:** Equivalent business rules, database contracts, and user workflows implemented and verified on both Web and Mobile.
- **PLATFORM-SPECIFIC PARITY:** Same domain contract adapted idiomatically to platform capabilities (e.g., Web Push Service Worker vs. Expo Local Device Notifications; Web file download vs. Mobile native Share Sheet).
- **WEB ONLY:** Feature exists on Web only (with explicit technical rationale).
- **BLOCKED (EXTERNAL/HARDWARE):** Implemented in code, but live external provider/device verification requires hardware or external credentials.

---

## Feature-by-Feature Parity Matrix

| Module | Feature | Web (`src/`) | Mobile (`mobile/src/`) | Parity Status | Stage QA Remediation Notes |
|---|---|---|---|---|---|
| **Auth** | Sign Up & Email Verification | `/signup`, `/auth/callback`, `/auth/confirmed` | `AuthOnboardingScreen.tsx` (Signup + 6-digit OTP + deep link + resend) | **FULL PARITY** | Both enforce email verification and trigger profile/settings provisioning |
| **Auth** | Sign In, Logout & Session Persistence | `/login`, `@supabase/ssr` cookies, `proxy.ts` | `AuthOnboardingScreen.tsx`, AsyncStorage JWT session | **FULL PARITY** | Protected routes enforced server-side on Web and session-gated on Mobile |
| **Auth** | Password Recovery ("Forgot password") | `/forgot-password`, `/reset-password` | `AuthOnboardingScreen.tsx` (`authRequestPasswordReset`) | **FULL PARITY** | **Fixed in BUG-006:** Added Mobile forgot-password recovery request flow |
| **Auth** | In-App Password Change | `settings-panel.tsx` (`resetPasswordAction`) | `SettingsScreen.tsx` (`authUpdatePassword`) | **FULL PARITY** | **Fixed in BUG-006:** Added Mobile password update form with >=10 char + letter + number validation |
| **Onboarding** | Profile, Timezone, Theme & Notification Setup | `/onboarding`, `complete_user_onboarding` RPC | `AuthOnboardingScreen.tsx` -> `cloudCompleteOnboarding` | **FULL PARITY** | Atomic `SECURITY INVOKER` RPC prevents partial onboarding states |
| **Account** | Personal Data JSON Export | `GET /api/account/export` -> JSON file download | `SettingsScreen.tsx` -> `account-lifecycle` Edge Function + Share Sheet | **PLATFORM-SPECIFIC PARITY** | Both export all 18 user-owned tables scoped strictly to `auth.uid()` |
| **Account** | Permanent Account Deletion (`DELETE` gate) | `POST /api/account/delete` -> `/login?deleted=1` banner | `SettingsScreen.tsx` -> `account-lifecycle` Edge Function + sign-out | **FULL PARITY** | Both erase Storage objects, revoke sessions, and cascade-delete `auth.users` |
| **Home** | Personalized Greeting, Date & Configured Timezone | `home-overview.tsx` (`getGreetingForTimeZone`, `formatDisplayDateInTimeZone`) | `HomeScreen.tsx` (`getGreeting`, `formatFullDate` with `state.profile.timezone`) | **FULL PARITY** | **Fixed in BUG-002 & BUG-008:** Web now reflects live Realtime profile/settings; Mobile uses `profile.timezone` |
| **Home** | Today's Timeline, Completion Summary, Unfinished Past, Recent Memories | `home-overview.tsx` | `HomeScreen.tsx` | **FULL PARITY** | Zero fabricated stats; unfinished past activities preserve original dates |
| **Home** | On This Day Resurfacing + Hide & Unhide Toggle | `home-overview.tsx` (`hideEntryFromOnThisDay`, `unhideEntryFromOnThisDay`) | `HomeScreen.tsx` (`hideFromOnThisDay`, `unhideFromOnThisDay`) | **FULL PARITY** | **Fixed in BUG-008 & BUG-010:** Both use configured IANA timezone calendar dates and support unhiding hidden memories |
| **Timeline** | Unified Past/Present/Future Stream & Day/Week/Month/Year Views | `living-timeline-view.tsx` | `TimelineScreen.tsx` | **FULL PARITY** | **Fixed in BUG-008:** Mobile timeline grouping now passes `state.profile.timezone` |
| **Timeline** | Full-Text Search & Tag Matching | `searchSupabaseTimelineEntries` -> `search_timeline_entries` RPC | `searchMobileTimelineEntries` -> `search_timeline_entries` RPC | **FULL PARITY** | Identical Postgres GIN FTS RPC with strict `auth.uid()` RLS |
| **Timeline** | Explicit Reschedule, Archive, Restore, Delete | `entry-detail-drawer.tsx`, `reschedule-dialog.tsx` | `EntryDetailModal.tsx`, `RescheduleModal.tsx` | **FULL PARITY** | Non-destructive explicit rescheduling preserved on both platforms |
| **Calendar** | Monthly Calendar Grid & Day Drill-Down | `calendar-view.tsx` | `CalendarScreen.tsx` | **FULL PARITY** | **Fixed in BUG-008:** Mobile calendar cells & agenda use `state.profile.timezone` |
| **Capture** | Quick Capture (Text, Tags, Collections, Linked Reminder) | `quick-capture-modal.tsx` (`createEntryAsync` with saving state) | `QuickCaptureModal.tsx` | **FULL PARITY** | **Fixed in BUG-005:** Web modal awaits upload/save and preserves input on error |
| **Capture** | Save Draft & Publish Draft | `quick-capture-modal.tsx`, `entry-detail-drawer.tsx` (`publishDraftEntry`) | `QuickCaptureModal.tsx`, `EntryDetailModal.tsx` (`publishDraftEntry`) | **FULL PARITY** | **Fixed in BUG-005:** Draft entries can now be published (`is_draft = false`) on both platforms |
| **Capture** | Photo Upload & Per-Attachment Deletion | `quick-capture-modal.tsx`, `entry-detail-drawer.tsx` (`removeAttachmentFromEntry`) | `QuickCaptureModal.tsx` (`expo-image-picker`), `EntryDetailModal.tsx` (`removeAttachmentFromEntry`) | **FULL PARITY** | **Fixed in BUG-005:** Removing an attachment deletes both the private `lifelog-media` Storage object and the DB row |
| **Capture** | Voice Recording & Original Audio Playback | `MediaRecorder` + `<audio>` | `expo-audio` + `VoiceNotePlayer.tsx` | **PLATFORM-SPECIFIC PARITY** | Original audio files persisted privately in `lifelog-media`; hardware mic requires physical device |
| **Capture** | Zero-Style One-Line Intelligent Capture Bar | `one-line-capture-bar.tsx` -> `/api/ai/capture-parse` | `OneLineCaptureBar.tsx` -> shared `/api/ai/capture-parse` | **FULL PARITY** | Deterministic parser runs immediately; AI parser optional with safe text fallback |
| **LIFE PULSE** | Reminder Create, Complete, Snooze, Dismiss, Delete | `life-pulse-view.tsx` | `PulseScreen.tsx` | **FULL PARITY** | Shared recurrence engine and Postgres persistence |
| **LIFE PULSE** | Reminder Edit & Reschedule | `life-pulse-view.tsx` (`updateReminder`) | `PulseScreen.tsx` (`updateReminder` + local alert reschedule) | **FULL PARITY** | **Fixed in BUG-003:** Both platforms now support inline editing & rescheduling of existing reminders |
| **LIFE PULSE** | Quiet Hours & Cloud Durable Execution (`pg_cron` + `lifelog-pulse`) | Server-side `lifelog-pulse` worker + `public/sw.js` Web Push | Server-side `lifelog-pulse` worker + Expo local alert reconciliation | **PLATFORM-SPECIFIC PARITY** | Database is authoritative; Web Push requires Edge Function `VAPID_*` secrets to be set for live browser push |
| **Vault** | Gallery & List Views, Photo/Voice/Written/Date/Collection/Tag Filters | `memory-vault-view.tsx` | `VaultScreen.tsx` | **FULL PARITY** | **Fixed in BUG-008 & BUG-010:** Mobile Vault uses `profile.timezone`; Web refreshes signed URLs after 45m |
| **Reflection** | Guided Daily Reflection & Same-Day Edit/Upsert | `daily-reflection-modal.tsx` -> `save_daily_reflection` RPC | `DailyReflectionModal.tsx` -> `save_daily_reflection` RPC | **FULL PARITY** | **Fixed in BUG-001:** Both hydrate `daily_reflections`, pre-fill same-day answers, and upsert atomically with zero duplicates |
| **Goals** | Goals CRUD & Progress Slider (0–100%) | `life-insights-view.tsx` | `InsightsScreen.tsx` | **FULL PARITY** | Shared `public.goals` schema and Realtime sync |
| **Milestones** | Relational Goal Milestones (`public.milestones`) CRUD | `life-insights-view.tsx` (`create/update/toggle/deleteMilestone`) | `InsightsScreen.tsx` (`create/update/toggle/deleteMilestone`) | **FULL PARITY** | **Fixed in BUG-004:** Full relational `public.milestones` (`planned`/`achieved`/`archived`) CRUD synced via Realtime on both platforms |
| **Insights** | Deterministic Analytics (7d / 30d / All) | `src/features/insights/analytics.ts` | `mobile/src/lib/analytics.ts` | **FULL PARITY** | Unit-verified exact numerical parity across `America/New_York` and `Asia/Manila` |
| **AI Layer** | 6 Grounded AI Services & Approval-Gated Allowlist Executor | `ai-intelligence-panel.tsx`, `entry-detail-drawer.tsx`, `/api/ai/*` | `MobileAiIntelligencePanel.tsx`, `EntryDetailModal.tsx`, `mobile/src/lib/ai-client.ts` | **FULL PARITY** | **Fixed in BUG-007:** Both delegate Supabase-mode suggestion approvals to atomic `/api/ai/suggestions/[id]/decision`; live LLM calls `BLOCKED` until `AI_PROVIDER`/`AI_API_KEY` are configured |
| **Realtime** | Live Cross-Device Synchronization (`15` tables) | `subscribeSupabaseWorkspaceRealtime` | `subscribeMobileWorkspaceRealtime` | **FULL PARITY** | **Fixed in BUG-002 & Migration `20261229031141`:** Both sync `profiles`, `user_settings`, `milestones`, `daily_reflections`, and core tables live |
| **Theme** | Strict Monochrome Light / Dark / System | `next-themes` + `ThemeSync` + CSS custom properties | `WorkspaceContext.tsx` + `mobile/src/theme/tokens.ts` | **FULL PARITY** | Strict monochrome identity preserved; zero flash on reload |
