import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MemoryManager,
  normalizeEmbeddingVector,
  DEFAULT_EMBEDDING_DIMENSIONS,
} from '../../src/index';

function createMockSupabase(initialRow: Record<string, any>) {
  let row = { ...initialRow };
  let lastUpdatePayload: Record<string, any> | null = null;

  const client: any = {
    from() {
      return {
        update(payload: Record<string, any>) {
          lastUpdatePayload = { ...payload };
          row = { ...row, ...payload };
          return {
            eq() { return this; },
            select() { return this; },
            async single() {
              return { data: { ...row }, error: null };
            },
          };
        },
      };
    },
  };

  return {
    client,
    getRow: () => row,
    getLastUpdatePayload: () => lastUpdatePayload,
  };
}

describe('P0: Embedding normalization & MemoryManager stale embedding cleanup', () => {
  it('uses 768 default dimensions and L2-normalizes vectors to unit length', () => {
    assert.equal(DEFAULT_EMBEDDING_DIMENSIONS, 768);
    const raw = [3, 4, 0];
    const normalized = normalizeEmbeddingVector(raw);
    const norm = Math.sqrt(normalized.reduce((s, x) => s + x * x, 0));
    assert.ok(Math.abs(norm - 1) < 1e-9, `Expected unit norm, got ${norm}`);
    assert.ok(Math.abs(normalized[0] - 0.6) < 1e-9);
    assert.ok(Math.abs(normalized[1] - 0.8) < 1e-9);
  });

  it('clears stale embedding metadata when content changes without a new embedding', async () => {
    const mock = createMockSupabase({
      id: 'mem-1',
      owner_id: 'owner-1',
      category: 'preference',
      content: 'Old coffee preference',
      importance: 'high',
      provenance: 'user_stated',
      confidence: 1,
      source: 'user',
      source_ref: null,
      embedding: [0.1, 0.2, 0.3],
      embedding_model: 'old-model',
      embedding_version: 'v0',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    const mgr = new MemoryManager(mock.client, 'owner-1');
    const updated = await mgr.update('mem-1', { content: 'New matcha tea preference' });
    const payload = mock.getLastUpdatePayload();

    assert.equal(updated.content, 'New matcha tea preference');
    assert.equal(payload?.embedding, null);
    assert.equal(payload?.embedding_model, null);
    assert.equal(payload?.embedding_version, null);
    assert.equal(updated.embeddingModel, undefined);
  });

  it('stores fresh embedding when supplied alongside content update', async () => {
    const mock = createMockSupabase({
      id: 'mem-2',
      owner_id: 'owner-1',
      category: 'fact',
      content: 'Old fact',
      importance: 'medium',
      provenance: 'user_stated',
      confidence: 1,
      source: 'user',
      source_ref: null,
      embedding: [0.1, 0.2],
      embedding_model: 'old-model',
      embedding_version: 'v0',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    const mgr = new MemoryManager(mock.client, 'owner-1');
    const freshVec = normalizeEmbeddingVector([1, 1]);
    const updated = await mgr.update('mem-2', {
      content: 'Updated fact',
      embedding: freshVec,
      embeddingModel: 'gemini-embedding-001',
      embeddingVersion: 'v1beta-768',
    });

    assert.equal(updated.content, 'Updated fact');
    assert.equal(updated.embeddingModel, 'gemini-embedding-001');
    assert.equal(updated.embeddingVersion, 'v1beta-768');
    assert.deepEqual(mock.getLastUpdatePayload()?.embedding, freshVec);
  });

  it('does not touch embedding when only importance or category changes', async () => {
    const mock = createMockSupabase({
      id: 'mem-3',
      owner_id: 'owner-1',
      category: 'fact',
      content: 'Unchanged fact',
      importance: 'low',
      provenance: 'user_stated',
      confidence: 1,
      source: 'user',
      source_ref: null,
      embedding: [0.6, 0.8],
      embedding_model: 'gemini-embedding-001',
      embedding_version: 'v1beta-768',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    const mgr = new MemoryManager(mock.client, 'owner-1');
    await mgr.update('mem-3', { importance: 'high' });

    const payload = mock.getLastUpdatePayload();
    assert.equal('embedding' in (payload ?? {}), false);
    assert.equal('embedding_model' in (payload ?? {}), false);
    assert.equal(mock.getRow().embedding_model, 'gemini-embedding-001');
  });
});
