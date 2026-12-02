import { NextResponse, type NextRequest } from 'next/server';
import { POST as chatPost } from '../chat/route';

export const dynamic = 'force-dynamic';

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };
}

export async function OPTIONS() {
  return NextResponse.json({ status: 'ok' }, { headers: corsHeaders() });
}

export async function GET() {
  return NextResponse.json(
    {
      name: 'Victor Noctis Gateway',
      version: '2.1.0',
      status: 'ONLINE',
      authoritativeRoute: '/api/victor/chat',
      requiresAuth: true,
    },
    { headers: corsHeaders() }
  );
}

/**
 * Delegates directly to the authoritative authenticated /api/victor/chat gateway
 * so all clients share identical auth, memory, RAG, VTE, and conversation persistence.
 */
export async function POST(request: NextRequest) {
  const response = await chatPost(request);
  const headers = new Headers(response.headers);
  Object.entries(corsHeaders()).forEach(([k, v]) => headers.set(k, v));
  return new NextResponse(response.body, {
    status: response.status,
    headers,
  });
}
