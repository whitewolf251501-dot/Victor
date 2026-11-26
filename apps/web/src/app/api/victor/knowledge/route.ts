import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { KnowledgeIngestor, HybridRetriever } from '@victor/core';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized: Session required to access Victor knowledge base.' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const query = searchParams.get('query') || searchParams.get('q');

    // If query provided, execute RAG retrieval test
    if (query && query.trim().length > 0) {
      const retriever = new HybridRetriever(supabase as any);
      const results = await retriever.searchKnowledge(user.id, query.trim(), { limit: 5 });
      return NextResponse.json({
        query: query.trim(),
        results,
        count: results.length,
        retrievedAt: new Date().toISOString(),
      });
    }

    // Otherwise, list documents
    const { data: documents, error: docError } = await supabase
      .from('knowledge_documents')
      .select('id, title, source_uri, mime_type, content_hash, chunk_count, created_at, updated_at')
      .eq('owner_id', user.id)
      .order('created_at', { ascending: false });

    if (docError) {
      return NextResponse.json({ error: docError.message }, { status: 500 });
    }

    return NextResponse.json({
      documents: documents || [],
      count: documents?.length || 0,
      status: 'healthy',
      indexInfo: {
        vectorStore: 'Supabase Postgres pgvector',
        embeddingModel: 'text-embedding-004',
        dimensions: 768,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized: Session required to ingest knowledge.' },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const { title, content, sourceUri, mimeType } = body;

    if (!title || typeof title !== 'string' || title.trim().length === 0) {
      return NextResponse.json({ error: 'Document title is required.' }, { status: 400 });
    }

    if (!content || typeof content !== 'string' || content.trim().length === 0) {
      return NextResponse.json({ error: 'Document content is required.' }, { status: 400 });
    }

    const ingestor = new KnowledgeIngestor(supabase as any);
    const doc = await ingestor.ingestDocument({
      ownerId: user.id,
      title: title.trim(),
      content: content.trim(),
      sourceUri: sourceUri?.trim(),
      mimeType: mimeType || 'text/plain',
    });

    return NextResponse.json({
      document: doc,
      status: 'ingested',
      message: `Document '${doc.title}' ingested into ${doc.chunkCount} indexed vector chunks.`,
    }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to ingest document' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'id query param is required' }, { status: 400 });
    }

    const { error: deleteError } = await supabase
      .from('knowledge_documents')
      .delete()
      .eq('id', id)
      .eq('owner_id', user.id);

    if (deleteError) {
      return NextResponse.json({ error: deleteError.message }, { status: 500 });
    }

    return NextResponse.json({ deleted: true, id });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
