import { NextResponse, NextRequest } from 'next/server';
import {
  GET as knowledgeGet,
  PATCH as knowledgePatch,
  DELETE as knowledgeDelete,
} from '../route';

export const dynamic = 'force-dynamic';

/**
 * RESTful alias for /api/victor/knowledge?id=<id> so web and Android clients
 * can address knowledge documents directly by path ID.
 */
function withIdQuery(request: NextRequest, id: string): NextRequest {
  const url = new URL(request.url);
  url.searchParams.set('id', id);
  return new NextRequest(url.toString(), {
    method: request.method,
    headers: request.headers,
    body: request.body,
  });
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id) return NextResponse.json({ error: 'Document ID is required.' }, { status: 400 });
  return knowledgeGet(withIdQuery(request, id));
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id) return NextResponse.json({ error: 'Document ID is required.' }, { status: 400 });
  const raw = await request.json().catch(() => ({}));
  const url = new URL(request.url);
  url.searchParams.set('id', id);
  const patchedReq = new NextRequest(url.toString(), {
    method: 'PATCH',
    headers: request.headers,
    body: JSON.stringify({ ...raw, id }),
  });
  return knowledgePatch(patchedReq);
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id) return NextResponse.json({ error: 'Document ID is required.' }, { status: 400 });
  return knowledgeDelete(withIdQuery(request, id));
}
