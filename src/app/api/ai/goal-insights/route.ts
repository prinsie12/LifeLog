import { NextResponse, type NextRequest } from 'next/server';
import { ZodError } from 'zod';
import { authenticateApiRequest } from '@/lib/supabase/request-auth';
import { serializeAiError } from '@/services/ai/guard';
import {
  generateGoalInsights,
  goalInsightsRequestSchema,
} from '@/services/ai/services/goal-insights';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const auth = await authenticateApiRequest(request);
  if (!auth) {
    return NextResponse.json(
      { error: 'Authentication required.', code: 'UNAUTHORIZED' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const raw = await request.text();
    const body = raw.trim().length > 0 ? JSON.parse(raw) : {};
    const parsed = goalInsightsRequestSchema.parse(body);
    const result = await generateGoalInsights(auth.supabase, auth.user.id, parsed);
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
