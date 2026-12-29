import { NextResponse, type NextRequest } from 'next/server';
import { z, ZodError } from 'zod';
import { authenticateApiRequest } from '@/lib/supabase/request-auth';
import { serializeAiError } from '@/services/ai/guard';
import {
  decideAiSuggestion,
  suggestionDecisionRequestSchema,
} from '@/services/ai/suggestions';

export const dynamic = 'force-dynamic';

const uuidSchema = z.string().uuid('Valid suggestion ID is required.');

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateApiRequest(request);
  if (!auth) {
    return NextResponse.json(
      { error: 'Authentication required.', code: 'UNAUTHORIZED' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const { id } = await context.params;
    const suggestionId = uuidSchema.parse(id);
    const body = await request.json();
    const { decision } = suggestionDecisionRequestSchema.parse(body);

    const result = await decideAiSuggestion(auth.supabase, auth.user.id, suggestionId, decision);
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
