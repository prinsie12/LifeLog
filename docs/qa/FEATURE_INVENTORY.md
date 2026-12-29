# LIFELOG — Complete Application Feature Inventory (Phase 0 Discovery)

**Audit Date:** 2026-12-28  
**Project Root:** `c:\LifeLogApp`  
**Git Baseline Checkpoint:** `5db451e` (`main`)  
**Live Backend:** Hosted Supabase `LifeLog` (`nlrwdbcpnhvhkhprbudr`, `eu-west-1`, PostgreSQL `17.12`, `pgvector 0.8.2`)

---

## 1. Repository & Infrastructure Inventory

| Layer | Discovered Artifacts | Count |
|---|---|---|
| Web App (`src/`) | Pages, API routes, components, feature modules, services, libs, types | **111 files** |
| Mobile App (`mobile/src/`) | Screens, components, context, cloud/AI/date/notification libs, theme | **31 files** |
| Supabase (`supabase/`) | 8 versioned SQL migrations, 2 Edge Functions (`account-lifecycle` v2, `lifelog-pulse` v1), `config.toml` | **15 files** |
| Public PWA (`public/`) | `manifest.webmanifest`, `sw.js` (Web Push Service Worker), SVG icons | **4 files** |
| Existing Tests (`tests/`) | 16 unit files, 6 live integration files, 1 live reliability file, `setup.ts` (**0 E2E files**) | **24 files** |
| Live PostgreSQL Tables (`public`) | All 19 tables have RLS enabled (`18` user-scoped tables + `1` internal `pulse_scheduler_runs` table) | **19 tables** |
| Live PostgreSQL Functions (`public`) | 7 `SECURITY INVOKER` + 6 LIFELOG `SECURITY DEFINER` (all `search_path=""`) + 1 Supabase `rls_auto_enable` | **14 functions** |
| Live Realtime Publication (`supabase_realtime`) | `ai_suggestions`, `entry_attachments`, `entry_tag_assignments`, `goals`, `milestones`, `notifications`, `profiles`, `reminder_logs`, `reminders`, `timeline_entries`, `user_settings` (missing: `daily_reflections`, `entry_tags`, `ai_related_dismissals`) | **11 tables** |
| Live Storage Buckets | `lifelog-media` (`public: false`, `25 MB` limit, explicit image & audio MIME allowlist) | **1 bucket** |

### Live Database Tables Discovered (19 Total — Exceeds Original 14 After Stage N2 & N3)

| # | Table | RLS | Policies | Indexes | Triggers | Realtime | Notes |
|---|---|---|---|---|---|---|---|
| 1 | `profiles` | Yes | 4 | 2 | 1 | Yes | `user_id` unique, timezone, `onboarding_completed_at` |
| 2 | `user_settings` | Yes | 4 | 2 | 1 | Yes | theme, quiet hours, `ai_enabled`, `audio_transcription_consent`, push/in-app flags |
| 3 | `timeline_entries` | Yes | 4 | 5 | 1 | Yes | `search_vector` GIN FTS, `deleted_at`, `archived_at`, `is_draft`, `hidden_from_on_this_day` |
| 4 | `entry_attachments` | Yes | 4 | 3 | 1 | Yes | Private `lifelog-media` `storage_path`, MIME, byte size, duration |
| 5 | `entry_tags` | Yes | 4 | 2 | 1 | **No** | Unique `(user_id, normalized_name)` |
| 6 | `entry_tag_assignments` | Yes | 4 | 5 | 0 | Yes | Unique `(entry_id, tag_id)` |
| 7 | `reminders` | Yes | 4 | 5 | 2 | Yes | Stage N2 claiming/lease/retry/deferral columns + reset trigger |
| 8 | `reminder_logs` | Yes | 4 | 5 | 0 | Yes | Separate delivery status & `delivery_outcome` + occurrence idempotency |
| 9 | `notifications` | Yes | 4 | 6 | 0 | Yes | Unique `(user_id, occurrence_key)` for idempotent notification creation |
| 10 | `notification_subscriptions` | Yes | 4 | 4 | 1 | **No** | Web Push subscriptions (`endpoint`, `keys`, `is_active`, `revoked_at`, `failure_count`) |
| 11 | `daily_reflections` | Yes | 4 | 4 | 1 | **No** | Unique `(user_id, reflection_date)`, `responses jsonb`, `mood_score`, `entry_id` FK |
| 12 | `goals` | Yes | 4 | 3 | 1 | Yes | `progress_percent` (0–100), `status`, `target_date`, `entry_id` FK |
| 13 | `milestones` | Yes | 4 | 4 | 1 | Yes | **AUDIT FINDING:** Disconnected from Web & Mobile UI (only used by AI/export) |
| 14 | `ai_suggestions` | Yes | 4 | 3 | 1 | Yes | Stage N3 allowlisted `action_type`, `execution_status`, `proposed_payload`, `expires_at` |
| 15 | `pulse_scheduler_runs` | Yes | 0 | 2 | 0 | No | Internal Stage N2 worker run audit log (zero client access by design) |
| 16 | `ai_embeddings` | Yes | 4 | 5 | 1 | No | Stage N3 `extensions.vector(1536)` + HNSW cosine index + SHA-256 `content_hash` |
| 17 | `ai_usage_logs` | Yes | 2 | 3 | 0 | No | Stage N3 metadata-only token & quota audit log |
| 18 | `ai_summary_cache` | Yes | 4 | 2 | 1 | No | Stage N3 per-user `source_fingerprint`-keyed weekly/monthly cache |
| 19 | `ai_related_dismissals` | Yes | 3 | 4 | 0 | **No** | Stage N3 persistent dismissed related-memory pairs |

---

## 2. Complete Feature Inventory

Status legend (Phase 0 discovery — prior to Stage B/C functional execution):
- `IMPLEMENTED — PENDING AUDIT` (exists in code; requires end-to-end execution verification)
- `PARTIAL / DEFECT SUSPECTED` (concrete gap or defect already observed during Phase 0 code inspection)
- `BLOCKED (EXTERNAL)` (requires external credentials, Dashboard config, or device hardware)

### Module 1 — Authentication, Onboarding & Account Management

| ID | Feature | Web Implementation | Mobile Implementation | Backend / DB | Dependencies | Phase 0 Status |
|---|---|---|---|---|---|---|
| F-AUTH-01 | Sign Up & Email Verification | `src/app/(auth)/signup/page.tsx`, `src/features/auth/components/signup-form.tsx`, `verify-email-panel.tsx`, `src/app/auth/callback/route.ts`, `src/app/auth/confirmed/page.tsx` | `mobile/src/screens/AuthOnboardingScreen.tsx` (Signup + 6-digit OTP + Resend + deep link) | Supabase Auth, `profiles`, `user_settings` (trigger) | Dashboard Auth Redirect URLs | `IMPLEMENTED — PENDING AUDIT` |
| F-AUTH-02 | Login, Logout & Protected Routes | `src/app/(auth)/login/page.tsx`, `login-form.tsx`, `src/lib/supabase/proxy.ts`, `src/features/auth/server.ts`, `src/features/auth/actions.ts` | `AuthOnboardingScreen.tsx`, `WorkspaceContext.tsx` | Supabase Auth session cookies / AsyncStorage JWT | `NEXT_PUBLIC_SUPABASE_*` | `IMPLEMENTED — PENDING AUDIT` |
| F-AUTH-03 | Password Recovery & Password Update | `forgot-password/page.tsx`, `reset-password/page.tsx`, `settings-panel.tsx` | **MISSING on Mobile** (`AuthOnboardingScreen.tsx` & `SettingsScreen.tsx` lack password reset/change) | Supabase Auth `resetPasswordForEmail` / `updateUser` | Supabase SMTP email delivery | `PARTIAL / DEFECT SUSPECTED` |
| F-AUTH-04 | First-Time Onboarding | `src/app/onboarding/page.tsx`, `onboarding-form.tsx`, `completeOnboardingAction` | `AuthOnboardingScreen.tsx` (`showOnboarding`), `cloudCompleteOnboarding` | `public.complete_user_onboarding` RPC, `profiles`, `user_settings` | Auth session | `IMPLEMENTED — PENDING AUDIT` |
| F-AUTH-05 | Personal Data Export | `POST /api/account/export`, `src/services/account/account-lifecycle.ts`, `settings-panel.tsx` | `SettingsScreen.tsx` (`expo-file-system` + `expo-sharing`) -> `account-lifecycle` Edge Function | All 18 user-owned tables via RLS | `account-lifecycle` Edge Function v2 | `IMPLEMENTED — PENDING AUDIT` |
| F-AUTH-06 | Permanent Account Deletion | `POST /api/account/delete`, `account-lifecycle.ts`, `settings-panel.tsx`, `/login?deleted=1` | `SettingsScreen.tsx` -> `account-lifecycle` Edge Function | Storage delete + global `signOut` + `admin.deleteUser` CASCADE | `SUPABASE_SECRET_KEY` / Edge Function | `IMPLEMENTED — PENDING AUDIT` |

### Module 2 — Home / Daily Overview (11 Required Elements)

| ID | Feature | Web Implementation | Mobile Implementation | Backend / DB | Dependencies | Phase 0 Status |
|---|---|---|---|---|---|---|
| F-HOME-01 | Personalized Greeting + Date/Day + Timezone | `src/features/dashboard/components/home-overview.tsx` | `mobile/src/screens/HomeScreen.tsx` | `profiles` | `initialProfile` / **stale SSR override bug on Web** | `PARTIAL / DEFECT SUSPECTED` |
| F-HOME-02 | Today's Timeline & Completion Summary | `home-overview.tsx` | `HomeScreen.tsx` | `timeline_entries` | Timezone date grouping (**Mobile uses device TZ**) | `PARTIAL / DEFECT SUSPECTED` |
| F-HOME-03 | Upcoming Reminders & Unfinished Past Activities | `home-overview.tsx`, `reschedule-dialog.tsx` | `HomeScreen.tsx`, `RescheduleModal.tsx` | `reminders`, `timeline_entries` | Explicit reschedule (no silent move) | `IMPLEMENTED — PENDING AUDIT` |
| F-HOME-04 | Recent Memories & On This Day Section | `home-overview.tsx`, `getOnThisDayEntries` | `HomeScreen.tsx`, `getOnThisDayItems` | `timeline_entries` (`hidden_from_on_this_day`) | Calendar month/day match | `IMPLEMENTED — PENDING AUDIT` |
| F-HOME-05 | Daily Reflection Shortcut, Quick Capture, One-Line Capture & Notification Center | `home-overview.tsx`, `one-line-capture-bar.tsx`, `app-shell.tsx`, `notification-center.tsx` | `HomeScreen.tsx`, `OneLineCaptureBar.tsx`, `App.tsx` | `timeline_entries`, `reminders`, `notifications` | Realtime sync | `IMPLEMENTED — PENDING AUDIT` |

### Module 3 — Unified Living Timeline & Calendar

| ID | Feature | Web Implementation | Mobile Implementation | Backend / DB | Dependencies | Phase 0 Status |
|---|---|---|---|---|---|---|
| F-TIME-01 | Entry CRUD, Detail View, Archive/Restore, Explicit Reschedule | `living-timeline-view.tsx`, `timeline-entry-card.tsx`, `entry-detail-drawer.tsx`, `reschedule-dialog.tsx` | `TimelineScreen.tsx`, `TimelineCard.tsx`, `EntryDetailModal.tsx`, `RescheduleModal.tsx` | `timeline_entries`, `entry_tags`, `entry_tag_assignments`, `entry_attachments` | **Cannot publish (`isDraft -> false`) in Web Detail Drawer; cannot remove individual attachments** | `PARTIAL / DEFECT SUSPECTED` |
| F-TIME-02 | Chronological Past/Present/Future & Stream/Day/Week/Month/Year Views | `living-timeline-view.tsx`, `src/lib/dates/timeline-dates.ts` | `TimelineScreen.tsx`, `mobile/src/lib/dates.ts` | `timeline_entries` | Timezone conversion (**Mobile `dates.ts` ignores `profile.timezone`**) | `PARTIAL / DEFECT SUSPECTED` |
| F-TIME-03 | Full-Text & Tag Search | `living-timeline-view.tsx` -> `search_timeline_entries` RPC | `TimelineScreen.tsx` -> `search_timeline_entries` RPC | `public.search_timeline_entries` (`GIN search_vector` + tags) | RLS `SECURITY INVOKER` | `IMPLEMENTED — PENDING AUDIT` |
| F-CAL-01 | Monthly Calendar View & Day Drill-Down | `src/features/calendar/components/calendar-view.tsx` | `mobile/src/screens/CalendarScreen.tsx` | `timeline_entries` | Synced with Living Timeline | `IMPLEMENTED — PENDING AUDIT` |

### Module 4 — Quick Capture (Text, Photo, Voice, Drafts, One-Line)

| ID | Feature | Web Implementation | Mobile Implementation | Backend / DB | Dependencies | Phase 0 Status |
|---|---|---|---|---|---|---|
| F-CAP-01 | Text Capture & Save as Draft | `quick-capture-modal.tsx`, `one-line-capture-bar.tsx` | `QuickCaptureModal.tsx`, `OneLineCaptureBar.tsx` | `timeline_entries`, `entry_tags`, `entry_tag_assignments` | **Draft publish gap on Web/Mobile detail editor** | `PARTIAL / DEFECT SUSPECTED` |
| F-CAP-02 | Photo Capture & Upload | `quick-capture-modal.tsx`, `entry-detail-drawer.tsx`, `uploadAndRecordAttachment` | `QuickCaptureModal.tsx` (`expo-image-picker`), `uploadLocalMediaAttachment` | `lifelog-media` bucket, `entry_attachments` | **Web closes modal before upload finishes (no visible upload progress/blocking error)** | `PARTIAL / DEFECT SUSPECTED` |
| F-CAP-03 | Voice Recording & Audio Persistence | `quick-capture-modal.tsx` (`MediaRecorder`), `entry-detail-drawer.tsx` (`<audio>`) | `QuickCaptureModal.tsx` (`expo-audio`), `VoiceNotePlayer.tsx` | `lifelog-media` bucket, `entry_attachments` | Hardware mic permissions (`BLOCKED` in headless env) | `PARTIAL / DEFECT SUSPECTED` |

### Module 5 — LIFE PULSE Reminders & Notifications

| ID | Feature | Web Implementation | Mobile Implementation | Backend / DB | Dependencies | Phase 0 Status |
|---|---|---|---|---|---|---|
| F-PULSE-01 | Reminder Create, Complete, Snooze, Dismiss, Delete | `life-pulse-view.tsx`, `workspace-provider.tsx` | `PulseScreen.tsx`, `WorkspaceContext.tsx`, `notifications.ts` | `reminders`, `reminder_logs`, `notifications` | Recurrence engine (`engine.ts`) | `IMPLEMENTED — PENDING AUDIT` |
| F-PULSE-02 | **Reminder Edit & Reschedule UI** | **MISSING edit & reschedule UI in `life-pulse-view.tsx`** (only `rescheduleReminder` exists unwired in provider; no `updateReminder`) | **MISSING edit & reschedule UI in `PulseScreen.tsx`** | `reminders` (`reset_reminder_processing_on_user_change` trigger) | Must reset claim/attempt state on reschedule | `PARTIAL / DEFECT SUSPECTED` |
| F-PULSE-03 | Quiet Hours & Timezone Deferral | `settings-panel.tsx`, `src/lib/pulse/engine.ts` | `SettingsScreen.tsx`, `mobile/src/lib/dates.ts` | `user_settings`, `reminders`, `defer_claimed_reminder` RPC | Cloud worker + Mobile local scheduling | `IMPLEMENTED — PENDING AUDIT` |
| F-PULSE-04 | Durable Cloud Execution (`pg_cron` + `lifelog-pulse` Worker) | `supabase/functions/lifelog-pulse/*`, migrations `150317` & `150723` | Reconciles stale local alerts via Realtime | `claim_due_reminders`, `complete/defer/fail_claimed_reminder`, `pulse_scheduler_runs`, Vault token | Live `pg_cron` (`lifelog-pulse-every-minute`) | `IMPLEMENTED — PENDING AUDIT` |
| F-PULSE-05 | Browser Web Push (`sw.js` + Subscriptions API) | `public/sw.js`, `/api/notifications/subscriptions`, `web-push-client.ts`, `settings-panel.tsx` | N/A (Expo local alerts on Mobile) | `notification_subscriptions`, `record_push_delivery_result` RPC | Edge Function `VAPID_*` secrets pending `supabase secrets set` | `PARTIAL / DEFECT SUSPECTED` |
| F-PULSE-06 | Notification Center (Read/Unread, Dismiss, Deep-Link) | `notification-center.tsx`, `app-shell.tsx` | `PulseScreen.tsx` / `HomeScreen.tsx` | `notifications` | Realtime sync | `IMPLEMENTED — PENDING AUDIT` |

### Module 6 — Memory Vault & On This Day

| ID | Feature | Web Implementation | Mobile Implementation | Backend / DB | Dependencies | Phase 0 Status |
|---|---|---|---|---|---|---|
| F-VAULT-01 | Gallery/List View, Media/Date/Collection/Tag Filters, Signed URLs | `memory-vault-view.tsx`, `workspace-sync.ts` | `VaultScreen.tsx`, `cloud-sync.ts` | `timeline_entries`, `entry_attachments`, `lifelog-media` | Private signed URLs (`3600s`); **no refresh if tab stays open > 1 hour** | `PARTIAL / DEFECT SUSPECTED` |
| F-VAULT-02 | Entry Deletion Media Cleanup | `persistDeleteEntry` in `workspace-sync.ts` | `cloudDeleteEntry` in `cloud-sync.ts` | `lifelog-media`, `entry_attachments` | Removes storage paths before row delete (must verify error handling!) | `IMPLEMENTED — PENDING AUDIT` |
| F-OTD-01 | On This Day Historical Resurfacing & Hide Toggle | `home-overview.tsx`, `getOnThisDayEntries`, `hideEntryFromOnThisDay` | `HomeScreen.tsx`, `getOnThisDayItems`, `hideFromOnThisDay` | `timeline_entries.hidden_from_on_this_day` | **Must verify timezone calendar-date matching & unhide/restore visibility** | `PARTIAL / DEFECT SUSPECTED` |

### Module 7 — Daily Reflection

| ID | Feature | Web Implementation | Mobile Implementation | Backend / DB | Dependencies | Phase 0 Status |
|---|---|---|---|---|---|---|
| F-REF-01 | Guided Daily Reflection & Dual-Table Atomic Persistence | `daily-reflection-modal.tsx`, `persistAtomicDailyReflection` | `DailyReflectionModal.tsx`, `cloudSaveDailyReflection` | `public.save_daily_reflection` RPC -> `timeline_entries` + `daily_reflections` | **SUSPECTED BUG: saving twice on same date may create duplicate `timeline_entries` row; `daily_reflections` not loaded for editing or in Realtime** | `PARTIAL / DEFECT SUSPECTED` |

### Module 8 — Goals, Milestones & Life Insights

| ID | Feature | Web Implementation | Mobile Implementation | Backend / DB | Dependencies | Phase 0 Status |
|---|---|---|---|---|---|---|
| F-GOAL-01 | Goals CRUD & Progress Tracking | `life-insights-view.tsx`, `workspace-provider.tsx` | `InsightsScreen.tsx`, `WorkspaceContext.tsx` | `goals` | Realtime sync | `IMPLEMENTED — PENDING AUDIT` |
| F-MILE-01 | **Relational Milestones (`public.milestones`)** | **DISCONNECTED:** `life-insights-view.tsx` reads only `timeline_entries` (`type='milestone'`); ignores `public.milestones` table | **DISCONNECTED:** `InsightsScreen.tsx` reads only `timeline_entries` (`type='milestone'`); ignores `public.milestones` table | `public.milestones` (`goal_id`, `entry_id`, `status`, `target_date`, `achieved_at`) | **P1/P2 Architectural Mismatch** | `PARTIAL / DEFECT SUSPECTED` |
| F-INS-01 | Deterministic Life Insights Analytics | `src/features/insights/analytics.ts`, `life-insights-view.tsx` | `mobile/src/lib/analytics.ts`, `InsightsScreen.tsx` | `timeline_entries`, `goals` | Verify math accuracy on controlled fixtures | `IMPLEMENTED — PENDING AUDIT` |

### Module 9 — Settings, Theme & Cross-Platform Realtime

| ID | Feature | Web Implementation | Mobile Implementation | Backend / DB | Dependencies | Phase 0 Status |
|---|---|---|---|---|---|---|
| F-SET-01 | Profile, Timezone, Notifications, Quiet Hours, AI & Audio Consent | `settings-panel.tsx`, `local-settings-panel.tsx`, `src/features/auth/actions.ts` | `SettingsScreen.tsx`, `WorkspaceContext.tsx` | `profiles`, `user_settings` | **Web `WorkspaceProvider` clobbers live `profile`/`settings` with stale SSR `initialProfile`/`initialSettings`!** | `PARTIAL / DEFECT SUSPECTED` |
| F-SET-02 | Light / Dark / System Theme Persistence | `theme-provider.tsx`, `theme-sync.tsx`, `theme-toggle.tsx`, `globals.css` | `WorkspaceContext.tsx`, `mobile/src/theme/tokens.ts` | `user_settings.theme`, `localStorage` | No flash on load; strict monochrome | `IMPLEMENTED — PENDING AUDIT` |
| F-RT-01 | Supabase Realtime Cross-Platform Sync | `subscribeSupabaseWorkspaceRealtime` (`workspace-sync.ts`) | `subscribeMobileWorkspaceRealtime` (`cloud-sync.ts`) | `supabase_realtime` publication (11 tables) | **Missing `profiles`, `user_settings`, `milestones`, `daily_reflections` in Web channel** | `PARTIAL / DEFECT SUSPECTED` |

### Module 10 — Stage N3 Grounded AI Intelligence (Optional Layer)

| ID | Feature | Web Implementation | Mobile Implementation | Backend / DB | Dependencies | Phase 0 Status |
|---|---|---|---|---|---|---|
| F-AI-01 | Server AI Provider + Privacy/Quota Guard + Embeddings | `src/services/ai/*`, `src/lib/ai/*`, `/api/ai/*` | `mobile/src/lib/ai-client.ts` (Bearer JWT to shared `/api/ai/*`) | `ai_embeddings`, `ai_usage_logs`, `ai_summary_cache`, `ai_related_dismissals`, `ai_suggestions` | Live LLM requires `AI_PROVIDER` + `AI_API_KEY` (`BLOCKED` externally until key set; DB/retrieval/grounding verified) | `IMPLEMENTED — PENDING AUDIT` |
| F-AI-02 | 6 AI Services + Approval-Gated Allowlist Executor | `ai-intelligence-panel.tsx`, `one-line-capture-bar.tsx`, `entry-detail-drawer.tsx`, `daily-reflection-modal.tsx`, `life-pulse-view.tsx` | `MobileAiIntelligencePanel.tsx`, `OneLineCaptureBar.tsx`, `EntryDetailModal.tsx`, `DailyReflectionModal.tsx`, `PulseScreen.tsx` | `hybrid_search_memories`, `claim_ai_suggestion_for_execution` | **Web `approveSuggestion` passes `createdReminder` bypassing atomic `/api/ai/suggestions/[id]/decision` for non-reminder actions!** | `PARTIAL / DEFECT SUSPECTED` |
