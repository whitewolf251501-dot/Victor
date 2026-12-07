import { NextResponse, type NextRequest } from 'next/server';
import { POST as chatPost } from '../chat/route';
import { GATEWAY_CORS_HEADERS, applyCorsHeaders } from '@/lib/victor/gateway-core';

export const dynamic = 'force-dynamic';

export async function OPTIONS() {
  return NextResponse.json({ status: 'ok' }, { headers: GATEWAY_CORS_HEADERS });
}

export async function GET() {
  return NextResponse.json(
    {
      name: 'Victor Noctis Gateway',
      version: '2.1.0',
      status: 'ONLINE',
      authoritativeRoute: '/api/victor/chat',
      requiresAuth: true,
      supportedTransports: ['json', 'sse'],
    },
    { headers: GATEWAY_CORS_HEADERS }
  );
}

/**
 * Delegates directly to the authoritative authenticated /api/victor/chat gateway
 * so all clients share identical auth, memory, RAG, VTE, and conversation persistence.
 */
export async function POST(request: NextRequest) {
  const response = await chatPost(request);
  const headers = applyCorsHeaders(new Headers(response.headers));
  return new NextResponse(response.body, {
    status: response.status,
    headers,
  });
}
