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
      ai_suggestions: {
        Row: {
          approved_at: string | null
          created_at: string
          dismissed_at: string | null
          id: string
          rationale: string
          source_entry_ids: string[]
          status: string
          suggested_at: string
          suggestion_type: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          created_at?: string
          dismissed_at?: string | null
          id?: string
          rationale?: string
          source_entry_ids?: string[]
          status?: string
          suggested_at: string
          suggestion_type?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          approved_at?: string | null
          created_at?: string
          dismissed_at?: string | null
          id?: string
          rationale?: string
          source_entry_ids?: string[]
          status?: string
          suggested_at?: string
          suggestion_type?: string
          title?: string
          updated_at?: string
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
          id: string
          is_active: boolean
          keys: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          created_at?: string
          device_label?: string | null
          endpoint: string
          id?: string
          is_active?: boolean
          keys?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          channel?: string
          created_at?: string
          device_label?: string | null
          endpoint?: string
          id?: string
          is_active?: boolean
          keys?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          dismissed_at: string | null
          entry_id: string | null
          id: string
          read_at: string | null
          reminder_id: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          dismissed_at?: string | null
          entry_id?: string | null
          id?: string
          read_at?: string | null
          reminder_id?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          dismissed_at?: string | null
          entry_id?: string | null
          id?: string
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
      reminder_logs: {
        Row: {
          channel: string
          created_at: string
          delivered_at: string
          delivery_status: string
          error_message: string | null
          id: string
          reminder_id: string
          scheduled_for: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          created_at?: string
          delivered_at?: string
          delivery_status: string
          error_message?: string | null
          id?: string
          reminder_id: string
          scheduled_for: string
          user_id: string
        }
        Update: {
          channel?: string
          created_at?: string
          delivered_at?: string
          delivery_status?: string
          error_message?: string | null
          id?: string
          reminder_id?: string
          scheduled_for?: string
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
        ]
      }
      reminders: {
        Row: {
          created_at: string
          description: string
          device_notification_id: string | null
          entry_id: string | null
          id: string
          next_execution_at: string | null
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
          created_at?: string
          description?: string
          device_notification_id?: string | null
          entry_id?: string | null
          id?: string
          next_execution_at?: string | null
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
          created_at?: string
          description?: string
          device_notification_id?: string | null
          entry_id?: string | null
          id?: string
          next_execution_at?: string | null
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
      search_timeline_entries: {
        Args: {
          p_limit?: number
          p_query: string
        }
        Returns: {
          entry_id: string
          rank: number
        }[]
      }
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

