import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { retrieveGroundedMemoryContext } from '@/lib/ai/memory-retrieval';
import { syncEntryEmbeddings } from '@/services/ai/embeddings';
import { assertAiAccess } from '@/services/ai/guard';
import {
  AiServiceError,
  EMBEDDING_VECTOR_DIMENSIONS,
  type AiEmbeddingResult,
  type AiProvider,
  type AiStructuredGenerationInput,
  type AiStructuredGenerationResult,
} from '@/services/ai/provider';
import { parseIntelligentCapture } from '@/services/ai/services/capture-parser';
import { generateGoalInsights } from '@/services/ai/services/goal-insights';
import { askPersonalMemoryAssistant } from '@/services/ai/services/memory-assistant';
import { generatePeriodSummary } from '@/services/ai/services/period-summary';
import { assistDailyReflection } from '@/services/ai/services/reflection-assistant';
import {
  discoverRelatedMemories,
  dismissRelatedMemory,
} from '@/services/ai/services/related-memories';
import { createPendingAiSuggestion, decideAiSuggestion } from '@/services/ai/suggestions';
import type { Database } from '@/types/database';

function loadEnvLocalIfPresent(): void {
  for (const filename of ['.env.local', '.env']) {
    const envPath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(envPath)) continue;

    const content = fs.readFileSync(envPath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIndex = line.indexOf('=');
      if (eqIndex <= 0) continue;
      const key = line.slice(0, eqIndex).trim();
      const value = line.slice(eqIndex + 1).trim().replace(/^['"]|['"]$/g, '');
      if (!process.env[key] && value) {
        process.env[key] = value;
      }
    }
  }
}

loadEnvLocalIfPresent();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY;

const HAS_LIVE_SUPABASE = Boolean(
  SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY && SUPABASE_SECRET_KEY
);

const describeLive = HAS_LIVE_SUPABASE ? describe : describe.skip;

/**
 * Deterministic unit-norm vector generator for live pgvector cosine similarity tests.
 * Maps domain keywords into orthogonal basis coordinates so semantic similarity is reproducible.
 */
function syntheticEmbedding(text: string): number[] {
  const vec = new Array<number>(EMBEDDING_VECTOR_DIMENSIONS).fill(0);
  const lower = text.toLowerCase();
  if (lower.includes('atlas') || lower.includes('architecture') || lower.includes('proposal')) {
    vec[0] = 0.9;
    vec[1] = 0.4;
  } else if (lower.includes('marathon') || lower.includes('running') || lower.includes('trail')) {
    vec[2] = 0.95;
    vec[3] = 0.3;
  } else if (lower.includes('kyoto') || lower.includes('travel')) {
    vec[4] = 0.98;
  } else {
    vec[5] = 1.0;
  }
  const norm = Math.sqrt(vec.reduce((acc, v) => acc + v * v, 0)) || 1;
  return vec.map((v) => v / norm);
}

/**
 * Controlled external AI provider test double.
 * Real PostgreSQL, pgvector, RLS, consent guards, usage logs, summary caching,
 * and atomic suggestion execution are exercised against live Supabase.
 */
function createSyntheticTestProvider(options?: {
  embeddingModel?: string;
  injectHallucinatedCitation?: boolean;
}): AiProvider {
  const embeddingModel = options?.embeddingModel ?? 'test-embed-v1';

  return {
    name: 'google',
    defaultModel: 'test-grounded-model-v1',
    embeddingModel,
    embeddingDimensions: EMBEDDING_VECTOR_DIMENSIONS,

    async embedTexts(texts: string[]): Promise<AiEmbeddingResult> {
      return {
        vectors: texts.map((t) => syntheticEmbedding(t)),
        provider: 'google',
        model: embeddingModel,
        dimensions: EMBEDDING_VECTOR_DIMENSIONS,
        usage: { promptTokens: texts.length * 10, completionTokens: 0, totalTokens: texts.length * 10 },
        latencyMs: 5,
      };
    },

    async generateStructured<TSchema extends z.ZodType>(
      input: AiStructuredGenerationInput<TSchema>
    ): Promise<AiStructuredGenerationResult<z.infer<TSchema>>> {
      // Extract real sourceIds from prompt so responses remain verifiable
      const sourceIds = Array.from(input.userPrompt.matchAll(/sourceId=([0-9a-f-]{36})/gi))
        .map((m) => m[1]!)
        .filter(Boolean);
      const firstSourceId = sourceIds[0] ?? '00000000-0000-0000-0000-000000000000';
      const hallucinatedId = '99999999-9999-4999-8999-999999999999';

      let rawData: unknown;

      if (input.operation === 'capture_parse') {
        rawData = {
          intent: 'reminder',
          title: 'Follow up with project advisor',
          scheduledAtIso: null,
          isAmbiguousDate: true,
          clarificationQuestion: 'Which exact day next week should I schedule this follow-up?',
          suggestedTags: ['work', 'advisor'],
          shouldCreateReminder: true,
        };
      } else if (input.operation === 'memory_assistant') {
        rawData = {
          answer: 'Based on your recorded timeline, you worked on Project Atlas architecture milestones.',
          claims: [
            {
              statement: 'Project Atlas architecture review was recorded in your timeline.',
              epistemicLabel: 'verified_record',
              sourceIds: [firstSourceId],
            },
            ...(options?.injectHallucinatedCitation
              ? [
                  {
                    statement: 'Hallucinated uncited claim that must be downgraded.',
                    epistemicLabel: 'verified_record',
                    sourceIds: [hallucinatedId],
                  },
                ]
              : []),
          ],
          citedSourceIds: options?.injectHallucinatedCitation
            ? [firstSourceId, hallucinatedId]
            : [firstSourceId],
          missingInformationNote: null,
        };
      } else if (input.operation === 'reflection_assist') {
        rawData = {
          summary: 'Today centered on recorded Project Atlas engineering progress.',
          themes: ['engineering', 'planning'],
          progressRecognized: ['Completed Project Atlas architecture review.'],
          recordedChallenges: [],
          suggestedQuestions: [
            'What part of the Project Atlas architecture felt clearest today?',
            'What is your single priority for tomorrow morning?',
          ],
          goalConnections: [
            {
              goalTitle: 'Launch Project Atlas',
              connectionNote: 'Today’s review directly advances the launch goal.',
              sourceIds: [firstSourceId],
            },
          ],
          citedSourceIds: [firstSourceId],
        };
      } else if (input.operation === 'weekly_summary' || input.operation === 'monthly_summary') {
        rawData = {
          headline: 'Focused momentum on Project Atlas',
          overview: 'Recorded entries show active progress on Project Atlas and fitness training.',
          verifiedObservations: [
            {
              statement: 'Project Atlas architecture review was recorded during this period.',
              sourceIds: [firstSourceId],
            },
          ],
          interpretations: [
            {
              statement: 'Technical architecture was a primary focus this period.',
              sourceIds: [firstSourceId],
            },
          ],
          recurringThemes: ['Project Atlas', 'Engineering'],
          citedSourceIds: [firstSourceId],
        };
      } else if (input.operation === 'goal_insights') {
        const goalIdMatch = /"goalId":"([0-9a-f-]{36})"/i.exec(input.userPrompt);
        rawData = {
          overview: 'Your Launch Project Atlas goal has active recorded timeline entries.',
          activityPatterns: ['Consistent architecture documentation on weekdays.'],
          proposedNextSteps: [
            {
              actionType: 'create_reminder',
              title: 'Review Project Atlas launch checklist',
              rationale: 'Follow up on your recorded Project Atlas kickoff entry.',
              goalId: goalIdMatch?.[1] ?? null,
              suggestedDateIso: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
              sourceIds: [firstSourceId],
            },
          ],
          citedSourceIds: [firstSourceId],
        };
      } else {
        rawData = {};
      }

      const parsed = input.schema.parse(rawData);
      return {
        data: parsed,
        provider: 'google',
        model: 'test-grounded-model-v1',
        usage: { promptTokens: 150, completionTokens: 60, totalTokens: 210 },
        latencyMs: 12,
      };
    },
  };
}

describeLive('Stage N3 Live Supabase AI, pgvector, Grounding, Approval & Cross-Account Isolation', () => {
  let adminClient: SupabaseClient<Database>;
  let clientA: SupabaseClient<Database>;
  let clientB: SupabaseClient<Database>;
  let userAId = '';
  let userBId = '';

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const emailA = `lifelog-n3-a-${suffix}@example.com`;
  const emailB = `lifelog-n3-b-${suffix}@example.com`;
  const password = `LifeLogN3Test!${suffix}`;

  let entryAtlasId = '';
  let entryProposalId = '';
  let entryArchivedId = '';
  let entryToDeleteId = '';
  let goalAtlasId = '';

  const todayYmd = new Date().toISOString().slice(0, 10);

  beforeAll(async () => {
    adminClient = createClient<Database>(SUPABASE_URL!, SUPABASE_SECRET_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const [createdA, createdB] = await Promise.all([
      adminClient.auth.admin.createUser({
        email: emailA,
        password,
        email_confirm: true,
        user_metadata: { display_name: 'N3 Alpha' },
      }),
      adminClient.auth.admin.createUser({
        email: emailB,
        password,
        email_confirm: true,
        user_metadata: { display_name: 'N3 Beta' },
      }),
    ]);

    if (createdA.error || !createdA.data.user || createdB.error || !createdB.data.user) {
      throw new Error('Failed creating Stage N3 test accounts.');
    }

    userAId = createdA.data.user.id;
    userBId = createdB.data.user.id;

    clientA = createClient<Database>(SUPABASE_URL!, SUPABASE_PUBLISHABLE_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    clientB = createClient<Database>(SUPABASE_URL!, SUPABASE_PUBLISHABLE_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const [signInA, signInB] = await Promise.all([
      clientA.auth.signInWithPassword({ email: emailA, password }),
      clientB.auth.signInWithPassword({ email: emailB, password }),
    ]);

    if (signInA.error || signInB.error) {
      throw new Error('Failed signing in Stage N3 test accounts.');
    }

    // Seed synthetic timeline entries, tag, and goal for Account A
    const nowIso = new Date().toISOString();
    const { data: insertedEntries, error: entryErr } = await clientA
      .from('timeline_entries')
      .insert([
        {
          user_id: userAId,
          type: 'event',
          title: 'Project Atlas Architecture Review',
          content: 'Finalized database architecture and hybrid search plan for Project Atlas.',
          status: 'completed',
          start_at: nowIso,
          timezone: 'UTC',
        },
        {
          user_id: userAId,
          type: 'activity',
          title: 'Project Atlas Proposal Draft',
          content: 'Drafted technical architecture proposal and timeline for Project Atlas.',
          status: 'planned',
          start_at: nowIso,
          timezone: 'UTC',
        },
        {
          user_id: userAId,
          type: 'memory',
          title: 'Archived Kyoto Travel Plan',
          content: 'Archived early Kyoto travel notes from last year.',
          status: 'archived',
          archived_at: nowIso,
          start_at: nowIso,
          timezone: 'UTC',
        },
        {
          user_id: userAId,
          type: 'memory',
          title: 'Temporary Trail Running Note',
          content: 'Short running trail note to verify embedding cascade deletion.',
          status: 'completed',
          start_at: nowIso,
          timezone: 'UTC',
        },
      ])
      .select('id, title');

    if (entryErr || !insertedEntries || insertedEntries.length < 4) {
      throw new Error(`Failed seeding Stage N3 entries: ${entryErr?.message}`);
    }

    entryAtlasId = insertedEntries.find((e) => e.title.includes('Architecture Review'))!.id;
    entryProposalId = insertedEntries.find((e) => e.title.includes('Proposal Draft'))!.id;
    entryArchivedId = insertedEntries.find((e) => e.title.includes('Archived Kyoto'))!.id;
    entryToDeleteId = insertedEntries.find((e) => e.title.includes('Temporary Trail'))!.id;

    // Attach shared #atlas tag to both Project Atlas entries
    const { data: tagRow } = await clientA
      .from('entry_tags')
      .insert({ user_id: userAId, name: 'atlas', normalized_name: 'atlas' })
      .select('id')
      .single();

    if (tagRow) {
      await clientA.from('entry_tag_assignments').insert([
        { user_id: userAId, entry_id: entryAtlasId, tag_id: tagRow.id },
        { user_id: userAId, entry_id: entryProposalId, tag_id: tagRow.id },
      ]);
    }

    const { data: goalRow } = await clientA
      .from('goals')
      .insert({
        user_id: userAId,
        title: 'Launch Project Atlas',
        description: 'Deliver production architecture and complete verification.',
        status: 'active',
        progress_percent: 45,
      })
      .select('id')
      .single();
    goalAtlasId = goalRow!.id;
  }, 45_000);

  afterAll(async () => {
    if (adminClient) {
      if (userAId) await adminClient.auth.admin.deleteUser(userAId);
      if (userBId) await adminClient.auth.admin.deleteUser(userBId);
    }
  }, 30_000);

  it('blocks personal AI services when user_settings.ai_enabled is false and enforces audio consent', async () => {
    // Explicitly disable AI for Account A and confirm server-side fail-closed enforcement
    const { error: disableErr } = await clientA
      .from('user_settings')
      .update({ ai_enabled: false, audio_transcription_consent: false })
      .eq('user_id', userAId);
    expect(disableErr).toBeNull();

    await expect(
      askPersonalMemoryAssistant(
        clientA,
        userAId,
        { question: 'What did I work on?', includeArchived: false },
        createSyntheticTestProvider()
      )
    ).rejects.toMatchObject({ code: 'AI_DISABLED', httpStatus: 403 });

    // Enable AI for Account A
    const { error: updateErr } = await clientA
      .from('user_settings')
      .update({ ai_enabled: true, audio_transcription_consent: false })
      .eq('user_id', userAId);
    expect(updateErr).toBeNull();

    // Audio consent still blocks audio-requiring operations
    await expect(
      assertAiAccess(clientA, userAId, {
        operation: 'memory_assistant',
        requiresAudioConsent: true,
      })
    ).rejects.toMatchObject({ code: 'AI_CONSENT_REQUIRED', httpStatus: 403 });
  });

  it('manages embedding lifecycle (create, skip unchanged, re-embed on update/model change, cascade delete) and enforces cross-account pgvector isolation', async () => {
    const providerV1 = createSyntheticTestProvider({ embeddingModel: 'test-embed-v1' });

    // 1. Initial sync embeds non-archived entries
    const firstSync = await syncEntryEmbeddings(clientA, userAId, providerV1, { maxEntries: 25 });
    expect(firstSync.embedded).toBe(3); // 3 active entries (archived excluded by default)
    expect(firstSync.failed).toBe(0);

    // 2. Duplicate prevention: unchanged content & same model skips all 3
    const secondSync = await syncEntryEmbeddings(clientA, userAId, providerV1, { maxEntries: 25 });
    expect(secondSync.embedded).toBe(0);
    expect(secondSync.skippedUnchanged).toBe(3);

    // 3. Content edit triggers selective re-embedding of only the updated entry
    await clientA
      .from('timeline_entries')
      .update({ content: 'Updated Project Atlas architecture notes with pgvector HNSW tuning.' })
      .eq('id', entryAtlasId);

    const afterEditSync = await syncEntryEmbeddings(clientA, userAId, providerV1, { maxEntries: 25 });
    expect(afterEditSync.embedded).toBe(1);
    expect(afterEditSync.skippedUnchanged).toBe(2);

    // 4. Model version change triggers re-embedding
    const providerV2 = createSyntheticTestProvider({ embeddingModel: 'test-embed-v2' });
    const afterUpgradeSync = await syncEntryEmbeddings(clientA, userAId, providerV2, {
      maxEntries: 25,
    });
    expect(afterUpgradeSync.embedded).toBe(3);
    expect(afterUpgradeSync.model).toBe('test-embed-v2');

    // 5. Cross-account isolation: Account B cannot read Account A's embeddings, attach to A's entry, or retrieve via hybrid_search_memories
    const { data: bReadEmbeddings } = await clientB.from('ai_embeddings').select('id');
    expect(bReadEmbeddings).toEqual([]);

    const { error: bInsertForeignErr } = await clientB.from('ai_embeddings').insert({
      user_id: userBId,
      timeline_entry_id: entryAtlasId,
      embedding_model: 'malicious',
      content_hash: 'deadbeefdeadbeef',
    });
    expect(bInsertForeignErr).not.toBeNull();

    const bRetrieval = await retrieveGroundedMemoryContext(clientB, userBId, {
      query: 'Project Atlas architecture',
      provider: providerV2,
    });
    expect(bRetrieval.sources).toHaveLength(0);

    // 6. Hard-deleting timeline entry cascades deletion of its embedding row
    await clientA.from('timeline_entries').delete().eq('id', entryToDeleteId);
    const { data: deletedEmbed } = await clientA
      .from('ai_embeddings')
      .select('id')
      .eq('timeline_entry_id', entryToDeleteId);
    expect(deletedEmbed).toEqual([]);
  }, 30_000);

  it('runs all 6 AI services grounded in live DB records, strips hallucinated citations, and invalidates summary cache on change', async () => {
    const provider = createSyntheticTestProvider({
      embeddingModel: 'test-embed-v2',
      injectHallucinatedCitation: true,
    });

    // SERVICE 1: Capture parser (deterministic high-confidence + AI refinement on ambiguous date)
    const detCapture = await parseIntelligentCapture(
      clientA,
      userAId,
      { input: 'Tomorrow at 9am remind me to review Project Atlas #atlas', useAi: true },
      provider
    );
    expect(detCapture.parserSource).toBe('deterministic');
    expect(detCapture.shouldCreateReminder).toBe(true);
    expect(detCapture.requiresConfirmation).toBe(true);

    const aiCapture = await parseIntelligentCapture(
      clientA,
      userAId,
      { input: 'Sometime next week remind me to follow up with advisor', useAi: true },
      provider
    );
    expect(aiCapture.parserSource).toBe('hybrid_ai');
    expect(aiCapture.isAmbiguousDate).toBe(true);
    expect(aiCapture.clarificationQuestion).toBeTruthy();

    // SERVICE 2: Personal Memory Assistant (citations verified, hallucinated ID stripped, archive policy enforced, empty retrieval honest)
    const assistantRes = await askPersonalMemoryAssistant(
      clientA,
      userAId,
      { question: 'What did I record about Project Atlas architecture?', includeArchived: false },
      provider
    );
    expect(assistantRes.insufficientEvidence).toBe(false);
    expect(assistantRes.citations.length).toBeGreaterThan(0);
    expect(assistantRes.groundingAudit.droppedHallucinatedSourceIds).toContain(
      '99999999-9999-4999-8999-999999999999'
    );
    expect(assistantRes.groundingAudit.downgradedClaimCount).toBe(1);
    expect(assistantRes.citations.some((c) => c.sourceId === entryArchivedId)).toBe(false);

    // Empty retrieval honesty (query with no matching user records)
    const emptyRes = await askPersonalMemoryAssistant(
      clientA,
      userAId,
      { question: 'quantum submarine telemetry 1984', includeArchived: false },
      { ...provider, embeddingModel: null }
    );
    expect(emptyRes.insufficientEvidence).toBe(true);
    expect(emptyRes.citations).toHaveLength(0);

    // Archived record policy check
    const archivedExcluded = await retrieveGroundedMemoryContext(clientA, userAId, {
      query: 'Kyoto travel',
      includeArchived: false,
    });
    expect(archivedExcluded.sources.some((s) => s.sourceId === entryArchivedId)).toBe(false);

    const archivedIncluded = await retrieveGroundedMemoryContext(clientA, userAId, {
      query: 'Kyoto travel',
      includeArchived: true,
    });
    expect(archivedIncluded.sources.some((s) => s.sourceId === entryArchivedId)).toBe(true);

    // SERVICE 3: Related Memory Discovery + persistent dismissal
    const relatedBefore = await discoverRelatedMemories(
      clientA,
      userAId,
      { entryId: entryAtlasId, limit: 5, includeArchived: false, minScore: 0.1 },
      provider
    );
    expect(relatedBefore.related.some((r) => r.entryId === entryProposalId)).toBe(true);

    await dismissRelatedMemory(clientA, userAId, {
      sourceEntryId: entryAtlasId,
      targetEntryId: entryProposalId,
    });

    const relatedAfter = await discoverRelatedMemories(
      clientA,
      userAId,
      { entryId: entryAtlasId, limit: 5, includeArchived: false, minScore: 0.1 },
      provider
    );
    expect(relatedAfter.related.some((r) => r.entryId === entryProposalId)).toBe(false);

    // SERVICE 4: Daily Reflection Assistant
    const reflectionRes = await assistDailyReflection(
      clientA,
      userAId,
      { date: todayYmd, draftHighlight: 'Reviewed Project Atlas milestones.' },
      provider
    );
    expect(reflectionRes.suggestedQuestions.length).toBeGreaterThan(0);
    expect(reflectionRes.citations.length).toBeGreaterThan(0);

    // SERVICE 5: Weekly Summary + Per-User Cache Hit + Automatic Cache Invalidation on Record Change
    const sum1 = await generatePeriodSummary(
      clientA,
      userAId,
      { periodType: 'weekly', anchorDate: todayYmd, forceRefresh: false },
      provider
    );
    expect(sum1.cached).toBe(false);
    expect(sum1.verifiedObservations.length).toBeGreaterThan(0);

    const sum2 = await generatePeriodSummary(
      clientA,
      userAId,
      { periodType: 'weekly', anchorDate: todayYmd, forceRefresh: false },
      provider
    );
    expect(sum2.cached).toBe(true);

    // Account B cannot read Account A's cached summary
    const { data: bCache } = await clientB.from('ai_summary_cache').select('id');
    expect(bCache).toEqual([]);

    // Adding a new record changes source_fingerprint and automatically invalidates cache
    await clientA.from('timeline_entries').insert({
      user_id: userAId,
      type: 'milestone',
      title: 'Project Atlas Milestone Signed Off',
      content: 'Signed off semantic memory verification.',
      status: 'completed',
      start_at: new Date().toISOString(),
      timezone: 'UTC',
    });

    const sum3 = await generatePeriodSummary(
      clientA,
      userAId,
      { periodType: 'weekly', anchorDate: todayYmd, forceRefresh: false },
      provider
    );
    expect(sum3.cached).toBe(false);

    // SERVICE 6: Goal Insights + Persist Approval-Gated Suggestion
    const goalRes = await generateGoalInsights(
      clientA,
      userAId,
      { persistSuggestions: true, staleThresholdDays: 14 },
      provider
    );
    expect(goalRes.goalSnapshots.some((g) => g.goalId === goalAtlasId && g.progressPercent === 45)).toBe(
      true
    );
    expect(goalRes.proposedNextSteps[0]?.persistedSuggestionId).toBeTruthy();
  }, 45_000);

  it('enforces approval-gated atomic suggestion execution, prevents duplicate execution, and isolates cross-account access', async () => {
    const sug1 = await createPendingAiSuggestion(clientA, userAId, {
      suggestionType: 'contextual_reminder',
      actionType: 'create_reminder',
      title: 'Approved Atlas Checklist Reminder',
      rationale: 'Grounded in Project Atlas review.',
      sourceEntryIds: [entryAtlasId],
      proposedPayload: {
        title: 'Approved Atlas Checklist Reminder',
        description: 'Review launch readiness.',
        scheduledAt: new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString(),
      },
    });

    // Cross-account approval attempt by Account B MUST fail
    await expect(decideAiSuggestion(clientB, userBId, sug1.id, 'approve')).rejects.toThrowError(
      AiServiceError
    );

    // Account A approves -> atomically applied once & creates reminder with source = ai_approved
    const approved = await decideAiSuggestion(clientA, userAId, sug1.id, 'approve');
    expect(approved.executionStatus).toBe('applied');
    expect(approved.appliedResult?.kind).toBe('reminder');

    // Duplicate approval MUST be rejected (no duplicate reminder!)
    await expect(decideAiSuggestion(clientA, userAId, sug1.id, 'approve')).rejects.toMatchObject({
      httpStatus: 409,
    });

    const { data: remindersCreated } = await clientA
      .from('reminders')
      .select('id, source')
      .eq('user_id', userAId)
      .eq('title', 'Approved Atlas Checklist Reminder');
    expect(remindersCreated).toHaveLength(1);
    expect(remindersCreated?.[0]?.source).toBe('ai_approved');

    // Rejection path
    const sug2 = await createPendingAiSuggestion(clientA, userAId, {
      suggestionType: 'contextual_reminder',
      actionType: 'create_reminder',
      title: 'Rejected Suggestion',
      rationale: 'Optional suggestion.',
      proposedPayload: { title: 'Should never be created' },
    });

    const rejected = await decideAiSuggestion(clientA, userAId, sug2.id, 'reject');
    expect(rejected.executionStatus).toBe('rejected');

    // Verify usage logs exist for Account A, are invisible to Account B, and contain zero private memory text
    const { data: logsA } = await clientA.from('ai_usage_logs').select('*').eq('user_id', userAId);
    expect((logsA ?? []).length).toBeGreaterThan(0);
    expect(JSON.stringify(logsA)).not.toContain('Project Atlas');

    const { data: logsB } = await clientB.from('ai_usage_logs').select('*');
    expect(logsB).toEqual([]);
  }, 30_000);
});
