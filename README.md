# LIFELOG — Your Life, Remembered.

Private, AI-powered personal timeline and life management system built with Next.js App Router, TypeScript (strict mode), Tailwind CSS, Supabase, and durable background processing.

## Current Status

- **Phase 0 (Foundation & Architecture):** Approved & complete.
- **Phase 1 (Authentication, Profiles, Onboarding, Settings & RLS):** Implemented.
- **Frontend Core Workspace (All 7 Modules):** Interactive frontend built for Living Timeline, Quick Capture (Text/Photo/Voice), Home Daily Overview, On This Day, Calendar, Life Pulse, Memory Vault, Life Insights, and Settings — runnable locally in browser storage via `npm run dev` before connecting Supabase.
- **Backend Wiring (Phases 2–8):** Ready to swap local storage hooks to Supabase PostgreSQL, private Storage, Trigger.dev, and server-side AI adapters.

## Technology Stack

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript (strict), Tailwind CSS v4, Lucide icons, React Hook Form, Zod, TanStack Query, `next-themes`
- **Backend:** Supabase (PostgreSQL 17, Auth, Private Storage, Realtime, RLS, version-controlled migrations)
- **Background Processing (Phase 4+):** Trigger.dev durable jobs
- **AI Layer (Phase 6+, Optional):** Server-side replaceable provider abstraction
- **Testing:** Vitest + Testing Library (unit/integration), Playwright (E2E in later phases)

## Getting Started

1. Copy `.env.example` to `.env.local` and configure your Supabase credentials (see [docs/deployment.md](docs/deployment.md)).
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run the development server:
   ```bash
   npm run dev
   ```
4. Verify checks:
   ```bash
   npm run typecheck
   npm run lint
   npm test
   npm run build
   ```

## Documentation

- [System Architecture](docs/architecture.md)
- [Database Schema & Migration Plan](docs/database.md)
- [Security Architecture](docs/security.md)
- [Deployment & Environment Guide](docs/deployment.md)
