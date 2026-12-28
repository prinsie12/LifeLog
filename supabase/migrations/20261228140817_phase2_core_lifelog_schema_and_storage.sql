-- ============================================================================
-- LIFELOG — Phase 2 Core Schema, Indexes, RLS & Private Media Storage
-- ============================================================================

-- 1. Unified Living Timeline Entries
CREATE TABLE public.timeline_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('memory', 'activity', 'event', 'goal', 'reflection', 'milestone')),
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 240),
  content text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'in_progress', 'completed', 'skipped', 'archived')),
  start_at timestamptz NOT NULL,
  end_at timestamptz,
  timezone text NOT NULL DEFAULT 'UTC' CHECK (char_length(trim(timezone)) BETWEEN 1 AND 100),
  is_all_day boolean NOT NULL DEFAULT false,
  is_draft boolean NOT NULL DEFAULT false,
  hidden_from_on_this_day boolean NOT NULL DEFAULT false,
  collection text,
  archived_at timestamptz,
  deleted_at timestamptz,
  search_vector tsvector GENERATED ALWAYS AS (
    to_tsvector(
      'english',
      coalesce(title, '') || ' ' || coalesce(content, '') || ' ' || coalesce(collection, '')
    )
  ) STORED,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX timeline_entries_user_start_idx ON public.timeline_entries (user_id, start_at DESC);
CREATE INDEX timeline_entries_user_type_idx ON public.timeline_entries (user_id, type);
CREATE INDEX timeline_entries_user_status_idx ON public.timeline_entries (user_id, status);
CREATE INDEX timeline_entries_search_gin_idx ON public.timeline_entries USING gin (search_vector);

CREATE OR REPLACE TRIGGER set_timeline_entries_updated_at
  BEFORE UPDATE ON public.timeline_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 2. Entry Attachments (Private Storage metadata)
CREATE TABLE public.entry_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  entry_id uuid NOT NULL REFERENCES public.timeline_entries (id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('image', 'audio')),
  storage_path text NOT NULL,
  file_name text NOT NULL,
  mime_type text NOT NULL,
  byte_size bigint NOT NULL DEFAULT 0 CHECK (byte_size >= 0),
  duration_seconds integer CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX entry_attachments_user_id_idx ON public.entry_attachments (user_id);
CREATE INDEX entry_attachments_entry_id_idx ON public.entry_attachments (entry_id);

CREATE OR REPLACE TRIGGER set_entry_attachments_updated_at
  BEFORE UPDATE ON public.entry_attachments
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 3. Tags & Tag Assignments
CREATE TABLE public.entry_tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 60),
  normalized_name text NOT NULL CHECK (char_length(trim(normalized_name)) BETWEEN 1 AND 60),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT entry_tags_user_norm_key UNIQUE (user_id, normalized_name)
);

CREATE OR REPLACE TRIGGER set_entry_tags_updated_at
  BEFORE UPDATE ON public.entry_tags
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.entry_tag_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  entry_id uuid NOT NULL REFERENCES public.timeline_entries (id) ON DELETE CASCADE,
  tag_id uuid NOT NULL REFERENCES public.entry_tags (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT entry_tag_assignments_entry_tag_key UNIQUE (entry_id, tag_id)
);

CREATE INDEX entry_tag_assignments_user_id_idx ON public.entry_tag_assignments (user_id);
CREATE INDEX entry_tag_assignments_entry_id_idx ON public.entry_tag_assignments (entry_id);
CREATE INDEX entry_tag_assignments_tag_id_idx ON public.entry_tag_assignments (tag_id);

-- 4. LIFE PULSE Reminders (independent scheduling lifecycle)
CREATE TABLE public.reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  entry_id uuid REFERENCES public.timeline_entries (id) ON DELETE SET NULL,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 240),
  description text NOT NULL DEFAULT '',
  scheduled_at timestamptz NOT NULL,
  timezone text NOT NULL DEFAULT 'UTC' CHECK (char_length(trim(timezone)) BETWEEN 1 AND 100),
  recurrence_rule text,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'snoozed', 'completed', 'dismissed', 'cancelled')),
  source text NOT NULL DEFAULT 'user' CHECK (source IN ('user', 'ai_approved')),
  snoozed_until timestamptz,
  next_execution_at timestamptz,
  device_notification_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX reminders_user_status_idx ON public.reminders (user_id, status);
CREATE INDEX reminders_entry_id_idx ON public.reminders (entry_id);
CREATE INDEX reminders_due_exec_idx
  ON public.reminders (next_execution_at)
  WHERE status IN ('scheduled', 'snoozed') AND next_execution_at IS NOT NULL;

CREATE OR REPLACE TRIGGER set_reminders_updated_at
  BEFORE UPDATE ON public.reminders
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 5. Reminder Delivery Logs (separated from reminder status)
CREATE TABLE public.reminder_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  reminder_id uuid NOT NULL REFERENCES public.reminders (id) ON DELETE CASCADE,
  scheduled_for timestamptz NOT NULL,
  channel text NOT NULL CHECK (channel IN ('in_app', 'web_push', 'device_local', 'email')),
  delivery_status text NOT NULL CHECK (delivery_status IN ('delivered', 'failed', 'deferred')),
  error_message text,
  delivered_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX reminder_logs_user_delivered_idx ON public.reminder_logs (user_id, delivered_at DESC);
CREATE INDEX reminder_logs_reminder_id_idx ON public.reminder_logs (reminder_id);

-- 6. In-App Notifications
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  reminder_id uuid REFERENCES public.reminders (id) ON DELETE SET NULL,
  entry_id uuid REFERENCES public.timeline_entries (id) ON DELETE SET NULL,
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  read_at timestamptz,
  dismissed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX notifications_user_created_idx ON public.notifications (user_id, created_at DESC);
CREATE INDEX notifications_user_unread_idx
  ON public.notifications (user_id)
  WHERE read_at IS NULL AND dismissed_at IS NULL;
CREATE INDEX notifications_reminder_id_idx ON public.notifications (reminder_id);
CREATE INDEX notifications_entry_id_idx ON public.notifications (entry_id);

-- 7. Push Notification Subscriptions
CREATE TABLE public.notification_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('web_push', 'expo_push')),
  endpoint text NOT NULL,
  keys jsonb NOT NULL DEFAULT '{}'::jsonb,
  device_label text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT notification_subscriptions_user_endpoint_key UNIQUE (user_id, endpoint)
);

CREATE INDEX notification_subscriptions_user_id_idx ON public.notification_subscriptions (user_id);

CREATE OR REPLACE TRIGGER set_notification_subscriptions_updated_at
  BEFORE UPDATE ON public.notification_subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 8. Daily Reflections
CREATE TABLE public.daily_reflections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  entry_id uuid REFERENCES public.timeline_entries (id) ON DELETE SET NULL,
  reflection_date date NOT NULL,
  responses jsonb NOT NULL DEFAULT '[]'::jsonb,
  mood_score smallint CHECK (mood_score IS NULL OR mood_score BETWEEN 1 AND 5),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX daily_reflections_user_date_idx ON public.daily_reflections (user_id, reflection_date DESC);
CREATE INDEX daily_reflections_entry_id_idx ON public.daily_reflections (entry_id);

CREATE OR REPLACE TRIGGER set_daily_reflections_updated_at
  BEFORE UPDATE ON public.daily_reflections
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 9. Goals & Milestones
CREATE TABLE public.goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  entry_id uuid REFERENCES public.timeline_entries (id) ON DELETE SET NULL,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 240),
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'archived')),
  target_date date,
  progress_percent smallint NOT NULL DEFAULT 0 CHECK (progress_percent BETWEEN 0 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX goals_user_status_idx ON public.goals (user_id, status);
CREATE INDEX goals_entry_id_idx ON public.goals (entry_id);

CREATE OR REPLACE TRIGGER set_goals_updated_at
  BEFORE UPDATE ON public.goals
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.milestones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  goal_id uuid REFERENCES public.goals (id) ON DELETE SET NULL,
  entry_id uuid REFERENCES public.timeline_entries (id) ON DELETE SET NULL,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 240),
  target_date date,
  achieved_at timestamptz,
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'achieved', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX milestones_user_id_idx ON public.milestones (user_id);
CREATE INDEX milestones_goal_id_idx ON public.milestones (goal_id);
CREATE INDEX milestones_entry_id_idx ON public.milestones (entry_id);

CREATE OR REPLACE TRIGGER set_milestones_updated_at
  BEFORE UPDATE ON public.milestones
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 10. AI Contextual Suggestions (strict approval tracking)
CREATE TABLE public.ai_suggestions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  suggestion_type text NOT NULL DEFAULT 'contextual_reminder',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'dismissed')),
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 240),
  rationale text NOT NULL DEFAULT '',
  suggested_at timestamptz NOT NULL,
  source_entry_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  approved_at timestamptz,
  dismissed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ai_suggestions_user_status_idx ON public.ai_suggestions (user_id, status);

CREATE OR REPLACE TRIGGER set_ai_suggestions_updated_at
  BEFORE UPDATE ON public.ai_suggestions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 11. Explicit Grants (deny anon, allow authenticated under RLS) & Strict RLS
DO $$
DECLARE
  tbl text;
  tables text[] := ARRAY[
    'timeline_entries',
    'entry_attachments',
    'entry_tags',
    'entry_tag_assignments',
    'reminders',
    'reminder_logs',
    'notifications',
    'notification_subscriptions',
    'daily_reflections',
    'goals',
    'milestones',
    'ai_suggestions'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables LOOP
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', tbl);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', tbl);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);

    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id)',
      tbl || '_select_own', tbl
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id)',
      tbl || '_insert_own', tbl
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id)',
      tbl || '_update_own', tbl
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id)',
      tbl || '_delete_own', tbl
    );
  END LOOP;
END
$$;

-- 12. Private Supabase Storage Bucket for Personal Media (Photos & Original Voice Audio)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'lifelog-media',
  'lifelog-media',
  false,
  26214400,
  ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/heic',
    'image/heif',
    'audio/webm',
    'audio/mp4',
    'audio/m4a',
    'audio/x-m4a',
    'audio/mpeg',
    'audio/ogg',
    'audio/wav'
  ]
)
ON CONFLICT (id) DO NOTHING;

-- Storage RLS Policies (INSERT + SELECT + UPDATE required for upsert + DELETE for cleanup)
CREATE POLICY "lifelog_media_select_own"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'lifelog-media'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "lifelog_media_insert_own"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'lifelog-media'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "lifelog_media_update_own"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'lifelog-media'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'lifelog-media'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "lifelog_media_delete_own"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'lifelog-media'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );
