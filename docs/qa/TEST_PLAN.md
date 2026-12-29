# LIFELOG — Master Full-System QA Test Plan & Remediation Strategy

**Created:** 2026-12-28 (Phase 0 Discovery)  
**Baseline Checkpoint:** Git commit `5db451e` (`main`)

---

## 1. Data Safety & Isolation Policy (Mandatory)

1. **Zero Touch on Real User Data:** All integration, API, Realtime, Storage, and E2E tests MUST create disposable isolated test accounts via `admin.auth.admin.createUser` (using unique `lifelog-qa-<timestamp>@example.com` emails) and permanently clean them up in `afterAll` hooks.
2. **Never Disable Security:** RLS policies, `SECURITY INVOKER` boundaries, MIME allowlists, and auth middleware MUST never be loosened to make tests pass.
3. **Destructive Migration Guard:** All database fixes will prefer additive / non-destructive migrations (`ALTER PUBLICATION`, `CREATE OR REPLACE FUNCTION`, `ADD COLUMN IF NOT EXISTS`). If any destructive migration is ever required, execution stops for explicit approval first.
4. **Honest Status Classification:** Every test case receives an evidence-based label (`PASS`, `FAIL`, `PARTIAL`, `BLOCKED`, `NOT TESTED`).

---

## 2. Preliminary High-Priority Defect Targets Identified in Phase 0

Before bulk modifications, Phase 0 code and schema inspection already flagged the following concrete defect candidates to verify, register in `docs/qa/BUG_REGISTRY.md`, and repair in Stages D–F:

| Candidate | Priority | Module | Suspected Root Cause |
|---|---|---|---|
| **QA-01** | **P1** | Settings / Realtime / Home | `WorkspaceProvider` (`src/components/providers/workspace-provider.tsx`) overrides `cloudState.profile` and `cloudState.settings` with stale SSR `initialProfile`/`initialSettings`, and `fetchSupabaseWorkspaceData` never re-fetches `profiles`/`user_settings` nor subscribes to them in Realtime. |
| **QA-02** | **P1** | LIFE PULSE Reminders | Neither Web (`life-pulse-view.tsx`) nor Mobile (`PulseScreen.tsx`) exposes Edit Reminder or Reschedule Reminder UI/actions (`rescheduleReminder` exists unwired in Web provider; `updateReminder` is absent on both platforms). |
| **QA-03** | **P1** | Goals & Milestones | `public.milestones` relational table is completely disconnected from both Web (`life-insights-view.tsx`) and Mobile (`InsightsScreen.tsx`) UIs; both only filter `timeline_entries` (`type='milestone'`), making relational milestones (including approved AI milestones/goal links) invisible and preventing goal-linked milestone CRUD. |
| **QA-04** | **P1** | Daily Reflection | Saving a Daily Reflection twice on the same date generates a new random `entryId` UUID, risking duplicate `timeline_entries` rows while upserting `daily_reflections`; neither Web nor Mobile loads existing daily reflection records to view/edit today's reflection; `daily_reflections` is omitted from `supabase_realtime`. |
| **QA-05** | **P2** | Quick Capture & Entry Detail | Drafts saved via Quick Capture cannot be published (`isDraft: false`) from Web `EntryDetailDrawer`; individual attachments cannot be deleted from existing entries; Web `QuickCaptureModal` closes before Supabase Storage upload completes (no upload-progress or failure-stay-open guard). |
| **QA-06** | **P2** | Mobile Authentication | Mobile (`AuthOnboardingScreen.tsx` & `SettingsScreen.tsx`) lacks Password Recovery ("Forgot password") and in-app Password Change parity with Web. |
| **QA-07** | **P2** | AI Suggestion Approval | Web `WorkspaceProvider.approveSuggestion` & Mobile `WorkspaceContext.approveSuggestion` always assume `create_reminder` and pass `createdReminder` locally, bypassing the atomic server allowlist `/api/ai/suggestions/[id]/decision` for `create_milestone`, `create_timeline_entry`, `add_tags`, and `link_goal` suggestions. |
| **QA-08** | **P2** | Mobile Timezone Consistency | `mobile/src/lib/dates.ts` computes `getDateKey`, On This Day matching, and Calendar/Timeline grouping using device local timezone rather than the user's configured `profile.timezone` (diverges from Web when user sets a custom timezone). |
| **QA-09** | **P2** | E2E Automation Coverage | Playwright (`@playwright/test`) and `tests/e2e/` are not yet installed/implemented for the 12 required end-to-end workflows. |
| **QA-10** | **P3** | Hygiene & Realtime Completeness | `web-push` dependency in root `package.json` is unused; `daily_reflections` and `ai_related_dismissals` missing from `supabase_realtime`; expired Storage signed URLs (>1 hr open tab) need refresh capability; On This Day hidden entries have no "Show hidden" unhide toggle. |

---

## 3. Staged Test & Remediation Execution Plan (Stages B → H)

### Stage B — Baseline Verification
- Execute existing unit (`npm test`), integration (`npm run test:integration`), reliability (`npm run test:reliability`), TypeScript (`npx tsc --noEmit` Web & Mobile), ESLint (`npx eslint .`), and build checks to establish a clean recorded baseline.

### Stage C — Deep Functional Auditing Across All 14 Phases
- **Live DB & RPC Verification:** Test `save_daily_reflection` same-day re-submission behavior, `milestones` FK/RLS, `complete_user_onboarding` idempotency, `search_timeline_entries` edge cases (special chars, empty, XSS strings), `hybrid_search_memories`, `claim_due_reminders`, and Storage orphan cleanup on entry delete.
- **Realtime Cross-Client Integration Tests:** Open two authenticated Supabase Realtime sessions (simulating Web + Mobile) and verify live event propagation, reconnect, and logout cleanup across `timeline_entries`, `reminders`, `goals`, `milestones`, `daily_reflections`, `profiles`, `user_settings`.
- **Analytics Mathematical Accuracy Tests:** Controlled fixture tests verifying Web (`src/features/insights/analytics.ts`) and Mobile (`mobile/src/lib/analytics.ts`) produce identical counts, completion percentages, weekly/monthly windows, and empty-dataset handling.
- **Playwright E2E Suite (`tests/e2e/`):** Install `@playwright/test`, configure `playwright.config.ts`, and implement automated real-browser tests covering **all 12 required workflows** against `http://localhost:3000` with disposable Supabase test accounts (isolated from any real user data):
  1. Account Registration, Verification & Onboarding
  2. Login, Refresh, Protected Routes & Logout
  3. Quick Capture (Text + Draft + Publish + Edit)
  4. Media Capture (Photo upload + Signed URL retrieval + Individual attachment delete)
  5. Unified Timeline (Search, Day/Week/Month/Year/Stream nav, Archive, Restore, Reschedule)
  6. LIFE PULSE (Create, Edit, Reschedule, Snooze, Complete, Dismiss, Delivery Logs)
  7. Daily Reflection (Create, Edit same-day without duplicate timeline entries, Dual-table verification)
  8. Goals, Relational Milestones & Life Insights accuracy
  9. Memory Vault (Gallery/List, Photo/Audio/Written, Date/Collection/Tag filters, Signed URL verification)
  10. Realtime Sync (Live update propagation between independent authenticated clients + Settings/Profile live sync)
  11. Two-Account Cross-Account Isolation (DB, Storage, API, AI, Subscriptions)
  12. Account Lifecycle (Full JSON Export + Permanent Deletion with `DELETE` confirmation + Post-delete login rejection)

### Stages D–F — Bug Registry & Systematic Remediation
- Populate `docs/qa/BUG_REGISTRY.md` with exact reproduction steps, root causes, and severity (`P0`–`P3`).
- Repair **P0/P1** issues first (QA-01 through QA-04), then **P2/P3** issues (QA-05 through QA-10), in small, verified batches.
- Retest every single repaired defect with dedicated regression tests (unit, integration, and Playwright E2E).

### Stages G–H — Full Regression, Performance Audit & Final Reporting
- Re-run all Web, Mobile, Backend, Realtime, Security, and E2E suites.
- Perform performance & bundle audit (`docs/qa/PERFORMANCE_AUDIT.md`), cross-platform parity matrix (`docs/qa/WEB_MOBILE_PARITY.md`), security verification (`docs/qa/SECURITY_AUDIT.md`), test results log (`docs/qa/TEST_RESULTS.md`), and final system report (`docs/qa/FINAL_QA_REPORT.md`).
- Commit verified repairs cleanly without modifying or exposing any secrets.
