import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { formatPgVectorLiteral } from '@/services/ai/embeddings';
import { getOptionalAiProvider, type AiProvider } from '@/services/ai/provider';
import type { Database } from '@/types/database';

export const relatedMemoriesRequestSchema = z.object({
  entryId: z.string().uuid('Valid entry ID required.'),
  limit: z.coerce.number().int().min(1).max(12).optional().default(5),
  includeArchived: z.boolean().optional().default(false),
  minScore: z.number().min(0).max(1).optional().default(0.18),
});

export type RelatedMemoriesRequest = z.infer<typeof relatedMemoriesRequestSchema>;

export const dismissRelatedMemoryRequestSchema = z.object({
  sourceEntryId: z.string().uuid(),
  targetEntryId: z.string().uuid(),
});

export interface RelatedMemoryItem {
  entryId: string;
  title: string;
  type: string;
  status: string;
  startAt: string;
  excerpt: string;
  tags: string[];
  sharedTags: string[];
  score: number;
  signals: Array<'semantic' | 'full_text' | 'shared_tags' | 'date_proximity'>;
  explanation: string;
}

export interface RelatedMemoriesResponse {
  sourceEntryId: string;
  related: RelatedMemoryItem[];
  usedSemanticSearch: boolean;
}

function buildRelationshipExplanation(
  sharedTags: string[],
  signals: RelatedMemoryItem['signals'],
  daysApart: number
): string {
  const reasons: string[] = [];
  if (signals.includes('semantic')) reasons.push('similar meaning');
  if (signals.includes('full_text')) reasons.push('overlapping keywords');
  if (sharedTags.length > 0) {
    reasons.push(`shared ${sharedTags.length === 1 ? 'tag' : 'tags'} (#${sharedTags.slice(0, 3).join(', #')})`);
  }
  if (signals.includes('date_proximity')) {
    reasons.push(daysApart === 0 ? 'recorded on the same day' : `recorded within ${daysApart} days`);
  }
  if (reasons.length === 0) return 'Potential contextual connection in your timeline.';
  return `Suggested link based on ${reasons.join(' and ')}.`;
}

/**
 * SERVICE 3 — Related Memory Discovery.
 * Discovers user-owned related timeline entries using pgvector cosine similarity,
 * PostgreSQL full-text search, tag overlap, and temporal proximity.
 * Suppresses dismissed links and duplicates, and works cleanly even when no external
 * embedding provider is configured (via FTS + tag + date fallback).
 */
export async function discoverRelatedMemories(
  supabase: SupabaseClient<Database>,
  userId: string,
  rawRequest: RelatedMemoriesRequest,
  providerOverride?: AiProvider | null
): Promise<RelatedMemoriesResponse> {
  const request = relatedMemoriesRequestSchema.parse(rawRequest);

  // 1. Load source entry strictly via user's RLS session
  const { data: sourceEntry, error: sourceError } = await supabase
    .from('timeline_entries')
    .select('id, type, title, content, start_at, status, collection')
    .eq('user_id', userId)
    .eq('id', request.entryId)
    .is('deleted_at', null)
    .maybeSingle();

  if (sourceError || !sourceEntry) {
    return {
      sourceEntryId: request.entryId,
      related: [],
      usedSemanticSearch: false,
    };
  }

  // 2. Load source tags, stored embedding, and dismissed targets in parallel
  const [sourceTagAssignRes, allTagsRes, sourceEmbeddingRes, dismissalsRes] = await Promise.all([
    supabase
      .from('entry_tag_assignments')
      .select('tag_id')
      .eq('user_id', userId)
      .eq('entry_id', sourceEntry.id),
    supabase.from('entry_tags').select('id, name, normalized_name').eq('user_id', userId),
    supabase
      .from('ai_embeddings')
      .select('embedding, status')
      .eq('user_id', userId)
      .eq('timeline_entry_id', sourceEntry.id)
      .eq('status', 'ready')
      .maybeSingle(),
    supabase
      .from('ai_related_dismissals')
      .select('target_entry_id')
      .eq('user_id', userId)
      .eq('source_entry_id', sourceEntry.id),
  ]);

  const tagById = new Map(
    (allTagsRes.data ?? []).map((t) => [t.id, { name: t.name, normalized: t.normalized_name }])
  );
  const sourceTags = (sourceTagAssignRes.data ?? [])
    .map((a) => tagById.get(a.tag_id))
    .filter((t): t is { name: string; normalized: string } => Boolean(t));
  const sourceTagSet = new Set(sourceTags.map((t) => t.normalized));

  const dismissedIds = new Set((dismissalsRes.data ?? []).map((d) => d.target_entry_id));

  // 3. Determine query embedding (reuse persisted vector if available, else optionally embed)
  let queryEmbeddingLiteral: string | null =
    typeof sourceEmbeddingRes.data?.embedding === 'string'
      ? sourceEmbeddingRes.data.embedding
      : null;

  if (!queryEmbeddingLiteral) {
    const provider = providerOverride !== undefined ? providerOverride : getOptionalAiProvider();
    if (provider?.embeddingModel) {
      try {
        const embedRes = await provider.embedTexts([
          `${sourceEntry.title}\n${sourceEntry.content}`.slice(0, 1200),
        ]);
        if (embedRes.vectors[0]) {
          queryEmbeddingLiteral = formatPgVectorLiteral(embedRes.vectors[0]);
        }
      } catch {
        queryEmbeddingLiteral = null;
      }
    }
  }

  const searchQuery = `${sourceEntry.title} ${sourceEntry.content.slice(0, 180)}`.trim();

  // 4. Hybrid vector + FTS search via RPC
  const { data: hybridRows } = await supabase.rpc('hybrid_search_memories', {
    p_query: searchQuery,
    p_query_embedding: queryEmbeddingLiteral,
    p_limit: 20,
    p_include_archived: request.includeArchived,
    p_exclude_entry_id: sourceEntry.id,
  });

  const candidateScores = new Map<
    string,
    { ftsRank: number; semanticSim: number; hybridScore: number }
  >();

  for (const row of hybridRows ?? []) {
    if (row.entry_id === sourceEntry.id || dismissedIds.has(row.entry_id)) continue;
    candidateScores.set(row.entry_id, {
      ftsRank: Number(row.fts_rank ?? 0),
      semanticSim: Number(row.semantic_similarity ?? 0),
      hybridScore: Number(row.hybrid_score ?? 0),
    });
  }

  // 5. Also pull tag-overlapping & temporally close candidates so related memories work
  //    richly even before embeddings exist
  const candidateIdSet = new Set<string>(candidateScores.keys());

  if (sourceTags.length > 0) {
    const sourceTagIds = (sourceTagAssignRes.data ?? []).map((a) => a.tag_id);
    const { data: tagPeers } = await supabase
      .from('entry_tag_assignments')
      .select('entry_id')
      .eq('user_id', userId)
      .in('tag_id', sourceTagIds)
      .neq('entry_id', sourceEntry.id)
      .limit(25);

    for (const peer of tagPeers ?? []) {
      if (!dismissedIds.has(peer.entry_id)) {
        candidateIdSet.add(peer.entry_id);
      }
    }
  }

  if (candidateIdSet.size === 0) {
    return {
      sourceEntryId: sourceEntry.id,
      related: [],
      usedSemanticSearch: Boolean(queryEmbeddingLiteral),
    };
  }

  const candidateIds = Array.from(candidateIdSet).slice(0, 30);

  let entriesQuery = supabase
    .from('timeline_entries')
    .select('id, type, title, content, status, start_at, archived_at')
    .eq('user_id', userId)
    .is('deleted_at', null)
    .in('id', candidateIds);

  if (!request.includeArchived) {
    entriesQuery = entriesQuery.is('archived_at', null).neq('status', 'archived');
  }

  const [entriesRes, candidateTagsRes] = await Promise.all([
    entriesQuery,
    supabase
      .from('entry_tag_assignments')
      .select('entry_id, tag_id')
      .eq('user_id', userId)
      .in('entry_id', candidateIds),
  ]);

  const tagsByCandidate = new Map<string, Array<{ name: string; normalized: string }>>();
  for (const row of candidateTagsRes.data ?? []) {
    const tag = tagById.get(row.tag_id);
    if (!tag) continue;
    const list = tagsByCandidate.get(row.entry_id) ?? [];
    list.push(tag);
    tagsByCandidate.set(row.entry_id, list);
  }

  const sourceTime = new Date(sourceEntry.start_at).getTime();
  const seenTitles = new Set<string>();
  const scored: RelatedMemoryItem[] = [];

  for (const entry of entriesRes.data ?? []) {
    if (entry.id === sourceEntry.id || dismissedIds.has(entry.id)) continue;

    // Duplicate suppression on identical title+date
    const dedupKey = `${entry.title.trim().toLowerCase()}::${entry.start_at.slice(0, 10)}`;
    if (seenTitles.has(dedupKey)) continue;
    seenTitles.add(dedupKey);

    const rank = candidateScores.get(entry.id);
    const entryTags = tagsByCandidate.get(entry.id) ?? [];
    const sharedTags = entryTags
      .filter((t) => sourceTagSet.has(t.normalized))
      .map((t) => t.name);

    const daysApart = Math.round(
      Math.abs(new Date(entry.start_at).getTime() - sourceTime) / (1000 * 60 * 60 * 24)
    );
    const proximityBonus = daysApart <= 7 ? 0.14 : daysApart <= 30 ? 0.06 : 0;

    const semanticPart = rank && rank.semanticSim > 0.25 ? rank.semanticSim * 0.55 : 0;
    const ftsPart = rank && rank.ftsRank > 0 ? Math.min(0.4, 0.22 + rank.ftsRank * 0.4) : 0;
    const tagPart =
      sharedTags.length > 0 ? Math.min(0.35, sharedTags.length * 0.18) : 0;

    const totalScore = Number(Math.min(1, semanticPart + ftsPart + tagPart + proximityBonus).toFixed(3));
    if (totalScore < request.minScore) continue;

    const signals: RelatedMemoryItem['signals'] = [];
    if (semanticPart > 0) signals.push('semantic');
    if (ftsPart > 0) signals.push('full_text');
    if (sharedTags.length > 0) signals.push('shared_tags');
    if (proximityBonus >= 0.14) signals.push('date_proximity');

    if (signals.length === 0) continue;

    scored.push({
      entryId: entry.id,
      title: entry.title,
      type: entry.type,
      status: entry.status,
      startAt: entry.start_at,
      excerpt: (entry.content || entry.title).replace(/\s+/g, ' ').trim().slice(0, 180),
      tags: entryTags.map((t) => t.name),
      sharedTags,
      score: totalScore,
      signals,
      explanation: buildRelationshipExplanation(sharedTags, signals, daysApart),
    });
  }

  scored.sort((a, b) => b.score - a.score || b.startAt.localeCompare(a.startAt));

  return {
    sourceEntryId: sourceEntry.id,
    related: scored.slice(0, request.limit),
    usedSemanticSearch: Boolean(queryEmbeddingLiteral),
  };
}

export async function dismissRelatedMemory(
  supabase: SupabaseClient<Database>,
  userId: string,
  rawRequest: z.infer<typeof dismissRelatedMemoryRequestSchema>
): Promise<{ dismissed: boolean }> {
  const request = dismissRelatedMemoryRequestSchema.parse(rawRequest);
  if (request.sourceEntryId === request.targetEntryId) {
    return { dismissed: false };
  }

  const { error } = await supabase.from('ai_related_dismissals').upsert(
    {
      user_id: userId,
      source_entry_id: request.sourceEntryId,
      target_entry_id: request.targetEntryId,
    },
    { onConflict: 'user_id,source_entry_id,target_entry_id' }
  );

  if (error) {
    throw new Error('Could not dismiss related memory suggestion.');
  }

  return { dismissed: true };
}
