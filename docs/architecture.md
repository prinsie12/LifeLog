# LIFELOG — System Architecture

> **Product:** LIFELOG — *Your Life, Remembered.*  
> **Category:** Private, AI-powered Personal Timeline & Life Management System  
> **Platform:** Responsive Web Application & Progressive Web App (PWA)

---

## 1. Architectural Principles

1. **Living Timeline as the Core Domain:** Every memory, activity, event, goal, reflection, and milestone anchors to a single unified chronological timeline (`timeline_entries`), while reminders (`reminders`) and delivery attempts (`reminder_logs`) operate on an independent scheduling and delivery lifecycle.
2. **AI-Enhanced, Never AI-Dependent:** Core capture, timeline browsing, scheduling, reminders, media vault, On This Day, and analytics operate with zero dependency on external AI providers. AI runs exclusively server-side behind a replaceable provider interface (`src/services/ai/provider.ts`) and can be disabled per user.
3. **Defense-in-Depth Privacy:** User identity is always derived from the verified server session (`supabase.auth.getClaims()` / `supabase.auth.getUser()`), never from client-supplied IDs. PostgreSQL Row Level Security (RLS) enforces strict per-user isolation on every table in `public`, and personal media lives exclusively in private Supabase Storage buckets accessed via short-lived signed URLs.
4. **Thin Presentation, Clean Service Boundaries:** UI components remain decoupled from persistence and business rules. Domain logic (date/timezone math, recurrence calculations, status transitions, validation schemas, AI orchestration) lives in `src/lib/`, `src/features/`, and `src/services/`.
5. **Durable Background Execution:** Reminders never depend on open browser tabs or client timers. Scheduled execution, retries, recurrence advancement, and quiet-hours enforcement run in durable Trigger.dev jobs backed by PostgreSQL state and idempotency keys.

---

## 2. High-Level System Topology

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                    Browser / Installed PWA (Next.js)                    │
│  React 19 + Tailwind CSS v4 + TanStack Query + React Hook Form + Zod    │
│  • Light / Dark / System theme tokens (next-themes, zero FOUC)          │
│  • Service Worker & Web Push subscription (Phase 4)                     │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ HTTPS (Session Cookies)
                                ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                Next.js 16 App Router (Deployed on Vercel)               │
│  • src/proxy.ts — Session refresh via @supabase/ssr + getClaims(),      │
│    CDN cache-control headers, fail-closed route & API protection        │
│  • Server Components — Direct authenticated reads via RLS               │
│  • Server Actions & Route Handlers — Zod-validated mutations            │
│  • Server-only Services (import 'server-only')                          │
│      ├── src/services/ai/*   (Replaceable AI Provider Abstraction)      │
│      ├── src/lib/supabase/*  (SSR Client + Restricted Admin Client)     │
│      └── src/lib/security/*  (Route guards, rate limiting, audit utils) │
└───────┬───────────────────────┬──────────────────────────┬──────────────┘
        │                       │                          │
        ▼                       ▼                          ▼
┌───────────────────┐  ┌────────────────────┐   ┌─────────────────────────┐
│     Supabase      │  │    Trigger.dev     │   │  AI Model Provider      │
│ • PostgreSQL 17   │  │ • Reminder Runner  │   │  (OpenAI / Anthropic /  │
│ • RLS on all tbls │◄─┤ • Recurrence Calc  │   │   Google via adapter)   │
│ • Supabase Auth   │  │ • Push & In-App    │   │ • Server-side only      │
│ • Private Storage │  │   Notification Job │   │ • Zod-validated outputs │
│ • Realtime (opt.) │  │ • Recovery Sweeper │   │ • Grounded in user DB   │
└───────────────────┘  │ • Async AI Tasks   │   └─────────────────────────┘
                       └────────────────────┘
```

---

## 3. Application Layering & Module Boundaries

| Layer | Location | Responsibility | Rules |
| --- | --- | --- | --- |
| **App Routes** | `src/app/` | Routing, layouts, Server Components, Route Handlers, loading/error boundaries | Keep pages thin; delegate data fetching and mutations to features/services. |
| **Route Proxy** | `src/proxy.ts`, `src/lib/supabase/proxy.ts` | Cookie-based session refresh (`getClaims()`), CDN cache headers, fail-closed route guards | Never place logic between `createServerClient` and `getClaims()`. Always return `supabaseResponse` cookies/headers intact. |
| **Shared UI Primitives** | `src/components/ui/`, `src/components/layout/`, `src/components/providers/` | Accessible, reusable, domain-agnostic UI primitives and design tokens | No direct database calls or business rules inside primitives. |
| **Feature Modules** | `src/features/<domain>/` | Cohesive domain logic, Zod schemas, queries, actions, and feature-specific components (`auth`, `timeline`, `capture`, `reminders`, `memories`, `calendar`, `reflections`, `insights`, `ai`) | Created incrementally as each phase is implemented (no empty stub files). |
| **Server Services** | `src/services/` | External integration abstractions (AI provider, push delivery, storage signing, export) | Must include `import 'server-only'` when accessing server secrets or privileged clients. |
| **Core Libraries** | `src/lib/` | Typed env validation (`env.ts`, `env.server.ts`), Supabase clients, date/timezone/recurrence utilities (`dates/`), security helpers, and local-preview browser storage (`workspace/`) | Strictly typed, pure functions where possible, unit tested. Local-preview mode is strictly restricted to `NODE_ENV=development` when Supabase env vars are unset; production and protected `/api/*` always fail closed. |
| **Background Jobs** | `jobs/` | Trigger.dev task definitions for LIFE PULSE reminders, recovery sweeps, notifications, and async AI processing | Idempotent, retry-safe, timezone-aware, atomic job claiming. |
| **Database** | `supabase/` | `config.toml`, imperative SQL migrations (`supabase/migrations/`), optional dev seed | Version-controlled; every migration verified with `supabase db advisors`. |

---

## 4. Planned Route Structure

- **Public & Auth Routes (`src/app/(auth)/`):**
  - `/` — Foundation / landing entry (redirects authenticated users to `/home` starting Phase 1)
  - `/login`, `/signup`, `/verify-email`, `/forgot-password`, `/reset-password`
  - `/auth/callback` — PKCE email verification & recovery exchange
  - `/onboarding` — First-run profile setup (display name, IANA timezone, theme, notification preferences)
- **Protected Dashboard Routes (`src/app/(dashboard)/`):**
  - `/home` — Module A: Daily Overview (greeting, today's timeline, completion summary, upcoming reminders, unfinished activities, recent memories, On This Day, reflection shortcut, Quick Capture, notifications)
  - `/timeline` — Module B: Living Timeline (day/week/month/year views, search, filters, entry detail drawer/page, archive/restore, explicit rescheduling)
  - `/pulse` — Module D: LIFE PULSE (scheduled & recurring reminders, snooze/reschedule/dismiss, contextual AI suggestions inbox requiring explicit approval, delivery history)
  - `/vault` — Module E: Memory Vault (gallery & list view, private signed media previews for images & audio, collections, tags, search)
  - `/calendar` — Calendar perspective backed by the same reusable timeline domain queries
  - `/insights` — Module G: Life Insights (weekly/monthly summaries, completion stats, goal progress, grounded AI reflections with entry citations)
  - `/settings` — Profile, timezone, Light/Dark/System theme, quiet hours, Web Push toggle, AI enable/disable & audio transcription consent, full personal data export, account deletion
- **API Routes (`src/app/api/`):**
  - `/api/health` — Public runtime readiness check (boolean flags only, zero secrets)
  - `/api/*` (all other routes) — Fail-closed authenticated endpoints validated with Zod and rate-limited

---

## 5. Design System & Theme Architecture

- **Visual Direction:** Minimalist, structured, calm personal intelligence aesthetic built on deep navy, cool neutral surfaces, crisp white, and restrained cobalt/blue accents.
- **No Visual Clutter:** Minimal elevation, hairline borders (`--border-subtle`), restrained accents, accessible contrast (WCAG AA), and `prefers-reduced-motion` support.
- **Zero-Flash Theming:** Managed via `next-themes` (`attribute="class"`, `defaultTheme="system"`, `enableSystem`) bound to CSS custom properties in `src/styles/tokens.css` and Tailwind v4 `@theme inline` in `src/app/globals.css`. Starting in Phase 1, theme preference also persists to `user_settings.theme` so it follows the user across devices.
- **Responsive Navigation (Phases 1–3):**
  - Desktop: Persistent sidebar (`Home`, `Timeline`, `Life Pulse`, `Memory Vault`, `Calendar`, `Life Insights`, `Settings`) + global Quick Capture trigger.
  - Mobile: Compact header, bottom navigation bar, floating Quick Capture button, and touch-friendly entry editor.

---

## 6. Phased Delivery Sequence

| Phase | Scope | Key Deliverables |
| --- | --- | --- |
| **Phase 0** | Foundation & architecture | Next.js 16 + TS strict + Tailwind v4, design tokens, theme toggle, Supabase SSR + `proxy.ts`, typed env, AI provider contract, `/api/health`, architecture/DB/security/deployment docs, unit tests |
| **Phase 1** | Auth, profiles & RLS | Supabase migrations (`profiles`, `user_settings`), signup/login/email verification/password reset, onboarding (timezone, theme, notification prefs), settings, cross-account RLS verification |
| **Phase 2** | Living Timeline & Quick Capture | Migrations (`timeline_entries`, `entry_tags`, `entry_tag_assignments`), unified CRUD, archive/restore, day/week/month/year browsing, FTS search, explicit activity rescheduling, unified Quick Capture (notes, drafts, tags) |
| **Phase 3** | Home dashboard & Calendar | Module A real-data daily overview, Module F On This Day historical resurfacing + hide control, Calendar view sharing reusable timeline components, meaningful empty states |
| **Phase 4** | LIFE PULSE reminder infrastructure | Migrations (`reminders`, `reminder_logs`, `notification_subscriptions`, `notifications`), Trigger.dev durable jobs, atomic job claiming, idempotency, recurrence engine, quiet hours, Web Push + in-app notification center, recovery sweeper |
| **Phase 5** | Memory Vault & media management | Migration (`entry_attachments`), private Supabase Storage buckets, MIME/size/ownership validation, short-lived signed URLs, photo uploads, browser voice recording saved as original audio, gallery/list/collections |
| **Phase 6** | AI assistant & contextual suggestions | Migrations (`ai_suggestions`, `ai_embeddings`), server-side AI provider adapters, natural-language search, grounded summaries, related memories, contextual reminder suggestions with mandatory user approval, user AI kill-switch |
| **Phase 7** | Daily Reflection & Life Insights | Migrations (`daily_reflections`, `goals`, `milestones`), Daily Reflection workflow creating timeline entries, Module G analytics, weekly/monthly grounded reflections with source citations |
| **Phase 8** | Production hardening & deployment | Distributed rate limiting, Sentry observability, full E2E & cross-account security suite, personal data export (JSON/ZIP), audited account deletion, privacy disclosure, Vercel + Supabase + Trigger.dev production deployment |

---

## 7. Technical Risks & Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| **Session refresh token race / CDN caching leakage** | Random logouts or cross-user session exposure | Refresh exclusively in `src/proxy.ts` via `supabase.auth.getClaims()`; apply `setAll(cookiesToSet, headers)` cache-control headers on every refreshed response. |
| **Cross-account data leak (BOLA / IDOR)** | Catastrophic privacy breach of personal life history | RLS enabled on every `public` table using `TO authenticated` + `(SELECT auth.uid()) = user_id` + `WITH CHECK` on mutations; never trust browser `user_id`; automated two-account cross-tenant tests in CI. |
| **Missed or duplicate reminders across restarts / DST shifts** | Loss of user trust in LIFE PULSE | Store schedules in UTC + IANA timezone; compute DST-safe recurrence from wall-clock rules; enforce unique `idempotency_key` in `reminder_logs`, atomic claiming with `FOR UPDATE SKIP LOCKED`, and a periodic recovery sweeper. |
| **Private media exposure via public URLs** | Permanent leak of personal photos/voice notes | Private Supabase Storage bucket only; path prefixed with `{user_id}/...`; validate MIME + size + magic bytes server-side; issue short-lived signed URLs after verifying ownership. |
| **Unwanted AI hallucinations or silent edits** | Fabricated memories or unapproved calendar changes | Structured Zod output validation, strict grounding with `source_entry_ids`, mandatory human approval before creating any reminder, and global user setting to disable AI. |
| **Silent rescheduling of unfinished activities** | Corrupted historical accuracy | Never auto-mutate `start_at` when an activity passes its date; surface unfinished items separately and require explicit user rescheduling. |
