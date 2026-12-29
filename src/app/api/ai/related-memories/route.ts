import { NextResponse, type NextRequest } from 'next/server';
import { ZodError } from 'zod';
import { authenticateApiRequest } from '@/lib/supabase/request-auth';
import { serializeAiError } from '@/services/ai/guard';
import {
  discoverRelatedMemories,
  relatedMemoriesRequestSchema,
} from '@/services/ai/services/related-memories';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const auth = await authenticateApiRequest(request);
  if (!auth) {
    return NextResponse.json(
      { error: 'Authentication required.', code: 'UNAUTHORIZED' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const searchParams = request.nextUrl.searchParams;
    const parsed = relatedMemoriesRequestSchema.parse({
      entryId: searchParams.get('entryId') ?? '',
      limit: searchParams.get('limit') ? Number(searchParams.get('limit')) : undefined,
      includeArchived: searchParams.get('includeArchived') === 'true',
    });

    const result = await discoverRelatedMemories(auth.supabase, auth.user.id, parsed);
    return NextResponse.json(result, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message ?? 'Invalid query parameters.', code: 'VALIDATION_ERROR' },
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
