import type { MemorySourceReference } from '@/lib/ai/memory-retrieval';

export type EpistemicLabel =
  | 'verified_record'
  | 'reasonable_interpretation'
  | 'uncertain_inference'
  | 'missing_information';

export interface GroundedClaimInput {
  statement: string;
  epistemicLabel: EpistemicLabel;
  sourceIds: string[];
}

export interface VerifiedGroundedClaim {
  statement: string;
  epistemicLabel: EpistemicLabel;
  sourceIds: string[];
  downgradedFromVerified: boolean;
}

export interface GroundingVerificationReport {
  verifiedClaims: VerifiedGroundedClaim[];
  verifiedCitations: MemorySourceReference[];
  droppedHallucinatedSourceIds: string[];
  downgradedClaimCount: number;
  insufficientEvidence: boolean;
  contradictionNotes: string[];
}

/**
 * Resolves and validates cited IDs strictly against the retrieved user-owned source set.
 * Any fabricated, unretrieved, or malformed ID is removed and reported.
 */
export function verifyCitationIds(
  citedIds: string[],
  allowedSources: MemorySourceReference[]
): {
  verifiedCitations: MemorySourceReference[];
  validIds: string[];
  droppedHallucinatedIds: string[];
} {
  const sourceById = new Map(allowedSources.map((s) => [s.sourceId, s]));
  const seen = new Set<string>();
  const verifiedCitations: MemorySourceReference[] = [];
  const validIds: string[] = [];
  const droppedHallucinatedIds: string[] = [];

  for (const rawId of citedIds) {
    const id = rawId.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);

    const found = sourceById.get(id);
    if (found) {
      verifiedCitations.push(found);
      validIds.push(found.sourceId);
    } else {
      droppedHallucinatedIds.push(id);
    }
  }

  return { verifiedCitations, validIds, droppedHallucinatedIds };
}

/**
 * Detects simple factual contradictions across retrieved records (e.g., same title recorded
 * simultaneously as completed and skipped/planned across records) so the assistant can surface
 * uncertainty transparently instead of guessing.
 */
export function detectSourceContradictions(sources: MemorySourceReference[]): string[] {
  const statusesByTitle = new Map<string, Set<string>>();
  for (const src of sources) {
    if (!src.status) continue;
    const key = src.title.trim().toLowerCase();
    if (!key) continue;
    const set = statusesByTitle.get(key) ?? new Set<string>();
    set.add(src.status);
    statusesByTitle.set(key, set);
  }

  const notes: string[] = [];
  for (const [titleKey, statuses] of statusesByTitle.entries()) {
    if (statuses.has('completed') && (statuses.has('skipped') || statuses.has('planned'))) {
      notes.push(
        `Multiple records for "${titleKey}" have differing statuses (${Array.from(statuses).join(', ')}).`
      );
    }
  }
  return notes;
}

/**
 * Enforces LIFELOG's grounding contract over structured AI claims:
 * 1. Strips all hallucinated / unretrieved source IDs.
 * 2. Prevents any uncited claim from carrying `verified_record` status.
 * 3. Guarantees `insufficientEvidence = true` whenever zero retrieved records support the response.
 */
export function verifyGroundedResponse(
  claims: GroundedClaimInput[],
  topLevelCitedIds: string[],
  allowedSources: MemorySourceReference[]
): GroundingVerificationReport {
  const droppedSet = new Set<string>();
  const verifiedSourceMap = new Map<string, MemorySourceReference>();
  let downgradedClaimCount = 0;

  const topCheck = verifyCitationIds(topLevelCitedIds, allowedSources);
  for (const id of topCheck.droppedHallucinatedIds) droppedSet.add(id);
  for (const src of topCheck.verifiedCitations) verifiedSourceMap.set(src.sourceId, src);

  const verifiedClaims: VerifiedGroundedClaim[] = [];

  for (const claim of claims) {
    const statement = claim.statement.trim();
    if (!statement) continue;

    const check = verifyCitationIds(claim.sourceIds, allowedSources);
    for (const id of check.droppedHallucinatedIds) droppedSet.add(id);
    for (const src of check.verifiedCitations) verifiedSourceMap.set(src.sourceId, src);

    if (allowedSources.length === 0) {
      const wasVerified = claim.epistemicLabel === 'verified_record';
      if (wasVerified) downgradedClaimCount += 1;
      verifiedClaims.push({
        statement,
        epistemicLabel: 'missing_information',
        sourceIds: [],
        downgradedFromVerified: wasVerified,
      });
      continue;
    }

    if (claim.epistemicLabel === 'verified_record' && check.validIds.length === 0) {
      downgradedClaimCount += 1;
      verifiedClaims.push({
        statement,
        epistemicLabel: 'uncertain_inference',
        sourceIds: [],
        downgradedFromVerified: true,
      });
      continue;
    }

    verifiedClaims.push({
      statement,
      epistemicLabel: claim.epistemicLabel,
      sourceIds: check.validIds,
      downgradedFromVerified: false,
    });
  }

  const verifiedCitations = Array.from(verifiedSourceMap.values());
  const insufficientEvidence = allowedSources.length === 0 || verifiedCitations.length === 0;
  const contradictionNotes = detectSourceContradictions(allowedSources);

  return {
    verifiedClaims,
    verifiedCitations,
    droppedHallucinatedSourceIds: Array.from(droppedSet),
    downgradedClaimCount,
    insufficientEvidence,
    contradictionNotes,
  };
}
