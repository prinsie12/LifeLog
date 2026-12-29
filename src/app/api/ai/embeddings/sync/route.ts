import { NextResponse, type NextRequest } from 'next/server';
import { z, ZodError } from 'zod';
import { authenticateApiRequest } from '@/lib/supabase/request-auth';
import {
  MAX_EMBEDDING_SYNC_BATCH,
  syncEntryEmbeddings,
} from '@/services/ai/embeddings';
import { assertAiAccess, serializeAiError } from '@/services/ai/guard';
import { getConfiguredAiProvider } from '@/services/ai/provider';

export const dynamic = 'force-dynamic';

const syncEmbeddingsRequestSchema = z.object({
  entryIds: z.array(z.string().uuid()).max(MAX_EMBEDDING_SYNC_BATCH).optional(),
  includeArchived: z.boolean().optional().default(false),
  maxEntries: z.coerce.number().int().min(1).max(MAX_EMBEDDING_SYNC_BATCH).optional(),
});

export async function POST(request: NextRequest) {
  const auth = await authenticateApiRequest(request);
  if (!auth) {
    return NextResponse.json(
      { error: 'Authentication required.', code: 'UNAUTHORIZED' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    await assertAiAccess(auth.supabase, auth.user.id, { operation: 'embedding' });
    const raw = await request.text();
    const body = raw.trim().length > 0 ? JSON.parse(raw) : {};
    const parsed = syncEmbeddingsRequestSchema.parse(body);
    const provider = getConfiguredAiProvider();

    const result = await syncEntryEmbeddings(auth.supabase, auth.user.id, provider, parsed);
    return NextResponse.json(result, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message ?? 'Invalid request payload.', code: 'VALIDATION_ERROR' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    const mapped = serializeAiError(error);
    return NextResponse.json(mapped.body, {
      status: mapped.status,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
