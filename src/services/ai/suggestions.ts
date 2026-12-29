import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { AiServiceError } from '@/services/ai/provider';
import type { Database, Json } from '@/types/database';

/**
 * Explicit allowlist of executable AI suggestion actions.
 * AI can NEVER execute arbitrary SQL or destructive mutations.
 */
export const ALLOWED_AI_ACTION_TYPES = [
  'create_reminder',
  'create_timeline_entry',
  'add_tags',
  'link_goal',
  'create_milestone',
  'link_related_memory',
  'reflection_prompt',
] as const;

export type AllowedAiActionType = (typeof ALLOWED_AI_ACTION_TYPES)[number];

const createReminderPayloadSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(1000).optional().default(''),
  scheduledAt: z.string().datetime().optional(),
  entryId: z.string().uuid().nullable().optional(),
  timezone: z.string().trim().min(1).max(100).optional(),
});

const createTimelineEntryPayloadSchema = z.object({
  type: z.enum(['memory', 'activity', 'event', 'goal', 'reflection', 'milestone']).default('activity'),
  title: z.string().trim().min(1).max(240),
  content: z.string().trim().max(4000).optional().default(''),
  startAt: z.string().datetime().optional(),
  timezone: z.string().trim().min(1).max(100).optional(),
});

const addTagsPayloadSchema = z.object({
  entryId: z.string().uuid(),
  tags: z.array(z.string().trim().min(1).max(50)).min(1).max(8),
});

const linkGoalPayloadSchema = z.object({
  goalId: z.string().uuid(),
  entryId: z.string().uuid(),
  note: z.string().trim().max(400).optional(),
});

const createMilestonePayloadSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(1000).optional().default(''),
  goalId: z.string().uuid().nullable().optional(),
  achievedAt: z.string().datetime().nullable().optional(),
});

const linkRelatedMemoryPayloadSchema = z.object({
  sourceEntryId: z.string().uuid(),
  targetEntryId: z.string().uuid(),
  note: z.string().trim().max(400).optional(),
});

const reflectionPromptPayloadSchema = z.object({
  prompt: z.string().trim().min(1).max(600),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export interface CreatePendingSuggestionInput {
  suggestionType: string;
  actionType: AllowedAiActionType;
  title: string;
  rationale: string;
  suggestedAt?: string | null;
  sourceEntryIds?: string[];
  sourceReferences?: Array<{
    sourceId: string;
    sourceType: string;
    title: string;
    date: string;
  }>;
  proposedPayload: Record<string, unknown>;
  expiresAt?: string | null;
}

export async function createPendingAiSuggestion(
  supabase: SupabaseClient<Database>,
  userId: string,
  input: CreatePendingSuggestionInput
): Promise<{ id: string }> {
  const { data, error } = await supabase
    .from('ai_suggestions')
    .insert({
      user_id: userId,
      suggestion_type: input.suggestionType,
      action_type: input.actionType,
      status: 'pending',
      execution_status: 'pending',
      title: input.title.trim().slice(0, 200),
      rationale: input.rationale.trim().slice(0, 800),
      suggested_at: input.suggestedAt ?? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      source_entry_ids: input.sourceEntryIds ?? [],
      source_references: (input.sourceReferences ?? []) as unknown as NonNullable<Json>,
      proposed_payload: input.proposedPayload as unknown as NonNullable<Json>,
      expires_at: input.expiresAt ?? new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
    })
    .select('id')
    .single();

  if (error || !data) {
    throw new AiServiceError('AI_PROVIDER_ERROR', 'Could not persist AI suggestion.', {
      httpStatus: 500,
    });
  }

  return { id: data.id };
}

export const suggestionDecisionRequestSchema = z.object({
  decision: z.enum(['approve', 'reject']),
});

export interface SuggestionDecisionResult {
  suggestionId: string;
  decision: 'approve' | 'reject';
  executionStatus: 'applied' | 'rejected' | 'failed';
  actionType: string;
  appliedResult: Record<string, unknown> | null;
  error?: string;
}

/**
 * Executes an explicit user approval or rejection for a pending AI suggestion.
 * - Uses atomic `claim_ai_suggestion_for_execution` RPC to prevent duplicate execution.
 * - Validates ownership strictly via RLS.
 * - Dispatches ONLY through the explicit allowlist of safe actions.
 */
export async function decideAiSuggestion(
  supabase: SupabaseClient<Database>,
  userId: string,
  suggestionId: string,
  rawDecision: 'approve' | 'reject'
): Promise<SuggestionDecisionResult> {
  const decision = z.enum(['approve', 'reject']).parse(rawDecision);

  if (decision === 'reject') {
    const { data: updated, error } = await supabase
      .from('ai_suggestions')
      .update({
        status: 'dismissed',
        execution_status: 'rejected',
        dismissed_at: new Date().toISOString(),
      })
      .eq('id', suggestionId)
      .eq('user_id', userId)
      .eq('execution_status', 'pending')
      .select('id, action_type')
      .maybeSingle();

    if (error) {
      throw new AiServiceError('AI_PROVIDER_ERROR', 'Failed to reject AI suggestion.', {
        httpStatus: 500,
      });
    }

    if (!updated) {
      throw new AiServiceError(
        'AI_INVALID_OUTPUT',
        'Suggestion was not found or has already been processed.',
        { httpStatus: 409 }
      );
    }

    return {
      suggestionId: updated.id,
      decision: 'reject',
      executionStatus: 'rejected',
      actionType: updated.action_type,
      appliedResult: null,
    };
  }

  // Atomic claim prevents double execution on concurrent approvals
  const { data: claimedRows, error: claimError } = await supabase.rpc(
    'claim_ai_suggestion_for_execution',
    { p_suggestion_id: suggestionId }
  );

  if (claimError) {
    throw new AiServiceError('AI_PROVIDER_ERROR', 'Failed to claim AI suggestion.', {
      httpStatus: 500,
    });
  }

  const claimed = claimedRows?.[0];
  if (!claimed) {
    throw new AiServiceError(
      'AI_INVALID_OUTPUT',
      'Suggestion is not eligible for approval (already processed, expired, or unauthorized).',
      { httpStatus: 409 }
    );
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('timezone')
    .eq('user_id', userId)
    .maybeSingle();
  const userTimezone = profile?.timezone || 'UTC';

  const rawPayload =
    claimed.proposed_payload && typeof claimed.proposed_payload === 'object'
      ? (claimed.proposed_payload as Record<string, unknown>)
      : {};

  try {
    let appliedResult: Record<string, unknown>;

    switch (claimed.action_type as AllowedAiActionType) {
      case 'create_reminder': {
        const payload = createReminderPayloadSchema.parse({
          title: rawPayload.title ?? claimed.title,
          description: rawPayload.description ?? claimed.rationale,
          scheduledAt: rawPayload.scheduledAt ?? claimed.suggested_at ?? undefined,
          entryId: rawPayload.entryId ?? claimed.source_entry_ids?.[0] ?? null,
          timezone: rawPayload.timezone ?? userTimezone,
        });
        const scheduledAt =
          payload.scheduledAt ?? new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

        const { data: reminder, error } = await supabase
          .from('reminders')
          .insert({
            user_id: userId,
            entry_id: payload.entryId ?? null,
            title: payload.title,
            description: payload.description,
            scheduled_at: scheduledAt,
            next_execution_at: scheduledAt,
            timezone: payload.timezone ?? userTimezone,
            recurrence_rule: 'none',
            status: 'scheduled',
            source: 'ai_approved',
          })
          .select('id, title, scheduled_at')
          .single();

        if (error || !reminder) {
          throw new Error('Failed to create approved reminder.');
        }
        appliedResult = { kind: 'reminder', reminderId: reminder.id, scheduledAt: reminder.scheduled_at };
        break;
      }

      case 'create_timeline_entry': {
        const payload = createTimelineEntryPayloadSchema.parse({
          type: rawPayload.type ?? 'activity',
          title: rawPayload.title ?? claimed.title,
          content: rawPayload.content ?? claimed.rationale,
          startAt: rawPayload.startAt ?? claimed.suggested_at ?? undefined,
          timezone: rawPayload.timezone ?? userTimezone,
        });
        const startAt = payload.startAt ?? new Date().toISOString();

        const { data: entry, error } = await supabase
          .from('timeline_entries')
          .insert({
            user_id: userId,
            type: payload.type,
            title: payload.title,
            content: payload.content,
            status: 'planned',
            start_at: startAt,
            timezone: payload.timezone ?? userTimezone,
          })
          .select('id, title, type')
          .single();

        if (error || !entry) {
          throw new Error('Failed to create approved timeline entry.');
        }
        appliedResult = { kind: 'timeline_entry', entryId: entry.id, type: entry.type };
        break;
      }

      case 'add_tags': {
        const payload = addTagsPayloadSchema.parse(rawPayload);
        // Verify entry ownership explicitly
        const { data: ownedEntry } = await supabase
          .from('timeline_entries')
          .select('id')
          .eq('id', payload.entryId)
          .eq('user_id', userId)
          .is('deleted_at', null)
          .maybeSingle();

        if (!ownedEntry) {
          throw new Error('Target timeline entry not found.');
        }

        const attachedTags: string[] = [];
        for (const rawTag of payload.tags) {
          const cleanName = rawTag.replace(/^#+/, '').trim();
          const normalized = cleanName.toLowerCase();
          if (!normalized) continue;

          const { data: tagRow, error: tagErr } = await supabase
            .from('entry_tags')
            .upsert(
              { user_id: userId, name: cleanName, normalized_name: normalized },
              { onConflict: 'user_id,normalized_name' }
            )
            .select('id, name')
            .single();

          if (tagErr || !tagRow) continue;

          await supabase.from('entry_tag_assignments').upsert(
            {
              user_id: userId,
              entry_id: ownedEntry.id,
              tag_id: tagRow.id,
            },
            { onConflict: 'entry_id,tag_id' }
          );
          attachedTags.push(tagRow.name);
        }
        appliedResult = { kind: 'tags_added', entryId: ownedEntry.id, tags: attachedTags };
        break;
      }

      case 'create_milestone': {
        const payload = createMilestonePayloadSchema.parse({
          title: rawPayload.title ?? claimed.title,
          description: rawPayload.description ?? claimed.rationale,
          goalId: rawPayload.goalId ?? null,
          achievedAt: rawPayload.achievedAt ?? null,
        });

        const { data: milestone, error } = await supabase
          .from('milestones')
          .insert({
            user_id: userId,
            goal_id: payload.goalId ?? null,
            title: payload.title,
            status: payload.achievedAt ? 'achieved' : 'upcoming',
            achieved_at: payload.achievedAt ?? null,
          })
          .select('id, title, goal_id')
          .single();

        if (error || !milestone) {
          throw new Error('Failed to create approved milestone.');
        }
        appliedResult = { kind: 'milestone', milestoneId: milestone.id, goalId: milestone.goal_id };
        break;
      }

      case 'link_goal': {
        const payload = linkGoalPayloadSchema.parse(rawPayload);
        const [goalRes, entryRes] = await Promise.all([
          supabase.from('goals').select('id, title').eq('id', payload.goalId).eq('user_id', userId).maybeSingle(),
          supabase.from('timeline_entries').select('id').eq('id', payload.entryId).eq('user_id', userId).maybeSingle(),
        ]);

        if (!goalRes.data || !entryRes.data) {
          throw new Error('Goal or timeline entry not found for linking.');
        }

        const { data: milestone, error } = await supabase
          .from('milestones')
          .insert({
            user_id: userId,
            goal_id: goalRes.data.id,
            entry_id: entryRes.data.id,
            title: `Linked milestone: ${claimed.title}`.slice(0, 200),
            status: 'upcoming',
          })
          .select('id')
          .single();

        if (error || !milestone) {
          throw new Error('Failed to link entry to goal.');
        }
        appliedResult = { kind: 'goal_linked', goalId: goalRes.data.id, entryId: entryRes.data.id, milestoneId: milestone.id };
        break;
      }

      case 'link_related_memory': {
        const payload = linkRelatedMemoryPayloadSchema.parse(rawPayload);
        appliedResult = {
          kind: 'related_memory_acknowledged',
          sourceEntryId: payload.sourceEntryId,
          targetEntryId: payload.targetEntryId,
          note: payload.note ?? claimed.rationale,
        };
        break;
      }

      case 'reflection_prompt': {
        const payload = reflectionPromptPayloadSchema.parse({
          prompt: rawPayload.prompt ?? claimed.title,
          date: rawPayload.date,
        });
        appliedResult = {
          kind: 'reflection_prompt_accepted',
          prompt: payload.prompt,
          date: payload.date ?? new Date().toISOString().slice(0, 10),
        };
        break;
      }

      default:
        throw new Error(`Disallowed action type: ${claimed.action_type}`);
    }

    await supabase
      .from('ai_suggestions')
      .update({
        execution_status: 'applied',
        applied_at: new Date().toISOString(),
        applied_result: appliedResult as unknown as Json,
        execution_error: null,
      })
      .eq('id', claimed.id)
      .eq('user_id', userId);

    return {
      suggestionId: claimed.id,
      decision: 'approve',
      executionStatus: 'applied',
      actionType: claimed.action_type,
      appliedResult,
    };
  } catch (error) {
    const safeErrorMessage =
      error instanceof Error ? error.message.slice(0, 240) : 'Suggestion action execution failed.';

    await supabase
      .from('ai_suggestions')
      .update({
        execution_status: 'failed',
        execution_error: safeErrorMessage,
      })
      .eq('id', claimed.id)
      .eq('user_id', userId);

    return {
      suggestionId: claimed.id,
      decision: 'approve',
      executionStatus: 'failed',
      actionType: claimed.action_type,
      appliedResult: null,
      error: safeErrorMessage,
    };
  }
}
