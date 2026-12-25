import { NextResponse, type NextRequest } from 'next/server';
import { POST as chatPost } from '../chat/route';
import {
  applyCorsHeaders,
  buildGatewayCorsHeaders,
  enforceRouteRateLimit,
  isCorsOriginAllowed,
} from '@/lib/victor/gateway-core';

export const dynamic = 'force-dynamic';

export async function OPTIONS(request: NextRequest) {
  const origin = request.headers.get('origin');
  let requestOrigin: string | null = null;
  try {
    requestOrigin = new URL(request.url).origin;
  } catch {
    requestOrigin = null;
  }
  if (origin && !isCorsOriginAllowed(origin, requestOrigin)) {
    return NextResponse.json({ error: 'Origin not allowed' }, { status: 403 });
  }
  return NextResponse.json({ status: 'ok' }, { headers: buildGatewayCorsHeaders(request) });
}

export async function GET(request: NextRequest) {
  const corsHeaders = buildGatewayCorsHeaders(request);
  const limited = enforceRouteRateLimit(request, {
    routeKey: 'victor:gateway:get',
    maxRequests: 60,
    windowMs: 60_000,
    headers: corsHeaders,
  });
  if (limited) return limited;

  return NextResponse.json(
    {
      name: 'Victor Noctis Gateway',
      version: '2.1.0',
      status: 'ONLINE',
      authoritativeRoute: '/api/victor/chat',
      requiresAuth: true,
      supportedTransports: ['json', 'sse'],
    },
    { headers: corsHeaders }
  );
}

/**
 * Delegates directly to the authoritative authenticated /api/victor/chat gateway
 * so all clients share identical auth, memory, RAG, VTE, and conversation persistence.
 */
export async function POST(request: NextRequest) {
  const response = await chatPost(request);
  const headers = applyCorsHeaders(new Headers(response.headers), request);
  return new NextResponse(response.body, {
    status: response.status,
    headers,
  });
}
