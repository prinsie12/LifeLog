import 'server-only';
import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  AiServiceError,
  EMBEDDING_VECTOR_DIMENSIONS,
  type AiProvider,
} from '@/services/ai/provider';
import { safeRecordAiUsage } from '@/services/ai/guard';
import type { Database } from '@/types/database';

export const MAX_EMBEDDING_SYNC_BATCH = 25;
const EMBEDDING_PROVIDER_CHUNK = 10;
const MAX_EMBEDDING_DOCUMENT_CHARS = 2400;

export interface EmbeddableEntry {
  id: string;
  type: string;
  title: string;
  content: string;
  collection: string | null;
  start_at: string;
  tags: string[];
}

export interface EmbeddingSyncResult {
  processed: number;
  embedded: number;
  skippedUnchanged: number;
  failed: number;
  cleanedDeleted: number;
  model: string | null;
}

/**
 * Builds canonical text for semantic embedding from user-authored text fields only.
 * Explicitly excludes raw audio/image binary content so voice/photo media is never
 * processed without dedicated transcription/extraction consent.
 */
export function buildEntryEmbeddingDocument(entry: EmbeddableEntry): string {
  const parts = [
    `Type: ${entry.type}`,
    `Date: ${entry.start_at.slice(0, 10)}`,
    `Title: ${entry.title.trim()}`,
  ];

  if (entry.collection && entry.collection.trim().length > 0) {
    parts.push(`Collection: ${entry.collection.trim()}`);
  }

  if (entry.tags.length > 0) {
    parts.push(`Tags: ${entry.tags.map((t) => t.trim()).filter(Boolean).join(', ')}`);
  }

  const body = entry.content.trim();
  if (body.length > 0) {
    parts.push(`Content: ${body}`);
  }

  return parts.join('\n').slice(0, MAX_EMBEDDING_DOCUMENT_CHARS);
}

export function computeEmbeddingContentHash(documentText: string): string {
  return createHash('sha256').update(documentText, 'utf8').digest('hex');
}

/**
 * Converts a finite numeric vector into pgvector literal notation: `[0.1,0.2,...]`.
 */
export function formatPgVectorLiteral(values: number[]): string {
  if (!Array.isArray(values) || values.length !== EMBEDDING_VECTOR_DIMENSIONS) {
    throw new AiServiceError(
      'AI_INVALID_OUTPUT',
      `Embedding vector must contain exactly ${EMBEDDING_VECTOR_DIMENSIONS} dimensions.`
    );
  }
  const formatted = values.map((v) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      throw new AiServiceError('AI_INVALID_OUTPUT', 'Embedding vector contains non-finite values.');
    }
    return Number(v.toFixed(6));
  });
  return `[${formatted.join(',')}]`;
}

/**
 * Synchronizes embeddings for an authenticated user's eligible timeline entries:
 * - Bounded per-invocation batch (<= 25 entries) for cost control.
 * - Skips entries whose SHA-256 `content_hash` and `embedding_model` are unchanged.
 * - Re-embeds updated entries, model-version upgrades, and failed retries.
 * - Removes stale embeddings for soft-deleted timeline entries.
 */
export async function syncEntryEmbeddings(
  supabase: SupabaseClient<Database>,
  userId: string,
  provider: AiProvider,
  options?: {
    entryIds?: string[];
    includeArchived?: boolean;
    maxEntries?: number;
  }
): Promise<EmbeddingSyncResult> {
  if (!provider.embeddingModel) {
    throw new AiServiceError(
      'AI_EMBEDDING_UNSUPPORTED',
      `Configured provider (${provider.name}) does not support embeddings.`
    );
  }

  const limit = Math.min(
    Math.max(options?.maxEntries ?? MAX_EMBEDDING_SYNC_BATCH, 1),
    MAX_EMBEDDING_SYNC_BATCH
  );

  // 1. Clean any embeddings left behind by soft-deleted entries
  let cleanedDeleted = 0;
  const { data: softDeletedEntries } = await supabase
    .from('timeline_entries')
    .select('id')
    .eq('user_id', userId)
    .not('deleted_at', 'is', null)
    .limit(100);

  if (softDeletedEntries && softDeletedEntries.length > 0) {
    const deletedIds = softDeletedEntries.map((row) => row.id);
    const { data: removed } = await supabase
      .from('ai_embeddings')
      .delete()
      .eq('user_id', userId)
      .in('timeline_entry_id', deletedIds)
      .select('id');
    cleanedDeleted = removed?.length ?? 0;
  }

  // 2. Load candidate entries owned by this user
  let entryQuery = supabase
    .from('timeline_entries')
    .select('id, type, title, content, collection, start_at, status, archived_at')
    .eq('user_id', userId)
    .is('deleted_at', null)
    .eq('is_draft', false)
    .order('updated_at', { ascending: false })
    .limit(limit);

  if (!options?.includeArchived) {
    entryQuery = entryQuery.is('archived_at', null).neq('status', 'archived');
  }

  if (options?.entryIds && options.entryIds.length > 0) {
    entryQuery = entryQuery.in('id', options.entryIds.slice(0, MAX_EMBEDDING_SYNC_BATCH));
  }

  const { data: entries, error: entriesError } = await entryQuery;
  if (entriesError) {
    throw new AiServiceError('AI_PROVIDER_ERROR', 'Failed to load entries for embedding sync.', {
      httpStatus: 500,
    });
  }

  if (!entries || entries.length === 0) {
    return {
      processed: 0,
      embedded: 0,
      skippedUnchanged: 0,
      failed: 0,
      cleanedDeleted,
      model: provider.embeddingModel,
    };
  }

  const entryIds = entries.map((e) => e.id);

  const [existingRes, tagAssignRes, tagsRes] = await Promise.all([
    supabase
      .from('ai_embeddings')
      .select('id, timeline_entry_id, embedding_model, content_hash, status, retry_count')
      .eq('user_id', userId)
      .in('timeline_entry_id', entryIds),
    supabase
      .from('entry_tag_assignments')
      .select('entry_id, tag_id')
      .eq('user_id', userId)
      .in('entry_id', entryIds),
    supabase.from('entry_tags').select('id, name').eq('user_id', userId),
  ]);

  const tagNameById = new Map<string, string>();
  for (const tag of tagsRes.data ?? []) {
    tagNameById.set(tag.id, tag.name);
  }

  const tagsByEntryId = new Map<string, string[]>();
  for (const assign of tagAssignRes.data ?? []) {
    const tagName = tagNameById.get(assign.tag_id);
    if (!tagName) continue;
    const list = tagsByEntryId.get(assign.entry_id) ?? [];
    list.push(tagName);
    tagsByEntryId.set(assign.entry_id, list);
  }

  const existingByEntryId = new Map(
    (existingRes.data ?? []).map((row) => [row.timeline_entry_id, row])
  );

  const toEmbed: Array<{
    entryId: string;
    documentText: string;
    contentHash: string;
    previousRetryCount: number;
  }> = [];

  let skippedUnchanged = 0;

  for (const entry of entries) {
    const doc = buildEntryEmbeddingDocument({
      id: entry.id,
      type: entry.type,
      title: entry.title,
      content: entry.content,
      collection: entry.collection,
      start_at: entry.start_at,
      tags: tagsByEntryId.get(entry.id) ?? [],
    });
    const hash = computeEmbeddingContentHash(doc);
    const existing = existingByEntryId.get(entry.id);

    if (
      existing &&
      existing.status === 'ready' &&
      existing.content_hash === hash &&
      existing.embedding_model === provider.embeddingModel
    ) {
      skippedUnchanged += 1;
      continue;
    }

    toEmbed.push({
      entryId: entry.id,
      documentText: doc,
      contentHash: hash,
      previousRetryCount: existing?.retry_count ?? 0,
    });
  }

  let embedded = 0;
  let failed = 0;

  for (let i = 0; i < toEmbed.length; i += EMBEDDING_PROVIDER_CHUNK) {
    const chunk = toEmbed.slice(i, i + EMBEDDING_PROVIDER_CHUNK);
    try {
      const embedResult = await provider.embedTexts(chunk.map((item) => item.documentText));

      const upsertRows = chunk.map((item, idx) => ({
        user_id: userId,
        timeline_entry_id: item.entryId,
        embedding: formatPgVectorLiteral(embedResult.vectors[idx] ?? []),
        embedding_model: embedResult.model,
        embedding_dimensions: embedResult.dimensions,
        content_hash: item.contentHash,
        status: 'ready' as const,
        retry_count: 0,
        last_error: null,
      }));

      const { error: upsertError } = await supabase
        .from('ai_embeddings')
        .upsert(upsertRows, { onConflict: 'timeline_entry_id' });

      if (upsertError) {
        failed += chunk.length;
      } else {
        embedded += chunk.length;
      }

      await safeRecordAiUsage(supabase, userId, {
        operation: 'embedding',
        provider: embedResult.provider,
        model: embedResult.model,
        status: upsertError ? 'failed' : 'succeeded',
        usage: embedResult.usage,
        latencyMs: embedResult.latencyMs,
        errorCode: upsertError ? 'DB_UPSERT_ERROR' : null,
      });
    } catch (error) {
      failed += chunk.length;
      const safeErrorCode =
        error instanceof AiServiceError ? error.code : 'AI_PROVIDER_ERROR';

      // Track retryable failures cleanly without storing private text
      const failedRows = chunk.map((item) => ({
        user_id: userId,
        timeline_entry_id: item.entryId,
        embedding_model: provider.embeddingModel ?? 'unknown',
        embedding_dimensions: EMBEDDING_VECTOR_DIMENSIONS,
        content_hash: item.contentHash,
        status: 'failed' as const,
        retry_count: item.previousRetryCount + 1,
        last_error: safeErrorCode,
      }));

      await supabase
        .from('ai_embeddings')
        .upsert(failedRows, { onConflict: 'timeline_entry_id' });

      await safeRecordAiUsage(supabase, userId, {
        operation: 'embedding',
        provider: provider.name,
        model: provider.embeddingModel ?? 'unknown',
        status: 'failed',
        usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
        latencyMs: 0,
        errorCode: safeErrorCode,
      });
    }
  }

  return {
    processed: entries.length,
    embedded,
    skippedUnchanged,
    failed,
    cleanedDeleted,
    model: provider.embeddingModel,
  };
}

export async function removeEntryEmbedding(
  supabase: SupabaseClient<Database>,
  userId: string,
  timelineEntryId: string
): Promise<void> {
  await supabase
    .from('ai_embeddings')
    .delete()
    .eq('user_id', userId)
    .eq('timeline_entry_id', timelineEntryId);
}
