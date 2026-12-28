# LIFELOG Database Migrations

LIFELOG uses **version-controlled imperative SQL migrations** managed through the Supabase CLI.

## Rules

1. Never hand-craft timestamped filenames from memory. Always create new migrations with:
   ```bash
   npm run db:migrate:new -- <descriptive_name>
   ```
2. Every user-owned table in `public` MUST enable Row Level Security (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY;`) and define explicit policies using `TO authenticated` and `(SELECT auth.uid()) = user_id` (plus `WITH CHECK` on `INSERT` and `UPDATE`).
3. Every foreign key column MUST have an accompanying B-tree index.
4. All timestamps MUST use `timestamptz` stored in UTC.
5. Before committing any migration, run security and performance advisors:
   ```bash
   npm run db:advisors
   ```
6. Regenerate TypeScript database types after applying migrations locally:
   ```bash
   npm run db:types:local
   ```

See `docs/database.md` for the full 15-table schema design and phased migration rollout sequence (Phases 1–7).
