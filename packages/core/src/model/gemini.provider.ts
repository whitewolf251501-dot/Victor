import { GoogleGenerativeAI, type Content, type Part } from '@google/generative-ai';
import type { Message } from '@victor/shared';
import type { ModelProvider } from './provider.interface';

export class GeminiProviderError extends Error {
  public readonly code: string;
  public readonly originalError?: unknown;

  constructor(message: string, code: string = 'GEMINI_ERROR', originalError?: unknown) {
    const sanitized = GeminiProviderError.sanitizeMessage(message);
    super(sanitized);
    this.name = 'GeminiProviderError';
    this.code = code;
    this.originalError = originalError;
  }

  public static sanitizeMessage(raw: string): string {
    return raw
      .replace(/AIza[0-9A-Za-z-_]{35}/g, '[REDACTED_API_KEY]')
      .replace(/AQ\.[0-9A-Za-z._-]{20,}/g, '[REDACTED_API_KEY]');
  }
}

export interface GeminiProviderOptions {
  apiKey?: string;
  modelName?: string;
}

export class GeminiProvider implements ModelProvider {
  private readonly modelName: string;
  private readonly configuredKey: string | null;
  private client: GoogleGenerativeAI | null = null;

  constructor(apiKeyOrOptions?: string | GeminiProviderOptions) {
    this.assertServerEnvironment();
    const opts: GeminiProviderOptions =
      typeof apiKeyOrOptions === 'string'
        ? { apiKey: apiKeyOrOptions }
        : apiKeyOrOptions ?? {};

    this.modelName = opts.modelName?.trim() || 'gemini-3.5-flash';
    const resolvedKey = opts.apiKey?.trim() || this.resolveApiKey();
    this.configuredKey = resolvedKey && resolvedKey.length > 0 ? resolvedKey : null;
    if (this.configuredKey) {
      this.client = new GoogleGenerativeAI(this.configuredKey);
    }
  }

  private assertServerEnvironment(): void {
    if (typeof window !== 'undefined') {
      throw new GeminiProviderError(
        'GeminiProvider must only be executed in a server-side environment to protect credentials.',
        'CLIENT_ENVIRONMENT_RESTRICTED'
      );
    }
  }

  private resolveApiKey(): string | null {
    if (typeof process === 'undefined' || !process.env) {
      return null;
    }
    return process.env.GEMINI_API_KEY ?? null;
  }

  private getClient(): GoogleGenerativeAI {
    if (!this.client) {
      const key = this.configuredKey ?? this.resolveApiKey();
      if (!key) {
        throw new GeminiProviderError(
          'GEMINI_API_KEY is not configured in the environment or user settings.',
          'MISSING_API_KEY'
        );
      }
      this.client = new GoogleGenerativeAI(key);
    }
    return this.client;
  }

  public getModelName(): string {
    return this.modelName;
  }

  public async isAvailable(): Promise<boolean> {
    try {
      this.assertServerEnvironment();
      const key = this.configuredKey ?? this.resolveApiKey();
      return Boolean(key && key.trim().length > 0);
    } catch {
      return false;
    }
  }

  private formatMessages(
    messages: Message[],
    imageAttachment?: { mimeType: string; base64Data: string }
  ): Content[] {
    const filtered = messages.filter((m) => m.role !== 'system');
    return filtered.map((m, idx) => {
      const parts: Part[] = [{ text: m.content }];
      const isLastUser = idx === filtered.length - 1 && m.role === 'user';
      if (isLastUser && imageAttachment?.base64Data) {
        parts.push({
          inlineData: {
            mimeType: imageAttachment.mimeType || 'image/jpeg',
            data: imageAttachment.base64Data,
          },
        });
      }
      return {
        role: m.role === 'assistant' ? 'model' : 'user',
        parts,
      };
    });
  }

  public async generateResponse(
    messages: Message[],
    systemPrompt: string,
    imageAttachment?: { mimeType: string; base64Data: string }
  ): Promise<string> {
    try {
      const client = this.getClient();
      const model = client.getGenerativeModel({
        model: this.modelName,
        systemInstruction: systemPrompt,
      });

      const contents = this.formatMessages(messages, imageAttachment);
      const result = await model.generateContent({ contents });
      const response = await result.response;
      return response.text();
    } catch (error: unknown) {
      if (error instanceof GeminiProviderError) {
        throw error;
      }
      const rawMessage = error instanceof Error ? error.message : String(error);
      throw new GeminiProviderError(
        `Failed to generate response: ${rawMessage}`,
        'GENERATION_FAILED',
        error
      );
    }
  }

  public async *streamResponse(
    messages: Message[],
    systemPrompt: string
  ): AsyncGenerator<string> {
    try {
      const client = this.getClient();
      const model = client.getGenerativeModel({
        model: this.modelName,
        systemInstruction: systemPrompt,
      });

      const contents = this.formatMessages(messages);
      const result = await model.generateContentStream({ contents });

      for await (const chunk of result.stream) {
        const text = chunk.text();
        if (text) {
          yield text;
        }
      }
    } catch (error: unknown) {
      if (error instanceof GeminiProviderError) {
        throw error;
      }
      const rawMessage = error instanceof Error ? error.message : String(error);
      throw new GeminiProviderError(
        `Streaming response failed: ${rawMessage}`,
        'STREAMING_FAILED',
        error
      );
    }
  }
}
