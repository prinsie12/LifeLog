# LIFELOG — Grounding & Citation Verification Contract

## 1. Core Principle

**Personal records in PostgreSQL are the sole source of truth.** AI may synthesize, organize, and connect retrieved records, but must never fabricate dates, events, goals, emotions, or personal history.

## 2. Verification Pipeline (`src/services/ai/grounding.ts`)

Every retrieved record is passed to the AI with an explicit `sourceId=<uuid>` header (`formatMemorySourcesForPrompt`). After Zod schema parsing of the AI's structured JSON output, LIFELOG executes deterministic server-side grounding checks:

1. **Citation ID Allowlist (`verifyCitationIds`):**
   - Every `sourceId` returned by the model is checked against the exact `Map<sourceId, MemorySourceReference>` retrieved for that authenticated request.
   - Any ID not present in the retrieved set is stripped and logged in `groundingAudit.droppedHallucinatedSourceIds`.
   - Displayed titles, dates, and excerpts are always reconstructed from the authoritative database records — never trusting the model's paraphrased dates or titles.
2. **Epistemic Label Enforcement (`verifyGroundedResponse`):**
   - Supported epistemic labels: `verified_record`, `reasonable_interpretation`, `uncertain_inference`, `missing_information`.
   - If a claim is labeled `verified_record` yet has **zero** valid retrieved `sourceIds` after ID filtering, LIFELOG automatically downgrades it to `uncertain_inference` (`downgradedFromVerified: true`) and increments `downgradedClaimCount`.
   - In Weekly/Monthly summaries, `verifiedObservations` with zero valid citations are dropped before returning or caching.
3. **Empty Retrieval / Insufficient Evidence Guard:**
   - When retrieval returns `0` records for a question or period, LIFELOG short-circuits before calling the LLM and returns an explicit `insufficientEvidence: true` response explaining that no matching personal records exist.
   - If all model citations fail verification, the final answer is replaced with an explicit insufficient-evidence message.
4. **Contradiction Detection (`detectSourceContradictions`):**
   - When multiple retrieved records share a title with conflicting statuses (e.g., `completed` and `skipped`/`planned`), LIFELOG surfaces a transparent `contradictionNotes` entry rather than silently picking one.
