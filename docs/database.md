# LIFELOG — Database Architecture & Initial Migration Plan

## 1. Core Database Conventions

All tables live in Supabase PostgreSQL (target major version **17**) and strictly follow Supabase Postgres best practices:

1. **Primary Keys:** UUID primary keys (`uuid`) across all 15 tables as required. Where `pg_uuidv7` is enabled (or PostgreSQL 18 native `uuidv7()`), prefer time-ordered UUIDv7 defaults (`uuid_generate_v7()`) for optimal B-tree insert locality; otherwise fall back cleanly to `gen_random_uuid()` via a single helper default so migrations remain portable across local and hosted Supabase instances.
2. **Ownership & Multi-Tenant Isolation:** Every user-owned table includes `user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` (with a dedicated B-tree index on `user_id`).
3. **Timestamps & Timezones:**
   - Every table stores `created_at timestamptz NOT NULL DEFAULT now()` and `updated_at timestamptz NOT NULL DEFAULT now()` (maintained by a shared `set_updated_at()` `SECURITY INVOKER` trigger).
   - All instants are stored in **UTC** (`timestamptz`).
   - Each user's canonical IANA timezone lives in `profiles.timezone` (e.g., `America/New_York`, `Asia/Singapore`, `UTC`), and entries/reminders snapshot the relevant `timezone` string for accurate historical display and DST-safe recurrence calculation.
4. **Data Types:** Use `text` with `CHECK` constraints (or explicit enums only where stable), `timestamptz` (never bare `timestamp`), `boolean`, and `jsonb` strictly for genuinely flexible preferences/metadata (never dumping core entities into a single JSON blob).
5. **Foreign Key Indexing:** Every foreign key column MUST have an explicit B-tree index to prevent sequential scans during joins and `ON DELETE CASCADE` operations.
6. **Row Level Security (RLS):**
   - `ALTER TABLE public.<table> ENABLE ROW LEVEL SECURITY;` on every table in `public`.
   - Separate `SELECT`, `INSERT`, `UPDATE`, and `DELETE` policies scoped explicitly with `TO authenticated` (never deprecated `auth.role()`).
   - Wrap `auth.uid()` in a scalar subquery `(SELECT auth.uid()) = user_id` so Postgres caches the evaluation once per statement instead of invoking it per row.
   - Every `UPDATE` policy MUST specify both `USING ((SELECT auth.uid()) = user_id)` and `WITH CHECK ((SELECT auth.uid()) = user_id)` to prevent ownership reassignment.
   - Any future database views MUST use `WITH (security_invoker = true)`.
7. **Search Strategy:**
   - Start with native PostgreSQL Full-Text Search using a stored generated `tsvector` column (`search_vector`) indexed with `GIN` on `timeline_entries`.
   - Defer `pgvector` and `ai_embeddings` HNSW indexes until Phase 6 when semantic retrieval is actually implemented.

---

## 2. Normalized 15-Table Schema Specification

### Group 1 — Identity & Preferences (Phase 1)

#### 1. `profiles`
| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY` |
| `user_id` | `uuid` | `NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE` |
| `display_name` | `text` | `NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 1 AND 120)` |
| `avatar_storage_path` | `text` | `NULL` (private storage path, never permanent public URL) |
| `timezone` | `text` | `NOT NULL DEFAULT 'UTC'` (validated IANA identifier) |
| `onboarding_completed_at` | `timestamptz` | `NULL` |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

#### 2. `user_settings`
| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY` |
| `user_id` | `uuid` | `NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE` |
| `theme` | `text` | `NOT NULL DEFAULT 'system' CHECK (theme IN ('light','dark','system'))` |
| `ai_enabled` | `boolean` | `NOT NULL DEFAULT true` |
| `audio_transcription_consent` | `boolean` | `NOT NULL DEFAULT false` (explicit opt-in) |
| `in_app_notifications_enabled` | `boolean` | `NOT NULL DEFAULT true` |
| `web_push_enabled` | `boolean` | `NOT NULL DEFAULT false` |
| `quiet_hours_start` | `time` | `NULL` (interpreted in `profiles.timezone`) |
| `quiet_hours_end` | `time` | `NULL` |
| `preferences` | `jsonb` | `NOT NULL DEFAULT '{}'::jsonb` |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

---

### Group 2 — Living Timeline & Organization (Phase 2)

#### 3. `timeline_entries`
Unified chronological record for past memories, present activities, and future plans.
| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY` |
| `user_id` | `uuid` | `NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` |
| `type` | `text` | `NOT NULL CHECK (type IN ('memory','activity','event','goal','reflection','milestone'))` |
| `title` | `text` | `NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 240)` |
| `content` | `text` | `NULL` |
| `status` | `text` | `NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','in_progress','completed','skipped','archived'))` |
| `start_at` | `timestamptz` | `NOT NULL` |
| `end_at` | `timestamptz` | `NULL CHECK (end_at IS NULL OR end_at >= start_at)` |
| `timezone` | `text` | `NOT NULL DEFAULT 'UTC'` |
| `is_all_day` | `boolean` | `NOT NULL DEFAULT false` |
| `is_draft` | `boolean` | `NOT NULL DEFAULT false` |
| `hidden_from_on_this_day` | `boolean` | `NOT NULL DEFAULT false` |
| `metadata` | `jsonb` | `NOT NULL DEFAULT '{}'::jsonb` |
| `search_vector` | `tsvector` | `GENERATED ALWAYS AS (to_tsvector('english', coalesce(title,'') || ' ' || coalesce(content,''))) STORED` |
| `archived_at` | `timestamptz` | `NULL` |
| `deleted_at` | `timestamptz` | `NULL` |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

**Key Indexes:**
- `(user_id, start_at DESC) WHERE deleted_at IS NULL` — primary timeline browsing
- `(user_id, type, status, start_at DESC) WHERE deleted_at IS NULL` — filtered timeline & unfinished activities
- `(user_id, archived_at) WHERE archived_at IS NOT NULL AND deleted_at IS NULL` — archive browsing
- `GIN (search_vector)` — PostgreSQL full-text search
- Functional/partial index supporting On This Day lookups by month/day in user's recorded timezone (evaluated in Phase 3)

#### 4. `entry_tags`
| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY` |
| `user_id` | `uuid` | `NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` |
| `name` | `text` | `NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 60)` |
| `slug` | `text` | `NOT NULL` |
| `color_token` | `text` | `NULL` |
| `created_at` / `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

Unique constraint: `UNIQUE (user_id, slug)`.

#### 5. `entry_tag_assignments`
| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY` |
| `user_id` | `uuid` | `NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` |
| `entry_id` | `uuid` | `NOT NULL REFERENCES public.timeline_entries(id) ON DELETE CASCADE` |
| `tag_id` | `uuid` | `NOT NULL REFERENCES public.entry_tags(id) ON DELETE CASCADE` |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

Unique constraint: `UNIQUE (entry_id, tag_id)`. Indexes on `(user_id)`, `(entry_id)`, `(tag_id)`. RLS verifies ownership on `user_id` AND that referenced `entry_id` and `tag_id` belong to `(SELECT auth.uid())`.

---

### Group 3 — LIFE PULSE Reminder & Notification Engine (Phase 4)

#### 6. `reminders`
Kept strictly separate from `timeline_entries` due to independent scheduling, recurrence, snooze, and execution lifecycles.
| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY` |
| `user_id` | `uuid` | `NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` |
| `entry_id` | `uuid` | `NULL REFERENCES public.timeline_entries(id) ON DELETE SET NULL` |
| `title` | `text` | `NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 240)` |
| `description` | `text` | `NULL` |
| `scheduled_at` | `timestamptz` | `NOT NULL` |
| `timezone` | `text` | `NOT NULL DEFAULT 'UTC'` |
| `recurrence_rule` | `text` | `NULL` (RFC 5545 RRULE subset, e.g., `FREQ=DAILY;INTERVAL=1`) |
| `status` | `text` | `NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','snoozed','completed','dismissed','cancelled'))` |
| `source` | `text` | `NOT NULL DEFAULT 'user' CHECK (source IN ('user','ai_approved'))` |
| `snoozed_until` | `timestamptz` | `NULL` |
| `next_execution_at` | `timestamptz` | `NULL` |
| `last_executed_at` | `timestamptz` | `NULL` |
| `claimed_at` | `timestamptz` | `NULL` (supports atomic worker claiming + recovery after crash) |
| `created_at` / `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

**Key Indexes:**
- Partial index `(next_execution_at) WHERE status IN ('scheduled','snoozed') AND next_execution_at IS NOT NULL` — fast due-job polling & missed-job recovery
- `(user_id, status, next_execution_at)`
- `(entry_id) WHERE entry_id IS NOT NULL`

#### 7. `reminder_logs`
Separates **notification delivery status** from **reminder lifecycle status**, enforces idempotency, and provides full auditability.
| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY` |
| `user_id` | `uuid` | `NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` |
| `reminder_id` | `uuid` | `NOT NULL REFERENCES public.reminders(id) ON DELETE CASCADE` |
| `idempotency_key` | `text` | `NOT NULL UNIQUE` (e.g., `{reminder_id}:{scheduled_for_iso}:{channel}`) |
| `scheduled_for` | `timestamptz` | `NOT NULL` |
| `channel` | `text` | `NOT NULL CHECK (channel IN ('in_app','web_push','email'))` |
| `delivery_status` | `text` | `NOT NULL CHECK (delivery_status IN ('queued','sent','delivered','failed','suppressed'))` |
| `attempt_count` | `integer` | `NOT NULL DEFAULT 0 CHECK (attempt_count >= 0)` |
| `error_message` | `text` | `NULL` |
| `delivered_at` | `timestamptz` | `NULL` |
| `created_at` / `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

#### 8. `notification_subscriptions`
Stores Web Push endpoints and encryption keys per user device.
| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY` |
| `user_id` | `uuid` | `NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` |
| `endpoint` | `text` | `NOT NULL` |
| `p256dh` | `text` | `NOT NULL` |
| `auth_secret` | `text` | `NOT NULL` |
| `user_agent` | `text` | `NULL` |
| `is_active` | `boolean` | `NOT NULL DEFAULT true` |
| `created_at` / `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

Unique constraint: `UNIQUE (user_id, endpoint)`.

#### 9. `notifications`
In-app notification center records.
| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY` |
| `user_id` | `uuid` | `NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` |
| `reminder_id` | `uuid` | `NULL REFERENCES public.reminders(id) ON DELETE SET NULL` |
| `entry_id` | `uuid` | `NULL REFERENCES public.timeline_entries(id) ON DELETE SET NULL` |
| `title` | `text` | `NOT NULL` |
| `body` | `text` | `NULL` |
| `action_url` | `text` | `NULL` |
| `read_at` | `timestamptz` | `NULL` |
| `dismissed_at` | `timestamptz` | `NULL` |
| `created_at` / `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

**Key Indexes:**
- `(user_id, created_at DESC) WHERE read_at IS NULL AND dismissed_at IS NULL` — unread count & notification tray
- `(reminder_id)`, `(entry_id)`

---

### Group 4 — Memory Vault & Media Attachments (Phase 5)

#### 10. `entry_attachments`
| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY` |
| `user_id` | `uuid` | `NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` |
| `entry_id` | `uuid` | `NOT NULL REFERENCES public.timeline_entries(id) ON DELETE CASCADE` |
| `kind` | `text` | `NOT NULL CHECK (kind IN ('image','audio','document'))` |
| `storage_bucket` | `text` | `NOT NULL DEFAULT 'memory-vault'` |
| `storage_path` | `text` | `NOT NULL UNIQUE` (strictly `{user_id}/{entry_id}/{attachment_id}.{ext}`) |
| `file_name` | `text` | `NOT NULL` |
| `mime_type` | `text` | `NOT NULL` |
| `size_bytes` | `bigint` | `NOT NULL CHECK (size_bytes > 0)` |
| `duration_ms` | `integer` | `NULL CHECK (duration_ms IS NULL OR duration_ms >= 0)` |
| `width_px` | `integer` | `NULL` |
| `height_px` | `integer` | `NULL` |
| `created_at` / `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

**Storage Policy:** Private bucket `memory-vault` (`public = false`). Storage RLS enforces `(storage.foldername(name))[1] = (SELECT auth.uid())::text` for `SELECT`, `INSERT`, `UPDATE`, and `DELETE`.

---

### Group 5 — AI Intelligence Layer (Phase 6)

#### 11. `ai_suggestions`
| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY` |
| `user_id` | `uuid` | `NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` |
| `suggestion_type` | `text` | `NOT NULL CHECK (suggestion_type IN ('contextual_reminder','related_memory','reflection_prompt','milestone_check_in'))` |
| `status` | `text` | `NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','dismissed','expired'))` |
| `content` | `jsonb` | `NOT NULL` (validated against strict Zod schema per `suggestion_type`) |
| `source_entry_ids` | `uuid[]` | `NOT NULL DEFAULT '{}'` (grounded citations to user records) |
| `approved_at` | `timestamptz` | `NULL` |
| `dismissed_at` | `timestamptz` | `NULL` |
| `created_at` / `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

#### 12. `ai_embeddings`
Added in Phase 6 only when semantic retrieval is implemented (enables `pgvector` extension cleanly inside `extensions` schema).
| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY` |
| `user_id` | `uuid` | `NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` |
| `entry_id` | `uuid` | `NOT NULL REFERENCES public.timeline_entries(id) ON DELETE CASCADE` |
| `model_name` | `text` | `NOT NULL` |
| `content_hash` | `text` | `NOT NULL` |
| `embedding` | `extensions.vector(1536)` | `NOT NULL` |
| `created_at` / `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

Unique constraint: `UNIQUE (entry_id, model_name)`.

---

### Group 6 — Daily Reflections, Goals & Milestones (Phase 7)

#### 13. `daily_reflections`
| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY` |
| `user_id` | `uuid` | `NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` |
| `entry_id` | `uuid` | `NOT NULL UNIQUE REFERENCES public.timeline_entries(id) ON DELETE CASCADE` |
| `reflection_date` | `date` | `NOT NULL` |
| `mood_score` | `smallint` | `NULL CHECK (mood_score BETWEEN 1 AND 5)` |
| `responses` | `jsonb` | `NOT NULL` (structured prompt answers) |
| `created_at` / `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

Unique constraint: `UNIQUE (user_id, reflection_date)`.

#### 14. `goals`
| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY` |
| `user_id` | `uuid` | `NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` |
| `entry_id` | `uuid` | `NULL REFERENCES public.timeline_entries(id) ON DELETE SET NULL` |
| `title` | `text` | `NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 240)` |
| `description` | `text` | `NULL` |
| `status` | `text` | `NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','completed','archived'))` |
| `target_date` | `date` | `NULL` |
| `progress_percent` | `smallint` | `NOT NULL DEFAULT 0 CHECK (progress_percent BETWEEN 0 AND 100)` |
| `created_at` / `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

#### 15. `milestones`
| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `uuid` | `PRIMARY KEY` |
| `user_id` | `uuid` | `NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` |
| `goal_id` | `uuid` | `NULL REFERENCES public.goals(id) ON DELETE SET NULL` |
| `entry_id` | `uuid` | `NULL REFERENCES public.timeline_entries(id) ON DELETE SET NULL` |
| `title` | `text` | `NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 240)` |
| `description` | `text` | `NULL` |
| `occurred_at` | `timestamptz` | `NOT NULL` |
| `completed_at` | `timestamptz` | `NULL` |
| `created_at` / `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

---

## 3. Phased Migration Strategy

LIFELOG uses **imperative, version-controlled SQL migrations** created via `npm run db:migrate:new -- <name>` so schema evolution stays aligned with delivered features and avoids deploying unused tables early:

| Migration Step | Target Phase | Contents |
| --- | --- | --- |
| **M1** | Phase 1 | Shared `set_updated_at()` (`SECURITY INVOKER`), `profiles`, `user_settings`, `private.handle_new_user()` trigger, transactional `public.complete_user_onboarding()` (`SECURITY INVOKER`) RPC, full RLS policies, explicit `GRANT`/`REVOKE` (`20261226145339_phase1_auth_profiles_and_rls.sql`) |
| **M2** | Phase 2 | `timeline_entries` (with `search_vector` GIN FTS), `entry_tags`, `entry_tag_assignments`, composite/partial indexes, RLS policies |
| **M3** | Phase 3 | On This Day index optimization & read helpers (only if verified necessary by `EXPLAIN ANALYZE`) |
| **M4** | Phase 4 | `reminders`, `reminder_logs`, `notification_subscriptions`, `notifications`, atomic claim RPC (`FOR UPDATE SKIP LOCKED`) in private schema or verified server path, RLS policies |
| **M5** | Phase 5 | `entry_attachments`, private `memory-vault` storage bucket, storage RLS policies (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) |
| **M6** | Phase 6 | `ai_suggestions`, `pgvector` extension (in `extensions` schema), `ai_embeddings`, HNSW index, RLS policies |
| **M7** | Phase 7 | `daily_reflections`, `goals`, `milestones`, relational FK indexes, RLS policies |

### Verification Gate for Every Migration
1. Apply cleanly to a fresh local Supabase database (`supabase db reset`).
2. Run `npm run db:advisors` and resolve all security/performance warnings.
3. Verify RLS isolation using two independent authenticated test accounts (read, insert, update, delete, cross-user FK references).
4. Regenerate TypeScript types via `npm run db:types:local` and pass `npm run typecheck`.
