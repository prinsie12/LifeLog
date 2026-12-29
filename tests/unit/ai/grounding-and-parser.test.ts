import { describe, expect, it } from 'vitest';
import { parseCaptureDeterministically } from '@/lib/capture/deterministic-parser';
import type { MemorySourceReference } from '@/lib/ai/memory-retrieval';
import {
  buildEntryEmbeddingDocument,
  computeEmbeddingContentHash,
  formatPgVectorLiteral,
} from '@/services/ai/embeddings';
import {
  detectSourceContradictions,
  verifyCitationIds,
  verifyGroundedResponse,
} from '@/services/ai/grounding';
import { EMBEDDING_VECTOR_DIMENSIONS } from '@/services/ai/provider';
import { computePeriodBounds } from '@/services/ai/services/period-summary';

describe('Stage N3 Grounding Verification Contract', () => {
  const realSources: MemorySourceReference[] = [
    {
      sourceId: 'entry-1',
      sourceType: 'timeline_entry',
      title: 'Project Atlas Kickoff',
      date: '2026-11-04T09:00:00.000Z',
      excerpt: 'Reviewed architecture milestones for Project Atlas.',
      tags: ['work', 'atlas'],
      relevanceScore: 0.92,
      matchSignals: ['semantic', 'full_text'],
      entryType: 'event',
      status: 'completed',
    },
    {
      sourceId: 'entry-2',
      sourceType: 'timeline_entry',
      title: 'Project Atlas Kickoff',
      date: '2026-11-05T10:00:00.000Z',
      excerpt: 'Rescheduled follow-up.',
      tags: ['work'],
      relevanceScore: 0.78,
      matchSignals: ['full_text'],
      entryType: 'activity',
      status: 'skipped',
    },
  ];

  it('keeps verified source IDs and strips hallucinated identifiers', () => {
    const result = verifyCitationIds(['entry-1', 'fake-uuid-999', 'entry-1'], realSources);
    expect(result.validIds).toEqual(['entry-1']);
    expect(result.droppedHallucinatedIds).toEqual(['fake-uuid-999']);
    expect(result.verifiedCitations).toHaveLength(1);
    expect(result.verifiedCitations[0]?.title).toBe('Project Atlas Kickoff');
  });

  it('downgrades uncited verified_record claims so unsupported claims cannot pass as verified', () => {
    const report = verifyGroundedResponse(
      [
        {
          statement: 'Project Atlas kicked off on November 4.',
          epistemicLabel: 'verified_record',
          sourceIds: ['entry-1'],
        },
        {
          statement: 'You moved to Tokyo in June.',
          epistemicLabel: 'verified_record',
          sourceIds: ['hallucinated-source-id'],
        },
      ],
      ['entry-1', 'hallucinated-source-id'],
      realSources
    );

    expect(report.insufficientEvidence).toBe(false);
    expect(report.droppedHallucinatedSourceIds).toEqual(['hallucinated-source-id']);
    expect(report.downgradedClaimCount).toBe(1);
    expect(report.verifiedClaims[0]?.epistemicLabel).toBe('verified_record');
    expect(report.verifiedClaims[1]?.epistemicLabel).toBe('uncertain_inference');
    expect(report.verifiedClaims[1]?.downgradedFromVerified).toBe(true);
  });

  it('marks empty retrieval as insufficientEvidence and missing_information', () => {
    const report = verifyGroundedResponse(
      [
        {
          statement: 'Claim with no backing sources.',
          epistemicLabel: 'verified_record',
          sourceIds: ['nonexistent'],
        },
      ],
      ['nonexistent'],
      []
    );

    expect(report.insufficientEvidence).toBe(true);
    expect(report.verifiedCitations).toHaveLength(0);
    expect(report.verifiedClaims[0]?.epistemicLabel).toBe('missing_information');
  });

  it('detects status contradictions across retrieved records', () => {
    const notes = detectSourceContradictions(realSources);
    expect(notes.length).toBeGreaterThan(0);
    expect(notes[0]).toContain('project atlas kickoff');
  });
});

describe('Stage N3 Deterministic Natural-Language Capture Parser', () => {
  const refNow = new Date('2026-12-28T08:00:00.000Z'); // Monday

  it('parses explicit reminder with date, time, hashtags, and preserves original input', () => {
    const parsed = parseCaptureDeterministically(
      'Tomorrow at 3pm remind me to review my project proposal #work #atlas',
      refNow
    );

    expect(parsed.intent).toBe('reminder');
    expect(parsed.shouldCreateReminder).toBe(true);
    expect(parsed.hasExplicitDate).toBe(true);
    expect(parsed.hasExplicitTime).toBe(true);
    expect(parsed.isAmbiguousDate).toBe(false);
    expect(parsed.title).toBe('Review my project proposal');
    expect(parsed.originalInput).toBe(
      'Tomorrow at 3pm remind me to review my project proposal #work #atlas'
    );
    expect(parsed.suggestedTags).toContain('work');
    expect(parsed.suggestedTags).toContain('atlas');
    expect(parsed.scheduledAt).not.toBeNull();
  });

  it('flags ambiguous timeframes for explicit user clarification', () => {
    const parsed = parseCaptureDeterministically(
      'Sometime next week remind me to call the dentist',
      refNow
    );

    expect(parsed.shouldCreateReminder).toBe(true);
    expect(parsed.isAmbiguousDate).toBe(true);
    expect(parsed.scheduledAt).toBeNull();
    expect(parsed.ambiguityReason).toBeTruthy();
  });

  it('detects goal, milestone, reflection, and plain memory intents cleanly', () => {
    expect(parseCaptureDeterministically('Goal: Run a half marathon in October', refNow).intent).toBe(
      'goal'
    );
    expect(parseCaptureDeterministically('Milestone: Completed database migration', refNow).intent).toBe(
      'milestone'
    );
    expect(parseCaptureDeterministically('Grateful for a quiet evening walk', refNow).intent).toBe(
      'reflection'
    );
    expect(
      parseCaptureDeterministically('Coffee with Maya near the harbor', refNow).intent
    ).toBe('memory');
  });
});

describe('Stage N3 Embedding Helpers & Summary Boundaries', () => {
  it('computes deterministic SHA-256 content hashes and formats 1536-dim pgvector literals', () => {
    const doc = buildEntryEmbeddingDocument({
      id: 'e1',
      type: 'memory',
      title: 'Autumn hike',
      content: 'Walked 8km along the ridge trail.',
      collection: 'Outdoors',
      start_at: '2026-10-12T10:00:00.000Z',
      tags: ['hiking', 'nature'],
    });
    expect(doc).toContain('Title: Autumn hike');
    expect(doc).toContain('Tags: hiking, nature');

    const h1 = computeEmbeddingContentHash(doc);
    const h2 = computeEmbeddingContentHash(doc);
    expect(h1).toBe(h2);
    expect(h1).toHaveLength(64);

    const vec = Array.from({ length: EMBEDDING_VECTOR_DIMENSIONS }, (_, idx) =>
      idx === 0 ? 0.5 : 0
    );
    const literal = formatPgVectorLiteral(vec);
    expect(literal.startsWith('[0.5,0,')).toBe(true);
    expect(literal.endsWith(']')).toBe(true);
  });

  it('computes exact weekly and monthly period bounds', () => {
    const weekly = computePeriodBounds('weekly', '2026-12-28');
    expect(weekly.periodStart).toBe('2026-12-22');
    expect(weekly.periodEnd).toBe('2026-12-28');

    const monthly = computePeriodBounds('monthly', '2026-02-15');
    expect(monthly.periodStart).toBe('2026-02-01');
    expect(monthly.periodEnd).toBe('2026-02-28');
  });
});
