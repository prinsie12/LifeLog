export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      admin_audit_logs: {
        Row: {
          action: string
          admin_user_id: string
          created_at: string
          id: string
          metadata: NonNullable<Json>
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_user_id: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          target_user_id?: string | null
        }
        Update: {
          action?: string
          admin_user_id?: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          target_user_id?: string | null
        }
        Relationships: []
      }
      ai_embeddings: {
        Row: {
          content_hash: string
          created_at: string
          embedding: string | null
          embedding_dimensions: number
          embedding_model: string
          id: string
          last_error: string | null
          retry_count: number
          status: string
          timeline_entry_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content_hash: string
          created_at?: string
          embedding?: string | null
          embedding_dimensions?: number
          embedding_model: string
          id?: string
          last_error?: string | null
          retry_count?: number
          status?: string
          timeline_entry_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          content_hash?: string
          created_at?: string
          embedding?: string | null
          embedding_dimensions?: number
          embedding_model?: string
          id?: string
          last_error?: string | null
          retry_count?: number
          status?: string
          timeline_entry_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_embeddings_timeline_entry_id_fkey"
            columns: ["timeline_entry_id"]
            isOneToOne: true
            referencedRelation: "timeline_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_related_dismissals: {
        Row: {
          created_at: string
          id: string
          source_entry_id: string
          target_entry_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          source_entry_id: string
          target_entry_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          source_entry_id?: string
          target_entry_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_related_dismissals_source_entry_id_fkey"
            columns: ["source_entry_id"]
            isOneToOne: false
            referencedRelation: "timeline_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_related_dismissals_target_entry_id_fkey"
            columns: ["target_entry_id"]
            isOneToOne: false
            referencedRelation: "timeline_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_suggestions: {
        Row: {
          action_type: string
          applied_at: string | null
          applied_result: Json | null
          approved_at: string | null
          created_at: string
          dismissed_at: string | null
          execution_error: string | null
          execution_status: string
          expires_at: string | null
          id: string
          proposed_payload: NonNullable<Json>
          rationale: string
          source_entry_ids: string[]
          source_references: NonNullable<Json>
          status: string
          suggested_at: string
          suggestion_type: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_type?: string
          applied_at?: string | null
          applied_result?: Json | null
          approved_at?: string | null
          created_at?: string
          dismissed_at?: string | null
          execution_error?: string | null
          execution_status?: string
          expires_at?: string | null
          id?: string
          proposed_payload?: NonNullable<Json>
          rationale?: string
          source_entry_ids?: string[]
          source_references?: NonNullable<Json>
          status?: string
          suggested_at: string
          suggestion_type?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          action_type?: string
          applied_at?: string | null
          applied_result?: Json | null
          approved_at?: string | null
          created_at?: string
          dismissed_at?: string | null
          execution_error?: string | null
          execution_status?: string
          expires_at?: string | null
          id?: string
          proposed_payload?: NonNullable<Json>
          rationale?: string
          source_entry_ids?: string[]
          source_references?: NonNullable<Json>
          status?: string
          suggested_at?: string
          suggestion_type?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_summary_cache: {
        Row: {
          created_at: string
          id: string
          model: string
          payload: NonNullable<Json>
          period_end: string
          period_start: string
          period_type: string
          source_fingerprint: string
          timezone: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          model: string
          payload: NonNullable<Json>
          period_end: string
          period_start: string
          period_type: string
          source_fingerprint: string
          timezone: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          model?: string
          payload?: NonNullable<Json>
          period_end?: string
          period_start?: string
          period_type?: string
          source_fingerprint?: string
          timezone?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_usage_logs: {
        Row: {
          completion_tokens: number
          created_at: string
          error_code: string | null
          id: string
          latency_ms: number
          model: string
          operation: string
          prompt_tokens: number
          provider: string
          status: string
          total_tokens: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completion_tokens?: number
          created_at?: string
          error_code?: string | null
          id?: string
          latency_ms?: number
          model: string
          operation: string
          prompt_tokens?: number
          provider: string
          status: string
          total_tokens?: number
          user_id: string
        }
        Update: {
          completion_tokens?: number
          created_at?: string
          error_code?: string | null
          id?: string
          latency_ms?: number
          model?: string
          operation?: string
          prompt_tokens?: number
          provider?: string
          status?: string
          total_tokens?: number
          user_id?: string
        }
        Relationships: []
      }
      daily_reflections: {
        Row: {
          created_at: string
          entry_id: string | null
          id: string
          mood_score: number | null
          reflection_date: string
          responses: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entry_id?: string | null
          id?: string
          mood_score?: number | null
          reflection_date: string
          responses?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          entry_id?: string | null
          id?: string
          mood_score?: number | null
          reflection_date?: string
          responses?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_reflections_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "timeline_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      entry_attachments: {
        Row: {
          byte_size: number
          created_at: string
          duration_seconds: number | null
          entry_id: string
          file_name: string
          id: string
          kind: string
          metadata: NonNullable<Json>
          mime_type: string
          storage_path: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          byte_size?: number
          created_at?: string
          duration_seconds?: number | null
          entry_id: string
          file_name: string
          id?: string
          kind: string
          metadata?: NonNullable<Json>
          mime_type: string
          storage_path: string
          updated_at?: string
          user_id: string
        }
        Update: {
          byte_size?: number
          created_at?: string
          duration_seconds?: number | null
          entry_id?: string
          file_name?: string
          id?: string
          kind?: string
          metadata?: NonNullable<Json>
          mime_type?: string
          storage_path?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "entry_attachments_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "timeline_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      entry_tag_assignments: {
        Row: {
          created_at: string
          entry_id: string
          id: string
          tag_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entry_id: string
          id?: string
          tag_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          entry_id?: string
          id?: string
          tag_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "entry_tag_assignments_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "timeline_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entry_tag_assignments_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "entry_tags"
            referencedColumns: ["id"]
          },
        ]
      }
      entry_tags: {
        Row: {
          created_at: string
          id: string
          name: string
          normalized_name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          normalized_name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          normalized_name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      goals: {
        Row: {
          created_at: string
          description: string
          entry_id: string | null
          id: string
          progress_percent: number
          status: string
          target_date: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          entry_id?: string | null
          id?: string
          progress_percent?: number
          status?: string
          target_date?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string
          entry_id?: string | null
          id?: string
          progress_percent?: number
          status?: string
          target_date?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "goals_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "timeline_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      milestones: {
        Row: {
          achieved_at: string | null
          created_at: string
          entry_id: string | null
          goal_id: string | null
          id: string
          status: string
          target_date: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          achieved_at?: string | null
          created_at?: string
          entry_id?: string | null
          goal_id?: string | null
          id?: string
          status?: string
          target_date?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          achieved_at?: string | null
          created_at?: string
          entry_id?: string | null
          goal_id?: string | null
          id?: string
          status?: string
          target_date?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "milestones_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "timeline_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "milestones_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_subscriptions: {
        Row: {
          channel: string
          created_at: string
          device_label: string | null
          endpoint: string
          expiration_time: string | null
          failure_count: number
          id: string
          is_active: boolean
          keys: NonNullable<Json>
          last_error: string | null
          last_used_at: string | null
          revoked_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          created_at?: string
          device_label?: string | null
          endpoint: string
          expiration_time?: string | null
          failure_count?: number
          id?: string
          is_active?: boolean
          keys?: NonNullable<Json>
          last_error?: string | null
          last_used_at?: string | null
          revoked_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          channel?: string
          created_at?: string
          device_label?: string | null
          endpoint?: string
          expiration_time?: string | null
          failure_count?: number
          id?: string
          is_active?: boolean
          keys?: NonNullable<Json>
          last_error?: string | null
          last_used_at?: string | null
          revoked_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          action_url: string | null
          body: string
          created_at: string
          dismissed_at: string | null
          entry_id: string | null
          id: string
          occurrence_key: string | null
          read_at: string | null
          reminder_id: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_url?: string | null
          body?: string
          created_at?: string
          dismissed_at?: string | null
          entry_id?: string | null
          id?: string
          occurrence_key?: string | null
          read_at?: string | null
          reminder_id?: string | null
          title: string
          user_id: string
        }
        Update: {
          action_url?: string | null
          body?: string
          created_at?: string
          dismissed_at?: string | null
          entry_id?: string | null
          id?: string
          occurrence_key?: string | null
          read_at?: string | null
          reminder_id?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "timeline_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_reminder_id_fkey"
            columns: ["reminder_id"]
            isOneToOne: false
            referencedRelation: "reminders"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_storage_path: string | null
          created_at: string
          display_name: string
          id: string
          onboarding_completed_at: string | null
          timezone: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_storage_path?: string | null
          created_at?: string
          display_name: string
          id?: string
          onboarding_completed_at?: string | null
          timezone?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_storage_path?: string | null
          created_at?: string
          display_name?: string
          id?: string
          onboarding_completed_at?: string | null
          timezone?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      pulse_scheduler_runs: {
        Row: {
          claimed_count: number
          deferred_count: number
          error_message: string | null
          failed_count: number
          finished_at: string | null
          id: string
          processed_count: number
          retried_count: number
          started_at: string
          status: string
          trigger_source: string
          worker_token: string
        }
        ComputedFields: never
        Insert: {
          claimed_count?: number
          deferred_count?: number
          error_message?: string | null
          failed_count?: number
          finished_at?: string | null
          id?: string
          processed_count?: number
          retried_count?: number
          started_at?: string
          status?: string
          trigger_source: string
          worker_token: string
        }
        Update: {
          claimed_count?: number
          deferred_count?: number
          error_message?: string | null
          failed_count?: number
          finished_at?: string | null
          id?: string
          processed_count?: number
          retried_count?: number
          started_at?: string
          status?: string
          trigger_source?: string
          worker_token?: string
        }
        Relationships: []
      }
      reminder_logs: {
        Row: {
          attempt_count: number
          channel: string
          created_at: string
          delivered_at: string
          delivery_outcome: string
          delivery_status: string
          error_message: string | null
          id: string
          occurrence_key: string | null
          provider_status_code: number | null
          reminder_id: string
          scheduled_for: string
          subscription_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempt_count?: number
          channel: string
          created_at?: string
          delivered_at?: string
          delivery_outcome?: string
          delivery_status: string
          error_message?: string | null
          id?: string
          occurrence_key?: string | null
          provider_status_code?: number | null
          reminder_id: string
          scheduled_for: string
          subscription_id?: string | null
          user_id: string
        }
        Update: {
          attempt_count?: number
          channel?: string
          created_at?: string
          delivered_at?: string
          delivery_outcome?: string
          delivery_status?: string
          error_message?: string | null
          id?: string
          occurrence_key?: string | null
          provider_status_code?: number | null
          reminder_id?: string
          scheduled_for?: string
          subscription_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminder_logs_reminder_id_fkey"
            columns: ["reminder_id"]
            isOneToOne: false
            referencedRelation: "reminders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminder_logs_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "notification_subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      reminders: {
        Row: {
          active_occurrence_at: string | null
          alert_duration_seconds: number
          alert_repeat_count: number
          alert_sound: string
          attempt_count: number
          claim_expires_at: string | null
          claim_token: string | null
          claimed_at: string | null
          created_at: string
          custom_sound_path: string | null
          deferred_until: string | null
          description: string
          device_notification_id: string | null
          entry_id: string | null
          id: string
          last_attempt_at: string | null
          last_error: string | null
          last_processed_at: string | null
          max_attempts: number
          next_attempt_at: string | null
          next_execution_at: string | null
          processing_state: string
          recurrence_rule: string | null
          scheduled_at: string
          snoozed_until: string | null
          source: string
          status: string
          timezone: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active_occurrence_at?: string | null
          alert_duration_seconds?: number
          alert_repeat_count?: number
          alert_sound?: string
          attempt_count?: number
          claim_expires_at?: string | null
          claim_token?: string | null
          claimed_at?: string | null
          created_at?: string
          custom_sound_path?: string | null
          deferred_until?: string | null
          description?: string
          device_notification_id?: string | null
          entry_id?: string | null
          id?: string
          last_attempt_at?: string | null
          last_error?: string | null
          last_processed_at?: string | null
          max_attempts?: number
          next_attempt_at?: string | null
          next_execution_at?: string | null
          processing_state?: string
          recurrence_rule?: string | null
          scheduled_at: string
          snoozed_until?: string | null
          source?: string
          status?: string
          timezone?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          active_occurrence_at?: string | null
          alert_duration_seconds?: number
          alert_repeat_count?: number
          alert_sound?: string
          attempt_count?: number
          claim_expires_at?: string | null
          claim_token?: string | null
          claimed_at?: string | null
          created_at?: string
          custom_sound_path?: string | null
          deferred_until?: string | null
          description?: string
          device_notification_id?: string | null
          entry_id?: string | null
          id?: string
          last_attempt_at?: string | null
          last_error?: string | null
          last_processed_at?: string | null
          max_attempts?: number
          next_attempt_at?: string | null
          next_execution_at?: string | null
          processing_state?: string
          recurrence_rule?: string | null
          scheduled_at?: string
          snoozed_until?: string | null
          source?: string
          status?: string
          timezone?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminders_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "timeline_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      system_settings: {
        Row: {
          ai_daily_limit_default: number
          ai_global_enabled: boolean
          id: string
          maintenance_mode: boolean
          signups_enabled: boolean
          updated_at: string
          updated_by: string | null
          voice_reminders_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          ai_daily_limit_default?: number
          ai_global_enabled?: boolean
          id?: string
          maintenance_mode?: boolean
          signups_enabled?: boolean
          updated_at?: string
          updated_by?: string | null
          voice_reminders_enabled?: boolean
        }
        Update: {
          ai_daily_limit_default?: number
          ai_global_enabled?: boolean
          id?: string
          maintenance_mode?: boolean
          signups_enabled?: boolean
          updated_at?: string
          updated_by?: string | null
          voice_reminders_enabled?: boolean
        }
        Relationships: []
      }
      timeline_entries: {
        Row: {
          archived_at: string | null
          collection: string | null
          content: string
          created_at: string
          deleted_at: string | null
          end_at: string | null
          hidden_from_on_this_day: boolean
          id: string
          is_all_day: boolean
          is_draft: boolean
          search_vector: unknown
          start_at: string
          status: string
          timezone: string
          title: string
          type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          collection?: string | null
          content?: string
          created_at?: string
          deleted_at?: string | null
          end_at?: string | null
          hidden_from_on_this_day?: boolean
          id?: string
          is_all_day?: boolean
          is_draft?: boolean
          search_vector?: never
          start_at: string
          status?: string
          timezone?: string
          title: string
          type: string
          updated_at?: string
          user_id: string
        }
        Update: {
          archived_at?: string | null
          collection?: string | null
          content?: string
          created_at?: string
          deleted_at?: string | null
          end_at?: string | null
          hidden_from_on_this_day?: boolean
          id?: string
          is_all_day?: boolean
          is_draft?: boolean
          search_vector?: never
          start_at?: string
          status?: string
          timezone?: string
          title?: string
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_settings: {
        Row: {
          ai_enabled: boolean
          audio_transcription_consent: boolean
          created_at: string
          id: string
          in_app_notifications_enabled: boolean
          preferences: NonNullable<Json>
          quiet_hours_end: string | null
          quiet_hours_start: string | null
          theme: string
          updated_at: string
          user_id: string
          web_push_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          ai_enabled?: boolean
          audio_transcription_consent?: boolean
          created_at?: string
          id?: string
          in_app_notifications_enabled?: boolean
          preferences?: NonNullable<Json>
          quiet_hours_end?: string | null
          quiet_hours_start?: string | null
          theme?: string
          updated_at?: string
          user_id: string
          web_push_enabled?: boolean
        }
        Update: {
          ai_enabled?: boolean
          audio_transcription_consent?: boolean
          created_at?: string
          id?: string
          in_app_notifications_enabled?: boolean
          preferences?: NonNullable<Json>
          quiet_hours_end?: string | null
          quiet_hours_start?: string | null
          theme?: string
          updated_at?: string
          user_id?: string
          web_push_enabled?: boolean
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      claim_ai_suggestion_for_execution: {
        Args: { p_suggestion_id: string }
        Returns: {
          action_type: string
          execution_status: string
          id: string
          proposed_payload: Json
          rationale: string
          source_entry_ids: string[]
          source_references: Json
          suggested_at: string
          suggestion_type: string
          title: string
          user_id: string
        }[]
      }
      claim_due_reminders: {
        Args: {
          p_batch_size?: number
          p_lease_seconds?: number
          p_now?: string
        }
        Returns: {
          active_occurrence_at: string
          attempt_count: number
          claim_expires_at: string
          claim_token: string
          deferred_until: string
          description: string
          entry_id: string
          in_app_notifications_enabled: boolean
          max_attempts: number
          next_execution_at: string
          profile_timezone: string
          quiet_hours_end: string
          quiet_hours_start: string
          recurrence_rule: string
          reminder_id: string
          reminder_timezone: string
          scheduled_at: string
          source: string
          status: string
          title: string
          user_id: string
          web_push_enabled: boolean
        }[]
      }
      complete_claimed_reminder: {
        Args: {
          p_action_url?: string
          p_claim_token: string
          p_create_in_app?: boolean
          p_next_execution_at: string | null
          p_notification_body: string
          p_notification_title: string
          p_occurrence_at: string
          p_occurrence_key: string
          p_processed_at?: string
          p_reminder_id: string
        }
        Returns: {
          applied: boolean
          notification_created: boolean
          notification_id: string
        }[]
      }
      complete_user_onboarding: {
        Args: {
          p_display_name: string
          p_in_app_notifications_enabled: boolean
          p_quiet_hours_end: string | null
          p_quiet_hours_start: string | null
          p_theme: string
          p_timezone: string
          p_web_push_enabled: boolean
        }
        Returns: undefined
      }
      defer_claimed_reminder: {
        Args: {
          p_claim_token: string
          p_deferred_until: string
          p_now?: string
          p_occurrence_at: string
          p_occurrence_key: string
          p_reason?: string
          p_reminder_id: string
        }
        Returns: boolean
      }
      fail_claimed_reminder: {
        Args: {
          p_channel: string
          p_claim_token: string
          p_error_message: string
          p_is_permanent?: boolean
          p_now?: string
          p_occurrence_at: string
          p_occurrence_key: string
          p_provider_status_code?: number
          p_reminder_id: string
          p_retry_after_seconds?: number
          p_subscription_id?: string
        }
        Returns: {
          applied: boolean
          attempt_count: number
          dead_lettered: boolean
          next_attempt_at: string
        }[]
      }
      hybrid_search_memories: {
        Args: {
          p_end_at?: string | null
          p_exclude_entry_id?: string | null
          p_include_archived?: boolean
          p_limit?: number
          p_query?: string
          p_query_embedding?: string | null
          p_start_at?: string | null
          p_tags?: string[] | null
        }
        Returns: {
          entry_id: string
          fts_rank: number
          hybrid_score: number
          semantic_similarity: number
        }[]
      }
      record_push_delivery_result: {
        Args: {
          p_attempt_count?: number
          p_error_message?: string
          p_now?: string
          p_occurrence_at: string
          p_occurrence_key: string
          p_outcome: string
          p_provider_status_code?: number
          p_reminder_id: string
          p_subscription_id: string
          p_user_id: string
        }
        Returns: undefined
      }
      save_daily_reflection: {
        Args: {
          p_content: string
          p_entry_id: string
          p_mood_score?: number | null
          p_reflection_date: string
          p_reflection_id: string
          p_responses: Json
          p_start_at: string
          p_tags?: string[] | null
          p_timezone: string
          p_title: string
        }
        Returns: {
          entry_id: string
          reflection_id: string
        }[]
      }
      search_timeline_entries: {
        Args: { p_limit?: number; p_query: string }
        Returns: {
          entry_id: string
          rank: number
        }[]
      }
      verify_pulse_worker_token: { Args: { p_token: string }; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
