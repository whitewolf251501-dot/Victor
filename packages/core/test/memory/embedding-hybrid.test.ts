import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { GeminiProvider } from '../../src/model/gemini.provider';
import { HybridRetriever } from '../../src/memory/hybrid-retriever';
import { KnowledgeIngestor } from '../../src/memory/knowledge-ingestor';
import { ContextAssembler } from '../../src/conversation/context-assembler';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { EmbeddingProvider } from '../../src/memory/embedding-service';

describe('Mission 4: GeminiProvider, Hybrid RAG & Context Continuity Suite', () => {
  it('GeminiProvider recognizes constructor-injected DB API key and custom modelName', async () => {
    const prevEnv = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      const dbKeyProvider = new GeminiProvider({
        apiKey: 'AIzaTestConstructorKey123456789012345',
        modelName: 'gemini-2.0-flash',
      });
      assert.equal(await dbKeyProvider.isAvailable(), true);
      assert.equal(dbKeyProvider.getModelName(), 'gemini-2.0-flash');

      const emptyProvider = new GeminiProvider();
      assert.equal(await emptyProvider.isAvailable(), false);
    } finally {
      if (prevEnv !== undefined) process.env.GEMINI_API_KEY = prevEnv;
    }
  });

  it('HybridRetriever selects embedding column and combines vector + keyword scoring', async () => {
    let selectedFields = '';
    const mockChunks = [
      {
        id: 'chunk_vec',
        document_id: 'doc_1',
        owner_id: 'owner_1',
        chunk_index: 0,
        content: 'Canine tactical telemetry protocol',
        token_count: 5,
        embedding: [1, 0, 0],
        embedding_model: 'text-embedding-004',
        embedding_version: 'v1beta',
        created_at: new Date().toISOString(),
      },
      {
        id: 'chunk_other',
        document_id: 'doc_1',
        owner_id: 'owner_1',
        chunk_index: 1,
        content: 'Unrelated gardening notes',
        token_count: 4,
        embedding: [0, 1, 0],
        embedding_model: 'text-embedding-004',
        embedding_version: 'v1beta',
        created_at: new Date().toISOString(),
      },
    ];

    const mockSupabase = {
      from: () => ({
        select: (fields: string) => {
          selectedFields = fields;
          return {
            eq: () => ({
              limit: async () => ({ data: mockChunks, error: null }),
            }),
          };
        },
      }),
    };

    const retriever = new HybridRetriever(mockSupabase as unknown as SupabaseClient);
    const results = await retriever.searchKnowledge('owner_1', 'wolf telemetry', {
      queryEmbedding: [0.99, 0.01, 0],
      limit: 5,
      minScore: 0.1,
    });

    assert.ok(selectedFields.includes('embedding'), 'Must select embedding column');
    assert.equal(results.length, 1);
    assert.equal(results[0].chunk.id, 'chunk_vec');
    assert.equal(results[0].matchType, 'hybrid');
    assert.ok(results[0].score > 0.5);
  });

  it('KnowledgeIngestor generates and stores chunk embeddings via EmbeddingProvider', async () => {
    const insertedChunks: any[] = [];
    const mockSupabase = {
      from: (table: string) => {
        if (table === 'knowledge_documents') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: null, error: null }),
                }),
              }),
            }),
            insert: (doc: any) => ({
              select: () => ({
                single: async () => ({
                  data: {
                    id: 'doc_123',
                    created_at: new Date().toISOString(),
                    updated_at: new Date().toISOString(),
                    ...doc,
                  },
                  error: null,
                }),
              }),
            }),
          };
        }
        return {
          insert: async (records: any[]) => {
            insertedChunks.push(...records);
            return { error: null };
          },
        };
      },
    };

    const mockEmbedder: EmbeddingProvider = {
      embedText: async () => ({
        vector: [0.25, 0.75, 0.5],
        model: 'text-embedding-004',
        version: 'v1beta',
      }),
    };

    const ingestor = new KnowledgeIngestor(mockSupabase as unknown as SupabaseClient);
    await ingestor.ingestDocument({
      ownerId: 'owner_1',
      title: 'Test RAG Doc',
      content: 'Victor Noctis retrieves real knowledge chunks with semantic embeddings.',
      embedder: mockEmbedder,
    });

    assert.equal(insertedChunks.length, 1);
    assert.deepEqual(insertedChunks[0].embedding, [0.25, 0.75, 0.5]);
    assert.equal(insertedChunks[0].embedding_model, 'text-embedding-004');
  });

  it('ContextAssembler includes formatted memories and knowledge context in assembled prompt', () => {
    const contextBlock = HybridRetriever.formatBoundedContext(
      [
        {
          id: 'm1' as any,
          ownerId: 'o1' as any,
          category: 'fact',
          content: 'Owner uses Redmi Note 12 Pro+ 5G',
          importance: 'high',
          provenance: 'user_stated',
          confidence: 1,
          source: 'user',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      [
        {
          chunk: {
            id: 'c1' as any,
            documentId: 'd1' as any,
            ownerId: 'o1' as any,
            chunkIndex: 0,
            content: 'Authority level L3 requires explicit confirmation.',
            tokenCount: 8,
            createdAt: new Date().toISOString(),
          },
          score: 0.92,
          matchType: 'hybrid',
        },
      ]
    );

    const assembler = new ContextAssembler({ maxTotalChars: 8000, maxSystemPromptChars: 4000 });
    const assembled = assembler.assembleContext({
      systemPrompt: `Victor System Prompt\n\n${contextBlock}`,
      memories: contextBlock,
      messages: [],
    });

    assert.ok(assembled.systemPrompt.includes('Redmi Note 12 Pro+ 5G'));
    assert.ok(assembled.systemPrompt.includes('Authority level L3 requires explicit confirmation.'));
  });
});
