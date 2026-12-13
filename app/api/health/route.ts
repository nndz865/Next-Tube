import { NextResponse } from 'next/server';

const PROCESS_STARTED_AT = Date.now();

export const dynamic = 'force-dynamic';

/**
 * Lightweight production healthcheck endpoint for uptime monitoring.
 * Exposes strictly non-sensitive operational metadata (no secrets or env values).
 */
export async function GET() {
  return NextResponse.json(
    {
      status: 'ok',
      app: 'NextTube',
      version: '2.12.0',
      uptimeSeconds: Math.floor((Date.now() - PROCESS_STARTED_AT) / 1000),
      timestamp: new Date().toISOString(),
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store, max-age=0',
      },
    }
  );
}
