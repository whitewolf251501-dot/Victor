import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BUILTIN_ADAPTERS, BUILTIN_CAPABILITIES, HybridRetriever } from '@victor/core';

function createMockKnowledgeSupabase(chunks: any[], docs: any[]) {
  return {
    from(table: string) {
      let rows = table === 'knowledge_chunks' ? [...chunks] : table === 'knowledge_documents' ? [...docs] : [];
      const chain: any = {
        select: () => chain,
        eq(col: string, val: unknown) {
          rows = rows.filter((r) => r[col] === val);
          return chain;
        },
        in(col: string, vals: unknown[]) {
          rows = rows.filter((r) => vals.includes(r[col]));
          return chain;
        },
        order(col: string, opts?: { ascending?: boolean }) {
          const asc = opts?.ascending !== false;
          rows.sort((a, b) => (a[col] < b[col] ? (asc ? -1 : 1) : a[col] > b[col] ? (asc ? 1 : -1) : 0));
          return chain;
        },
        limit(n: number) {
          rows = rows.slice(0, n);
          return Promise.resolve({ data: rows, error: null });
        },
        then(onFulfilled: any, onRejected: any) {
          return Promise.resolve({ data: rows, error: null }).then(onFulfilled, onRejected);
        },
      };
      return chain;
    },
  } as any;
}

describe('Roadmap 1 Finalization: Adapter Parity & >200-Chunk Knowledge Retrieval', () => {
  it('registers real adapters for vic.task.create, vic.knowledge.search, and vic.knowledge.ingest', () => {
    const capIds = new Set(BUILTIN_CAPABILITIES.map((c) => c.id));
    const adapterIds = new Set(BUILTIN_ADAPTERS.map((a) => a.capabilityId));

    for (const id of ['vic.task.create', 'vic.knowledge.search', 'vic.knowledge.ingest'] as const) {
      assert.ok(capIds.has(id as any), `Missing capability definition: ${id}`);
      assert.ok(adapterIds.has(id as any), `Missing runtime adapter: ${id}`);
    }
  });

  it('retrieves relevant chunks beyond 200 entries with strict owner isolation and citations', async () => {
    const ownerA = 'owner-a';
    const ownerB = 'owner-b';
    const docs = [
      {
        id: 'doc-a-1',
        owner_id: ownerA,
        title: 'Victor Field Manual',
        source_uri: 'manual.md',
        mime_type: 'text/markdown',
        content_hash: 'h1',
        chunk_count: 250,
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-01T00:00:00.000Z',
      },
      {
        id: 'doc-b-1',
        owner_id: ownerB,
        title: 'Private Foreign Doc',
        source_uri: 'private.md',
        mime_type: 'text/markdown',
        content_hash: 'h2',
        chunk_count: 1,
        created_at: '2026-12-31T00:00:00.000Z',
        updated_at: '2026-12-31T00:00:00.000Z',
      },
    ];

    const chunks = Array.from({ length: 250 }, (_, idx) => ({
      id: `chunk-a-${idx}`,
      document_id: 'doc-a-1',
      owner_id: ownerA,
      chunk_index: idx,
      content:
        idx === 0
          ? 'Emergency orbital recovery protocol uses checksum delta-997 and titanium lock.'
          : `Routine log entry number ${idx} covering standard telemetry monitoring.`,
      token_count: 12,
      embedding: null,
      created_at: new Date(Date.UTC(2026, 0, 1, 0, 0, idx)).toISOString(),
    }));

    // Owner B's chunk has matching words but MUST NEVER leak to Owner A
    chunks.push({
      id: 'chunk-b-0',
      document_id: 'doc-b-1',
      owner_id: ownerB,
      chunk_index: 0,
      content: 'Emergency orbital recovery protocol delta-997 secret foreign owner payload.',
      token_count: 12,
      embedding: null,
      created_at: new Date(Date.UTC(2026, 11, 31)).toISOString(),
    });

    const supabase = createMockKnowledgeSupabase(chunks, docs);
    const retriever = new HybridRetriever(supabase);
    const start = Date.now();
    const results = await retriever.searchKnowledge(ownerA, 'orbital recovery delta-997 titanium', {
      limit: 5,
      includeDocumentMetadata: true,
    });
    const elapsedMs = Date.now() - start;

    assert.ok(results.length >= 1, 'Expected chunk #0 (older than 200 newer chunks) to be retrieved');
    assert.equal(results[0].chunk.id, 'chunk-a-0');
    assert.equal(results.every((r) => r.chunk.ownerId === ownerA), true, 'Owner isolation violated');
    assert.ok(elapsedMs < 2000, `Unexpectedly slow retrieval: ${elapsedMs}ms`);

    const citations = HybridRetriever.toCitations(results);
    assert.equal(citations[0].documentTitle, 'Victor Field Manual');
    assert.equal(citations[0].chunkIndex, 0);
  });
});
