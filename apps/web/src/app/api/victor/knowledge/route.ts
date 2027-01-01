import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { KnowledgeIngestor, HybridRetriever, parseUploadedDocument, DocumentParseError } from '@victor/core';
import { normalizeProjectTag, parseProjectTag } from '@victor/shared';
import { authenticateRequest, createUserEmbeddingService, enforceRouteRateLimit } from '@/lib/victor/gateway-core';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user } = await authenticateRequest(request, supabase);

    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized: Session required to access Victor knowledge base.' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id')?.trim();
    const query = searchParams.get('query') || searchParams.get('q');
    const projectTag = searchParams.get('project')?.trim() || undefined;

    if (id) {
      const { data: doc, error: docErr } = await supabase
        .from('knowledge_documents')
        .select('id, title, source_uri, mime_type, content_hash, chunk_count, created_at, updated_at')
        .eq('id', id)
        .eq('owner_id', user.id)
        .maybeSingle();

      if (docErr) {
        return NextResponse.json({ error: docErr.message }, { status: 500 });
      }
      if (!doc) {
        return NextResponse.json({ error: 'Document not found.' }, { status: 404 });
      }

      const { data: chunks, error: chunkErr } = await supabase
        .from('knowledge_chunks')
        .select('chunk_index, content')
        .eq('document_id', id)
        .eq('owner_id', user.id)
        .order('chunk_index', { ascending: true });

      if (chunkErr) {
        return NextResponse.json({ error: chunkErr.message }, { status: 500 });
      }

      const fullContent = (chunks ?? []).map((c: { content: string }) => c.content).join('\n\n');
      return NextResponse.json({ document: doc, content: fullContent });
    }

    if (query && query.trim().length > 0) {
      const embedder = await createUserEmbeddingService(supabase, user.id);
      const queryEmb = embedder.isConfigured()
        ? (await embedder.embedText(query.trim()).catch(() => null))?.vector
        : undefined;

      const retriever = new HybridRetriever(supabase as any);
      const results = await retriever.searchKnowledge(user.id, query.trim(), {
        limit: 5,
        queryEmbedding: queryEmb,
        projectTag,
        includeDocumentMetadata: true,
      });

      return NextResponse.json({
        query: query.trim(),
        results,
        citations: HybridRetriever.toCitations(results),
        count: results.length,
        semanticEnabled: Boolean(queryEmb),
        retrievedAt: new Date().toISOString(),
      });
    }

    const { data: documents, error: docError } = await supabase
      .from('knowledge_documents')
      .select('id, title, source_uri, mime_type, content_hash, chunk_count, created_at, updated_at')
      .eq('owner_id', user.id)
      .order('created_at', { ascending: false });

    if (docError) {
      return NextResponse.json({ error: docError.message }, { status: 500 });
    }

    const normalizedProject = projectTag ? normalizeProjectTag(projectTag) : '';
    const filteredDocs = normalizedProject
      ? (documents || []).filter((d) => parseProjectTag(d.source_uri) === normalizedProject)
      : (documents || []);

    return NextResponse.json({
      documents: filteredDocs,
      count: filteredDocs.length,
      status: 'healthy',
      indexInfo: {
        vectorStore: 'Supabase Postgres Hybrid Vector + Keyword',
        embeddingModel: 'gemini-embedding-001',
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
    const { user } = await authenticateRequest(request, supabase);

    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized: Session required to ingest knowledge.' },
        { status: 401 }
      );
    }

    const rateLimited = enforceRouteRateLimit(request, {
      userId: user.id,
      routeKey: 'victor:knowledge',
      maxRequests: 20,
      windowMs: 60_000,
    });
    if (rateLimited) return rateLimited;

    let title: string | undefined;
    let content: string | undefined;
    let sourceUri: string | undefined;
    let mimeType: string | undefined;
    let projectTag: string | undefined;

    const contentType = request.headers.get('content-type') || '';
    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const uploaded = formData.get('file');
      if (!uploaded || !(uploaded instanceof File)) {
        return NextResponse.json({ error: 'Multipart upload requires a file field.' }, { status: 400 });
      }
      const bytes = new Uint8Array(await uploaded.arrayBuffer());
      const parsed = parseUploadedDocument({
        filename: uploaded.name,
        mimeType: uploaded.type,
        bytes,
      });
      const overrideTitle = formData.get('title');
      const formProject = formData.get('projectTag');
      const formSourceUri = formData.get('sourceUri');
      title =
        typeof overrideTitle === 'string' && overrideTitle.trim()
          ? overrideTitle.trim()
          : parsed.title;
      content = parsed.content;
      mimeType = parsed.mimeType;
      projectTag = typeof formProject === 'string' ? formProject.trim() : undefined;
      sourceUri =
        typeof formSourceUri === 'string' && formSourceUri.trim()
          ? formSourceUri.trim()
          : uploaded.name;
    } else {
      const body = (await request.json().catch(() => ({}))) as {
        title?: string;
        content?: string;
        sourceUri?: string;
        mimeType?: string;
        projectTag?: string;
      };
      title = body.title;
      content = body.content;
      sourceUri = body.sourceUri;
      mimeType = body.mimeType;
      projectTag = body.projectTag;
    }

    if (!title || typeof title !== 'string' || title.trim().length === 0) {
      return NextResponse.json({ error: 'Document title is required.' }, { status: 400 });
    }

    if (!content || typeof content !== 'string' || content.trim().length === 0) {
      return NextResponse.json({ error: 'Document content is required.' }, { status: 400 });
    }

    const normalizedProject = projectTag ? normalizeProjectTag(projectTag) : '';
    const resolvedSourceUri = normalizedProject
      ? `project://${normalizedProject}/${encodeURIComponent(sourceUri?.trim() || title.trim())}`
      : sourceUri?.trim();

    const embedder = await createUserEmbeddingService(supabase, user.id);
    const ingestor = new KnowledgeIngestor(supabase as any);
    const doc = await ingestor.ingestDocument({
      ownerId: user.id,
      title: title.trim(),
      content: content.trim(),
      sourceUri: resolvedSourceUri,
      mimeType: mimeType || 'text/plain',
      embedder: embedder.isConfigured() ? embedder : undefined,
    });

    return NextResponse.json(
      {
        document: doc,
        status: 'ingested',
        semanticIndexed: embedder.isConfigured(),
        message: `Document '${doc.title}' ingested into ${doc.chunkCount} indexed chunks.`,
      },
      { status: 201 }
    );
  } catch (err: any) {
    if (err instanceof DocumentParseError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json({ error: err.message || 'Failed to ingest document' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user } = await authenticateRequest(request, supabase);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      id?: string;
      title?: string;
      content?: string;
    };

    const id = body.id?.trim();
    if (!id) {
      return NextResponse.json({ error: 'Document id is required.' }, { status: 400 });
    }

    const { data: existing, error: fetchErr } = await supabase
      .from('knowledge_documents')
      .select('id, title, source_uri, mime_type')
      .eq('id', id)
      .eq('owner_id', user.id)
      .maybeSingle();

    if (fetchErr) {
      return NextResponse.json({ error: fetchErr.message }, { status: 500 });
    }
    if (!existing) {
      return NextResponse.json({ error: 'Document not found.' }, { status: 404 });
    }

    const nextTitle = body.title?.trim() || existing.title;
    const nextContent = typeof body.content === 'string' ? body.content.trim() : undefined;

    if (nextContent !== undefined && nextContent.length > 0) {
      // Atomic edit: ingest replacement FIRST so any failure keeps old doc and chunks intact.
      const embedder = await createUserEmbeddingService(supabase, user.id);
      const ingestor = new KnowledgeIngestor(supabase as any);
      const updatedDoc = await ingestor.ingestDocument({
        ownerId: user.id,
        title: nextTitle,
        content: nextContent,
        sourceUri: existing.source_uri ?? undefined,
        mimeType: existing.mime_type || 'text/plain',
        embedder: embedder.isConfigured() ? embedder : undefined,
      });

      if (updatedDoc.id === id) {
        // Content hash matched existing doc — update title in place without deleting chunks
        if (nextTitle !== existing.title) {
          const { error: titleErr } = await supabase
            .from('knowledge_documents')
            .update({ title: nextTitle, updated_at: new Date().toISOString() })
            .eq('id', id)
            .eq('owner_id', user.id);
          if (titleErr) {
            return NextResponse.json({ error: titleErr.message }, { status: 500 });
          }
          updatedDoc.title = nextTitle;
        }
        return NextResponse.json({
          updated: true,
          reindexed: false,
          document: updatedDoc,
        });
      }

      // Replacement doc committed cleanly — now safe to remove old chunks and document
      const { error: delChunkErr } = await supabase
        .from('knowledge_chunks')
        .delete()
        .eq('document_id', id)
        .eq('owner_id', user.id);
      if (delChunkErr) {
        return NextResponse.json({ error: delChunkErr.message }, { status: 500 });
      }
      const { error: delDocErr } = await supabase
        .from('knowledge_documents')
        .delete()
        .eq('id', id)
        .eq('owner_id', user.id);
      if (delDocErr) {
        return NextResponse.json({ error: delDocErr.message }, { status: 500 });
      }

      return NextResponse.json({
        updated: true,
        reindexed: true,
        document: updatedDoc,
      });
    }

    const { error: updateErr } = await supabase
      .from('knowledge_documents')
      .update({ title: nextTitle, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('owner_id', user.id);

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    return NextResponse.json({ updated: true, reindexed: false, id, title: nextTitle });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to update document' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user } = await authenticateRequest(request, supabase);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'id query param is required' }, { status: 400 });
    }

    const { error: chunkDeleteError } = await supabase
      .from('knowledge_chunks')
      .delete()
      .eq('document_id', id)
      .eq('owner_id', user.id);

    if (chunkDeleteError) {
      return NextResponse.json(
        { error: `Failed to delete document chunks: ${chunkDeleteError.message}` },
        { status: 500 }
      );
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
