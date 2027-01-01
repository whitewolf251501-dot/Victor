import { GoogleGenerativeAI } from '@google/generative-ai';

export interface EmbeddingResult {
  vector: number[];
  model: string;
  version: string;
}

export interface EmbeddingProvider {
  embedText(text: string): Promise<EmbeddingResult | null>;
}

export interface EmbeddingConfig {
  geminiApiKey?: string;
  openaiApiKey?: string;
  openaiBaseUrl?: string;
  openaiModel?: string;
}

export const DEFAULT_EMBEDDING_DIMENSIONS = 768;

/**
 * L2-normalizes a vector so cosine similarity and dot products stay well-scaled
 * (required when Gemini truncates embeddings via outputDimensionality).
 */
export function normalizeEmbeddingVector(values: number[]): number[] {
  let normSq = 0;
  for (let i = 0; i < values.length; i++) {
    normSq += values[i] * values[i];
  }
  const norm = Math.sqrt(normSq);
  if (norm === 0) return values;
  return values.map((v) => v / norm);
}

/**
 * Generates real vector embeddings using configured Gemini (`gemini-embedding-001`,
 * 768-dim L2-normalized) or OpenAI-compatible (`/embeddings`) providers. Returns null
 * cleanly when no embedding provider credentials are available so keyword retrieval
 * continues without fake vectors.
 */
export class MultiProviderEmbeddingService implements EmbeddingProvider {
  private readonly geminiKey?: string;
  private readonly openaiKey?: string;
  private readonly openaiBaseUrl: string;
  private readonly openaiModel: string;

  constructor(config: EmbeddingConfig = {}) {
    this.geminiKey = config.geminiApiKey?.trim() || process.env?.GEMINI_API_KEY?.trim() || undefined;
    this.openaiKey = config.openaiApiKey?.trim() || process.env?.OPENAI_API_KEY?.trim() || undefined;
    this.openaiBaseUrl = (config.openaiBaseUrl || process.env?.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
    this.openaiModel = config.openaiModel || 'text-embedding-3-small';
  }

  public isConfigured(): boolean {
    return Boolean(this.geminiKey || this.openaiKey);
  }

  public async embedText(text: string): Promise<EmbeddingResult | null> {
    const clean = text?.trim();
    if (!clean) return null;

    if (this.geminiKey) {
      try {
        const genAI = new GoogleGenerativeAI(this.geminiKey);
        const model = genAI.getGenerativeModel({ model: 'gemini-embedding-001' });
        const result = await model.embedContent({
          content: { role: 'user', parts: [{ text: clean }] },
          outputDimensionality: DEFAULT_EMBEDDING_DIMENSIONS,
        } as any);
        const values = result?.embedding?.values;
        if (Array.isArray(values) && values.length > 0) {
          return {
            vector: normalizeEmbeddingVector(values),
            model: 'gemini-embedding-001',
            version: 'v1beta-768',
          };
        }
      } catch {
        // Fall through to OpenAI-compatible if configured
      }
    }

    if (this.openaiKey) {
      try {
        const res = await fetch(`${this.openaiBaseUrl}/embeddings`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.openaiKey}`,
          },
          body: JSON.stringify({
            model: this.openaiModel,
            input: clean,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { data?: Array<{ embedding?: number[] }> };
          const vec = data.data?.[0]?.embedding;
          if (Array.isArray(vec) && vec.length > 0) {
            return {
              vector: normalizeEmbeddingVector(vec),
              model: this.openaiModel,
              version: 'v1-norm',
            };
          }
        }
      } catch {
        // Ignore transient embedding error
      }
    }

    return null;
  }
}
