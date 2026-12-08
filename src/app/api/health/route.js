import { NextResponse } from 'next/server';
import { RATE_LIMIT_POLICIES, enforceRateLimit } from '@/lib/server/rateLimit';

export async function GET(request) {
  const rateLimitError = enforceRateLimit(request, RATE_LIMIT_POLICIES.health);
  if (rateLimitError) return rateLimitError;

  return NextResponse.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'SwipeSense API',
  });
}
