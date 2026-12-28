import { NextResponse } from 'next/server';
import { getIntegrationReadiness } from '@/lib/env.server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const integrations = getIntegrationReadiness();

  return NextResponse.json(
    {
      status: 'ok',
      service: 'lifelog',
      phase: 1,
      timestamp: new Date().toISOString(),
      integrations,
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store',
      },
    }
  );
}
