import type { SupabaseClient } from '@supabase/supabase-js';
import {
  normalizeProjectTag,
  parseProjectTag,
  type Memory,
  type KnowledgeChunk,
  type KnowledgeCitation,
  type KnowledgeDocument,
  type KnowledgeSearchResult,
  type KnowledgeDocumentId,
  type KnowledgeChunkId,
  type OwnerId,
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
  projectTag?: string;
  includeDocumentMetadata?: boolean;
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

  private static readonly STOPWORDS = new Set([
    'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'had', 'her', 'was',
    'one', 'our', 'out', 'day', 'get', 'has', 'him', 'his', 'how', 'its', 'may', 'new',
    'now', 'old', 'see', 'two', 'way', 'who', 'did', 'let', 'put', 'say', 'she', 'too',
    'use', 'from', 'that', 'this', 'with', 'have', 'will', 'your', 'what', 'when',
    'where', 'which', 'while', 'about', 'after', 'again', 'been', 'being', 'both',
    'could', 'does', 'doing', 'done', 'down', 'each', 'into', 'just', 'like', 'made',
    'make', 'many', 'more', 'most', 'much', 'must', 'need', 'next', 'only', 'other',
    'over', 'same', 'some', 'such', 'take', 'tell', 'than', 'them', 'then', 'there',
    'these', 'they', 'time', 'very', 'want', 'well', 'were', 'would', 'here', 'right',
    'please', 'across', 'show', 'give', 'find', 'list', 'check', 'screen', 'details',
    'app', 'file', 'document', 'brief', 'cite', 'source', 'page', 'set', 'add', 'update',
    'minute', 'minutes', 'hour', 'hours', 'today', 'tomorrow', 'yesterday', 'csv', 'pdf',
    'docx', 'xlsx', 'txt',
  ]);

  public static extractKeywords(query: string): string[] {
    return Array.from(
      new Set(
        query
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, ' ')
          .split(/\s+/)
          .filter((w) => w.length >= 3 && !HybridRetriever.STOPWORDS.has(w))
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

    // Select embedding alongside chunk metadata (order newest-first when supported; raised limit avoids silent >200-chunk drop)
    const baseQuery: any = this.supabase
      .from('knowledge_chunks')
      .select('id, document_id, owner_id, chunk_index, content, token_count, embedding, embedding_model, embedding_version, created_at')
      .eq('owner_id', ownerId);
    let { data: chunks, error } = await (
      typeof baseQuery.order === 'function'
        ? baseQuery.order('created_at', { ascending: false })
        : baseQuery
    ).limit(1000);

    // Graceful fallback if DB schema has not yet added the embedding column
    if (error && error.message?.toLowerCase().includes('embedding')) {
      const fallbackQuery: any = this.supabase
        .from('knowledge_chunks')
        .select('id, document_id, owner_id, chunk_index, content, token_count, created_at')
        .eq('owner_id', ownerId);
      const fallback = await (
        typeof fallbackQuery.order === 'function'
          ? fallbackQuery.order('created_at', { ascending: false })
          : fallbackQuery
      ).limit(1000);
      chunks = fallback.data as any;
      error = fallback.error;
    }

    if (error || !chunks || chunks.length === 0) {
      return [];
    }

    const docMap = new Map<string, KnowledgeDocument>();
    if (options.includeDocumentMetadata || options.projectTag) {
      const docIds = Array.from(new Set((chunks as any[]).map((c) => c.document_id).filter(Boolean)));
      if (docIds.length > 0) {
        try {
          const { data: docs } = await this.supabase
            .from('knowledge_documents')
            .select('id, owner_id, title, source_uri, mime_type, content_hash, chunk_count, created_at, updated_at')
            .eq('owner_id', ownerId)
            .in('id', docIds);
          if (Array.isArray(docs)) {
            for (const d of docs as any[]) {
              docMap.set(d.id, {
                id: d.id as KnowledgeDocumentId,
                ownerId: d.owner_id as OwnerId,
                title: d.title,
                sourceUri: d.source_uri ?? undefined,
                mimeType: d.mime_type ?? 'text/plain',
                contentHash: d.content_hash ?? '',
                chunkCount: d.chunk_count ?? 0,
                createdAt: d.created_at ?? '',
                updatedAt: d.updated_at ?? '',
              });
            }
          }
        } catch {
          // Ignore if mocked DB client doesn't expose knowledge_documents
        }
      }
    }

    const normalizedProject = options.projectTag ? normalizeProjectTag(options.projectTag) : '';
    const scoredResults: KnowledgeSearchResult[] = [];

    for (const row of chunks as any[]) {
      const parentDoc = docMap.get(row.document_id);
      if (normalizedProject && parentDoc) {
        const docProject = parseProjectTag(parentDoc.sourceUri);
        if (docProject !== normalizedProject) continue;
      }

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

      const searchableText = [
        parentDoc?.title ?? '',
        parentDoc?.sourceUri ?? '',
        chunk.content,
      ].join(' ');
      const kwScore = HybridRetriever.calculateKeywordScore(queryTokens, searchableText);
      const docMetaBonus =
        parentDoc && queryTokens.length > 0
          ? HybridRetriever.calculateKeywordScore(
              queryTokens,
              `${parentDoc.title ?? ''} ${parentDoc.sourceUri ?? ''}`
            ) > 0
            ? 0.25
            : 0
          : 0;
      const effectiveKwScore = Math.min(1, kwScore + docMetaBonus);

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
        ? effectiveKwScore * kwWeight + vecScore * vecWeight
        : effectiveKwScore;

      const matchType: 'keyword' | 'vector' | 'hybrid' = hasVectorMatch
        ? kwScore > 0
          ? 'hybrid'
          : 'vector'
        : 'keyword';

      const passesThreshold =
        hasVectorMatch
          ? combinedScore >= minScore
          : queryTokens.length > 0 && (kwScore >= Math.max(minScore, 0.2) || docMetaBonus > 0);

      if (passesThreshold) {
        scoredResults.push({
          chunk,
          document: parentDoc,
          score: combinedScore,
          matchType,
        });
      }
    }

    scoredResults.sort((a, b) => b.score - a.score);
    return scoredResults.slice(0, limit);
  }

  public static toCitations(results: KnowledgeSearchResult[]): KnowledgeCitation[] {
    return results.map((res) => ({
      documentId: res.chunk.documentId,
      documentTitle: res.document?.title || 'Indexed Document',
      sourceUri: res.document?.sourceUri,
      chunkIndex: res.chunk.chunkIndex,
      score: Number(res.score.toFixed(3)),
      matchType: res.matchType,
      excerpt:
        res.chunk.content.length > 180
          ? `${res.chunk.content.slice(0, 177).trimEnd()}...`
          : res.chunk.content,
    }));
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
        const tag = parseProjectTag(m.sourceRef);
        const prefix = tag ? `[${m.category} | project:${tag}]` : `[${m.category}]`;
        sections.push(`- ${prefix} ${m.content} (source: ${m.source}, confidence: ${m.confidence})`);
      }
    }

    if (knowledgeResults.length > 0) {
      sections.push('\n### Retrieved Knowledge Chunks (Read-Only Data)');
      for (const res of knowledgeResults) {
        const label = res.document?.title
          ? `[${res.document.title} | Chunk ${res.chunk.chunkIndex}]`
          : `[Chunk ${res.chunk.chunkIndex}]`;
        sections.push(`${label}: ${res.chunk.content}`);
      }
    }

    const combined = sections.join('\n');
    if (combined.length <= maxChars) {
      return combined;
    }

    return combined.substring(0, maxChars) + '\n...[TRUNCATED FOR CONTEXT LIMIT]';
  }
}
