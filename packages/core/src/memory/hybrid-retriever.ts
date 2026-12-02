import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  Memory,
  KnowledgeChunk,
  KnowledgeSearchResult,
  KnowledgeDocumentId,
  KnowledgeChunkId,
  OwnerId,
} from '@victor/shared';

export interface RetrievalWeights {
  keywordWeight?: number;
  vectorWeight?: number;
  importanceWeight?: number;
  recencyWeight?: number;
}

export interface HybridSearchOptions {
  limit?: number;
  minScore?: number;
  queryEmbedding?: number[];
  weights?: RetrievalWeights;
}

export class HybridRetriever {
  constructor(private readonly supabase: SupabaseClient) {}

  public static cosineSimilarity(a: number[], b: number[]): number {
    if (!a || !b || a.length === 0 || b.length === 0 || a.length !== b.length) {
      return 0;
    }
    let dot = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }
    const denom = Math.sqrt(normA) * Math.sqrt(normB);
    return denom === 0 ? 0 : dot / denom;
  }

  public static parseEmbedding(raw: unknown): number[] | undefined {
    if (Array.isArray(raw) && raw.length > 0 && typeof raw[0] === 'number') {
      return raw as number[];
    }
    if (typeof raw === 'string' && raw.trim().startsWith('[')) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0] === 'number') {
          return parsed;
        }
      } catch {
        return undefined;
      }
    }
    return undefined;
  }

  public static extractKeywords(query: string): string[] {
    return Array.from(
      new Set(
        query
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, ' ')
          .split(/\s+/)
          .filter((w) => w.length >= 3)
      )
    );
  }

  public static calculateKeywordScore(queryTokens: string[], content: string): number {
    if (queryTokens.length === 0) return 0;
    const lowerContent = content.toLowerCase();
    let matches = 0;
    for (const token of queryTokens) {
      if (lowerContent.includes(token)) {
        matches++;
      }
    }
    return matches / queryTokens.length;
  }

  /**
   * Searches RAG knowledge chunks for the owner using hybrid keyword + cosine vector similarity.
   * Selects embedding columns and gracefully falls back if embedding column is not yet migrated.
   */
  public async searchKnowledge(
    ownerId: string,
    query: string,
    options: HybridSearchOptions = {}
  ): Promise<KnowledgeSearchResult[]> {
    if (!ownerId) return [];

    const limit = options.limit ?? 10;
    const minScore = options.minScore ?? 0.1;
    const queryTokens = HybridRetriever.extractKeywords(query);
    const kwWeight = options.weights?.keywordWeight ?? 0.4;
    const vecWeight = options.weights?.vectorWeight ?? 0.6;

    // Select embedding alongside chunk metadata
    let { data: chunks, error } = await this.supabase
      .from('knowledge_chunks')
      .select('id, document_id, owner_id, chunk_index, content, token_count, embedding, embedding_model, embedding_version, created_at')
      .eq('owner_id', ownerId)
      .limit(200);

    // Graceful fallback if DB schema has not yet added the embedding column
    if (error && error.message?.toLowerCase().includes('embedding')) {
      const fallback = await this.supabase
        .from('knowledge_chunks')
        .select('id, document_id, owner_id, chunk_index, content, token_count, created_at')
        .eq('owner_id', ownerId)
        .limit(200);
      chunks = fallback.data as any;
      error = fallback.error;
    }

    if (error || !chunks || chunks.length === 0) {
      return [];
    }

    const scoredResults: KnowledgeSearchResult[] = [];

    for (const row of chunks as any[]) {
      const parsedEmbedding = HybridRetriever.parseEmbedding(row.embedding);
      const chunk: KnowledgeChunk = {
        id: row.id as KnowledgeChunkId,
        documentId: row.document_id as KnowledgeDocumentId,
        ownerId: row.owner_id as OwnerId,
        chunkIndex: row.chunk_index,
        content: row.content,
        tokenCount: row.token_count,
        embeddingModel: row.embedding_model ?? undefined,
        embeddingVersion: row.embedding_version ?? undefined,
        embedding: parsedEmbedding,
        createdAt: row.created_at,
      };

      const kwScore = HybridRetriever.calculateKeywordScore(queryTokens, chunk.content);
      let vecScore = 0;
      const hasVectorMatch = Boolean(
        options.queryEmbedding &&
          options.queryEmbedding.length > 0 &&
          chunk.embedding &&
          chunk.embedding.length === options.queryEmbedding.length
      );

      if (hasVectorMatch) {
        vecScore = Math.max(0, HybridRetriever.cosineSimilarity(options.queryEmbedding!, chunk.embedding!));
      }

      const combinedScore = hasVectorMatch
        ? kwScore * kwWeight + vecScore * vecWeight
        : kwScore;

      const matchType: 'keyword' | 'vector' | 'hybrid' = hasVectorMatch
        ? kwScore > 0
          ? 'hybrid'
          : 'vector'
        : 'keyword';

      if (combinedScore >= minScore || queryTokens.length === 0) {
        scoredResults.push({
          chunk,
          score: combinedScore,
          matchType,
        });
      }
    }

    scoredResults.sort((a, b) => b.score - a.score);
    return scoredResults.slice(0, limit);
  }

  /**
   * Formats combined memory and knowledge results into an untrusted, injection-contained context block.
   */
  public static formatBoundedContext(
    memories: Memory[],
    knowledgeResults: KnowledgeSearchResult[],
    maxChars: number = 3000
  ): string {
    const sections: string[] = [];

    if (memories.length > 0) {
      sections.push('### Verified Long-Term Memories (Read-Only Data)');
      for (const m of memories) {
        sections.push(`- [${m.category}] ${m.content} (source: ${m.source}, confidence: ${m.confidence})`);
      }
    }

    if (knowledgeResults.length > 0) {
      sections.push('\n### Retrieved Knowledge Chunks (Read-Only Data)');
      for (const res of knowledgeResults) {
        sections.push(`[Chunk ${res.chunk.chunkIndex}]: ${res.chunk.content}`);
      }
    }

    const combined = sections.join('\n');
    if (combined.length <= maxChars) {
      return combined;
    }

    return combined.substring(0, maxChars) + '\n...[TRUNCATED FOR CONTEXT LIMIT]';
  }
}
