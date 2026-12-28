import { NextResponse } from 'next/server';
import { getIntegrationReadiness } from '@/lib/env.server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const integrations = getIntegrationReadiness();

  return NextResponse.json(
    {
      status: 'ok',
      service: 'lifelog',
      version: '0.1.0',
      stage: 'N2',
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
