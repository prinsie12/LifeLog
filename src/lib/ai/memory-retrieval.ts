import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { formatPgVectorLiteral } from '@/services/ai/embeddings';
import type { AiProvider } from '@/services/ai/provider';
import type { Database } from '@/types/database';

export type MemorySourceType =
  | 'timeline_entry'
  | 'daily_reflection'
  | 'goal'
  | 'milestone'
  | 'reminder';

export type RetrievalSignal = 'semantic' | 'full_text' | 'tag' | 'date_range' | 'direct';

export interface MemorySourceReference {
  sourceId: string;
  sourceType: MemorySourceType;
  title: string;
  date: string;
  excerpt: string;
  tags: string[];
  relevanceScore: number;
  matchSignals: RetrievalSignal[];
  entryType?: string;
  status?: string;
}

export interface RetrieveMemoryContextOptions {
  query?: string;
  queryEmbedding?: number[] | null;
  provider?: AiProvider | null;
  startAt?: string | null;
  endAt?: string | null;
  tags?: string[] | null;
  includeArchived?: boolean;
  includeReflections?: boolean;
  includeGoals?: boolean;
  includeMilestones?: boolean;
  includeReminders?: boolean;
  excludeEntryId?: string | null;
  maxEntries?: number;
  maxTotalSources?: number;
  allowRecencyFallback?: boolean;
}

export interface RetrievedMemoryContext {
  sources: MemorySourceReference[];
  usedSemanticSearch: boolean;
  usedFullTextSearch: boolean;
  totalCharacters: number;
}

export const MAX_CONTEXT_ENTRIES = 16;
export const MAX_CONTEXT_SOURCES = 24;
export const MAX_EXCERPT_LENGTH = 340;
export const MAX_CONTEXT_TOTAL_CHARS = 9500;

function trimExcerpt(text: string | null | undefined, maxLen = MAX_EXCERPT_LENGTH): string {
  const cleaned = (text ?? '').replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1).trimEnd()}…`;
}

const QUERY_STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'what', 'when', 'where', 'who',
  'have', 'has', 'had', 'were', 'was', 'are', 'did', 'does', 'about', 'into', 'over',
  'your', 'mine', 'any', 'all', 'last', 'recent', 'recently', 'month', 'week', 'year',
  'today', 'yesterday', 'record', 'recorded', 'memory', 'memories', 'entry', 'entries',
  'anything', 'related', 'topic', 'main', 'happened', 'work', 'worked',
]);

function extractQueryTerms(query: string): string[] {
  return Array.from(
    new Set(
      query
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((tok) => tok.length >= 3 && !QUERY_STOP_WORDS.has(tok))
    )
  );
}

function matchesQueryIfProvided(queryTerms: string[], text: string): boolean {
  if (queryTerms.length === 0) return true;
  const hay = text.toLowerCase();
  return queryTerms.some((term) => hay.includes(term));
}

function normalizeTagFilter(tags?: string[] | null): string[] | null {
  if (!tags || tags.length === 0) return null;
  const cleaned = tags
    .map((t) => t.replace(/^#+/, '').trim().toLowerCase())
    .filter(Boolean);
  return cleaned.length > 0 ? cleaned : null;
}

/**
 * Central, strictly user-scoped memory retrieval layer.
 * Combines pgvector semantic similarity, PostgreSQL Full-Text Search, tags,
 * date filters, reflections, goals, and milestones within strict token/character budgets.
 * Every query executes under the authenticated user's RLS-bound Supabase client.
 */
export async function retrieveGroundedMemoryContext(
  supabase: SupabaseClient<Database>,
  userId: string,
  options: RetrieveMemoryContextOptions = {}
): Promise<RetrievedMemoryContext> {
  const query = options.query?.trim() ?? '';
  const includeArchived = options.includeArchived === true;
  const maxEntries = Math.min(Math.max(options.maxEntries ?? 12, 1), MAX_CONTEXT_ENTRIES);
  const maxTotalSources = Math.min(
    Math.max(options.maxTotalSources ?? 20, 1),
    MAX_CONTEXT_SOURCES
  );
  const normalizedTags = normalizeTagFilter(options.tags);

  let queryEmbeddingVector: number[] | null = options.queryEmbedding ?? null;
  if (!queryEmbeddingVector && query.length > 0 && options.provider?.embeddingModel) {
    try {
      const embedded = await options.provider.embedTexts([query]);
      queryEmbeddingVector = embedded.vectors[0] ?? null;
    } catch {
      // Gracefully fall back to PostgreSQL FTS + tag + date retrieval if embedding call fails.
      queryEmbeddingVector = null;
    }
  }

  const usedSemanticSearch = Boolean(queryEmbeddingVector);
  const usedFullTextSearch = query.length > 0;

  // 1. Retrieve timeline entries via hybrid_search_memories RPC when searching or embedding
  const matchedEntryRankMap = new Map<
    string,
    { ftsRank: number; semanticSimilarity: number; hybridScore: number }
  >();
  let entryIds: string[] = [];

  if (query.length > 0 || queryEmbeddingVector) {
    const { data: hybridRows, error: hybridError } = await supabase.rpc('hybrid_search_memories', {
      p_query: query,
      p_query_embedding: queryEmbeddingVector ? formatPgVectorLiteral(queryEmbeddingVector) : null,
      p_limit: maxEntries,
      p_include_archived: includeArchived,
      p_start_at: options.startAt ?? null,
      p_end_at: options.endAt ?? null,
      p_tags: normalizedTags,
      p_exclude_entry_id: options.excludeEntryId ?? null,
    });

    if (!hybridError && hybridRows && hybridRows.length > 0) {
      for (const row of hybridRows) {
        matchedEntryRankMap.set(row.entry_id, {
          ftsRank: Number(row.fts_rank ?? 0),
          semanticSimilarity: Number(row.semantic_similarity ?? 0),
          hybridScore: Number(row.hybrid_score ?? 0),
        });
        entryIds.push(row.entry_id);
      }
    }
  }

  // 2. Date-range or recency retrieval (for summaries, reflections, or tag-only lookups)
  const shouldFetchDirectRange =
    entryIds.length === 0 &&
    (Boolean(options.startAt) ||
      Boolean(options.endAt) ||
      Boolean(normalizedTags) ||
      options.allowRecencyFallback === true);

  let directEntries: Array<{
    id: string;
    type: string;
    title: string;
    content: string;
    status: string;
    start_at: string;
    archived_at: string | null;
    collection: string | null;
  }> = [];

  if (entryIds.length > 0) {
    const { data: entryRows } = await supabase
      .from('timeline_entries')
      .select('id, type, title, content, status, start_at, archived_at, collection')
      .eq('user_id', userId)
      .is('deleted_at', null)
      .in('id', entryIds);
    directEntries = entryRows ?? [];
  } else if (shouldFetchDirectRange) {
    let directQuery = supabase
      .from('timeline_entries')
      .select('id, type, title, content, status, start_at, archived_at, collection')
      .eq('user_id', userId)
      .is('deleted_at', null)
      .order('start_at', { ascending: false })
      .limit(maxEntries);

    if (!includeArchived) {
      directQuery = directQuery.is('archived_at', null).neq('status', 'archived');
    }
    if (options.startAt) {
      directQuery = directQuery.gte('start_at', options.startAt);
    }
    if (options.endAt) {
      directQuery = directQuery.lte('start_at', options.endAt);
    }
    if (options.excludeEntryId) {
      directQuery = directQuery.neq('id', options.excludeEntryId);
    }

    const { data: entryRows } = await directQuery;
    directEntries = entryRows ?? [];
    entryIds = directEntries.map((row) => row.id);
  }

  // 3. Hydrate tags for fetched entries
  const tagsByEntryId = new Map<string, string[]>();
  if (entryIds.length > 0) {
    const [assignRes, tagsRes] = await Promise.all([
      supabase
        .from('entry_tag_assignments')
        .select('entry_id, tag_id')
        .eq('user_id', userId)
        .in('entry_id', entryIds),
      supabase.from('entry_tags').select('id, name, normalized_name').eq('user_id', userId),
    ]);

    const tagMap = new Map(
      (tagsRes.data ?? []).map((t) => [t.id, { name: t.name, normalized: t.normalized_name }])
    );

    for (const assign of assignRes.data ?? []) {
      const tag = tagMap.get(assign.tag_id);
      if (!tag) continue;
      const list = tagsByEntryId.get(assign.entry_id) ?? [];
      list.push(tag.name);
      tagsByEntryId.set(assign.entry_id, list);
    }
  }

  // If tag filter was requested during direct fetch (without search query), enforce tag filter here
  if (normalizedTags && matchedEntryRankMap.size === 0) {
    directEntries = directEntries.filter((entry) => {
      const entryTags = (tagsByEntryId.get(entry.id) ?? []).map((t) => t.toLowerCase());
      return normalizedTags.some((target) => entryTags.includes(target));
    });
  }

  const sources: MemorySourceReference[] = [];

  for (const entry of directEntries) {
    const rank = matchedEntryRankMap.get(entry.id);
    const signals: RetrievalSignal[] = [];
    if (rank && rank.semanticSimilarity > 0) signals.push('semantic');
    if (rank && rank.ftsRank > 0) signals.push('full_text');
    if (normalizedTags && normalizedTags.length > 0) signals.push('tag');
    if (options.startAt || options.endAt) signals.push('date_range');
    if (signals.length === 0) signals.push('direct');

    const relevanceScore = rank
      ? Number(
          Math.min(
            1,
            Math.max(rank.semanticSimilarity, rank.ftsRank > 0 ? 0.55 + Math.min(0.4, rank.ftsRank) : 0, rank.hybridScore * 12)
          ).toFixed(3)
        )
      : 0.7;

    sources.push({
      sourceId: entry.id,
      sourceType: 'timeline_entry',
      title: entry.title,
      date: entry.start_at,
      excerpt: trimExcerpt(entry.content || entry.title),
      tags: tagsByEntryId.get(entry.id) ?? [],
      relevanceScore,
      matchSignals: signals,
      entryType: entry.type,
      status: entry.status,
    });
  }

  // Sort timeline sources by hybrid score desc when available
  sources.sort((a, b) => {
    const rankA = matchedEntryRankMap.get(a.sourceId)?.hybridScore ?? a.relevanceScore;
    const rankB = matchedEntryRankMap.get(b.sourceId)?.hybridScore ?? b.relevanceScore;
    if (rankB !== rankA) return rankB - rankA;
    return b.date.localeCompare(a.date);
  });

  // 4. Optional companion records: reflections, goals, milestones, reminders
  // When a specific topical query is provided, filter companion records by query relevance
  // so unrelated goals/reflections never pollute topic-specific answers or mask empty retrieval.
  const queryTerms = query.length > 0 ? extractQueryTerms(query) : [];
  const auxiliaryPromises: Promise<void>[] = [];

  if (options.includeReflections) {
    auxiliaryPromises.push(
      (async () => {
        let refQuery = supabase
          .from('daily_reflections')
          .select('id, reflection_date, responses, mood_score')
          .eq('user_id', userId)
          .order('reflection_date', { ascending: false })
          .limit(6);

        if (options.startAt) {
          refQuery = refQuery.gte('reflection_date', options.startAt.slice(0, 10));
        }
        if (options.endAt) {
          refQuery = refQuery.lte('reflection_date', options.endAt.slice(0, 10));
        }

        const { data: reflections } = await refQuery;
        for (const r of reflections ?? []) {
          const responseItems = Array.isArray(r.responses)
            ? (r.responses as Array<{ prompt?: string; answer?: string }>)
            : [];
          const text = responseItems
            .map((item) =>
              item && typeof item.answer === 'string' && item.answer.trim().length > 0
                ? `${item.prompt ? `${item.prompt}: ` : ''}${item.answer.trim()}`
                : ''
            )
            .filter(Boolean)
            .join(' | ');
          const moodSuffix = typeof r.mood_score === 'number' ? ` (Mood: ${r.mood_score}/5)` : '';
          const fullText = `${r.reflection_date} ${text}`;
          if (!matchesQueryIfProvided(queryTerms, fullText)) continue;

          sources.push({
            sourceId: r.id,
            sourceType: 'daily_reflection',
            title: `Daily Reflection (${r.reflection_date})`,
            date: r.reflection_date,
            excerpt: trimExcerpt((text || 'Recorded daily reflection') + moodSuffix),
            tags: ['reflection'],
            relevanceScore: 0.75,
            matchSignals: ['date_range'],
          });
        }
      })()
    );
  }

  if (options.includeGoals) {
    auxiliaryPromises.push(
      (async () => {
        const { data: goals } = await supabase
          .from('goals')
          .select('id, title, description, status, progress_percent, target_date, updated_at')
          .eq('user_id', userId)
          .order('updated_at', { ascending: false })
          .limit(8);

        for (const g of goals ?? []) {
          if (!matchesQueryIfProvided(queryTerms, `${g.title} ${g.description}`)) continue;
          sources.push({
            sourceId: g.id,
            sourceType: 'goal',
            title: g.title,
            date: g.target_date ?? g.updated_at.slice(0, 10),
            excerpt: trimExcerpt(
              `${g.description || g.title} (Status: ${g.status}, Progress: ${g.progress_percent}%)`
            ),
            tags: ['goal'],
            relevanceScore: 0.72,
            matchSignals: ['direct'],
            status: g.status,
          });
        }
      })()
    );
  }

  if (options.includeMilestones) {
    auxiliaryPromises.push(
      (async () => {
        const { data: milestones } = await supabase
          .from('milestones')
          .select('id, title, status, target_date, achieved_at, created_at')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(6);

        for (const m of milestones ?? []) {
          if (!matchesQueryIfProvided(queryTerms, m.title)) continue;
          sources.push({
            sourceId: m.id,
            sourceType: 'milestone',
            title: m.title,
            date: (m.achieved_at ?? m.target_date ?? m.created_at).slice(0, 10),
            excerpt: trimExcerpt(`${m.title} (Status: ${m.status})`),
            tags: ['milestone'],
            relevanceScore: 0.72,
            matchSignals: ['direct'],
            status: m.status,
          });
        }
      })()
    );
  }

  if (options.includeReminders) {
    auxiliaryPromises.push(
      (async () => {
        const { data: reminders } = await supabase
          .from('reminders')
          .select('id, title, description, scheduled_at, status')
          .eq('user_id', userId)
          .in('status', ['scheduled', 'snoozed'])
          .order('scheduled_at', { ascending: true })
          .limit(6);

        for (const rem of reminders ?? []) {
          sources.push({
            sourceId: rem.id,
            sourceType: 'reminder',
            title: rem.title,
            date: rem.scheduled_at,
            excerpt: trimExcerpt(rem.description || rem.title),
            tags: ['reminder'],
            relevanceScore: 0.65,
            matchSignals: ['direct'],
            status: rem.status,
          });
        }
      })()
    );
  }

  await Promise.all(auxiliaryPromises);

  // 5. Enforce hard context budget (count + character cap)
  const boundedSources: MemorySourceReference[] = [];
  let totalCharacters = 0;

  for (const src of sources) {
    if (boundedSources.length >= maxTotalSources) break;
    const approxSize = src.title.length + src.excerpt.length + src.tags.join(',').length + 80;
    if (boundedSources.length > 0 && totalCharacters + approxSize > MAX_CONTEXT_TOTAL_CHARS) {
      break;
    }
    boundedSources.push(src);
    totalCharacters += approxSize;
  }

  return {
    sources: boundedSources,
    usedSemanticSearch,
    usedFullTextSearch,
    totalCharacters,
  };
}

/**
 * Formats retrieved records into a compact, auditable prompt block with explicit sourceIds.
 * Every AI service instructs the model to cite ONLY these exact `sourceId` values.
 */
export function formatMemorySourcesForPrompt(sources: MemorySourceReference[]): string {
  if (sources.length === 0) {
    return 'NO_RECORDS_RETRIEVED';
  }

  return sources
    .map((src) => {
      const meta = [
        `sourceId=${src.sourceId}`,
        `type=${src.sourceType}${src.entryType ? `:${src.entryType}` : ''}`,
        `date=${src.date}`,
        src.status ? `status=${src.status}` : null,
        src.tags.length > 0 ? `tags=${src.tags.join(',')}` : null,
      ]
        .filter(Boolean)
        .join(' | ');
      return `[${meta}]\nTitle: ${src.title}\nExcerpt: ${src.excerpt}`;
    })
    .join('\n---\n');
}
