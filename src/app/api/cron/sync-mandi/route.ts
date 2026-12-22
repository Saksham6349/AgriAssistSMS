import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';

function isAuthorizedCronRequest(authHeader: string | null, cronSecret: string | undefined): boolean {
  if (!cronSecret || !authHeader) {
    return false;
  }
  const expected = `Bearer ${cronSecret}`;
  const actualBuf = Buffer.from(authHeader);
  const expectedBuf = Buffer.from(expected);
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return timingSafeEqual(actualBuf, expectedBuf);
}

/**
 * Scheduled Cron Job Route Handler for Live Agmarknet Mandi Price Synchronization.
 * Fails closed: requires CRON_SECRET to be configured and sent as a Bearer token.
 *
 * GET /api/cron/sync-mandi
 */
export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  const cronSecret = process.env.CRON_SECRET;

  if (!isAuthorizedCronRequest(authHeader, cronSecret)) {
    return NextResponse.json({ error: 'Unauthorized cron invocation' }, { status: 401 });
  }

  const pythonApiUrl = process.env.ML_SERVICE_URL || 'http://localhost:8000';
  const mlApiKey = process.env.ML_SERVICE_API_KEY;
  const startTime = Date.now();

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (mlApiKey) {
      headers['X-API-Key'] = mlApiKey;
    }

    const res = await fetch(`${pythonApiUrl}/sync/agmarknet`, {
      method: 'POST',
      headers,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = await res.json();
      return NextResponse.json({
        success: true,
        pipeline: 'Agmarknet Sync Pipeline (Python Service)',
        elapsedMs: Date.now() - startTime,
        data,
      });
    }

    return NextResponse.json(
      {
        success: false,
        error: `ML service returned HTTP ${res.status}`,
        elapsedMs: Date.now() - startTime,
      },
      { status: 502 }
    );
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: 'ML service is unreachable. Sync did not execute.',
        timestamp: new Date().toISOString(),
        elapsedMs: Date.now() - startTime,
      },
      { status: 503 }
    );
  }
}
