import {
  GoogleGenerativeAI,
  SchemaType,
  type Content,
  type FunctionDeclaration,
  type Part,
} from '@google/generative-ai';
import type { ImageAttachment, Message } from '@victor/shared';
import type { ModelProvider, ToolCall, ToolCallResult, ToolDeclaration } from './provider.interface';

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

  public supportsVision(): boolean {
    return true;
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

  public buildContents(
    messages: Message[],
    imageAttachment?: ImageAttachment
  ): Content[] {
    const filtered = messages.filter((m) => m.role !== 'system');
    let lastUserIdx = -1;
    for (let i = filtered.length - 1; i >= 0; i--) {
      if (filtered[i].role === 'user') {
        lastUserIdx = i;
        break;
      }
    }

    return filtered.map((m, idx) => {
      const parts: Part[] = [{ text: m.content }];
      const resolvedAttachment =
        idx === lastUserIdx ? (imageAttachment ?? m.imageAttachment) : m.imageAttachment;
      if (resolvedAttachment?.base64Data) {
        parts.push({
          inlineData: {
            mimeType: resolvedAttachment.mimeType || 'image/jpeg',
            data: resolvedAttachment.base64Data,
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
    imageAttachment?: ImageAttachment
  ): Promise<string> {
    try {
      const client = this.getClient();
      const model = client.getGenerativeModel({
        model: this.modelName,
        systemInstruction: systemPrompt,
      });

      const contents = this.buildContents(messages, imageAttachment);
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

  public async generateWithTools(
    messages: Message[],
    systemPrompt: string,
    tools: ToolDeclaration[],
    imageAttachment?: ImageAttachment
  ): Promise<ToolCallResult> {
    if (!tools || tools.length === 0) {
      return { content: await this.generateResponse(messages, systemPrompt, imageAttachment), toolCalls: [] };
    }

    try {
      const client = this.getClient();
      const mapSchemaType = (t: string): SchemaType => {
        if (t === 'number') return SchemaType.NUMBER;
        if (t === 'boolean') return SchemaType.BOOLEAN;
        if (t === 'array') return SchemaType.ARRAY;
        if (t === 'object') return SchemaType.OBJECT;
        return SchemaType.STRING;
      };

      const functionDeclarations: FunctionDeclaration[] = tools.map((tool) => {
        const properties: Record<string, any> = {};
        for (const [k, prop] of Object.entries(tool.parameters.properties || {})) {
          properties[k] = {
            type: mapSchemaType(prop.type),
            description: prop.description,
            ...(prop.enum ? { enum: prop.enum } : {}),
          };
        }
        return {
          name: tool.name,
          description: tool.description,
          parameters: {
            type: SchemaType.OBJECT,
            properties,
            required: tool.parameters.required ?? [],
          },
        };
      });

      const model = client.getGenerativeModel({
        model: this.modelName,
        systemInstruction: systemPrompt,
        tools: [{ functionDeclarations }],
      });

      const contents = this.buildContents(messages, imageAttachment);
      const result = await model.generateContent({ contents });
      const response = await result.response;

      const rawCalls = typeof response.functionCalls === 'function' ? response.functionCalls() ?? [] : [];
      const toolCalls: ToolCall[] = rawCalls.map((fc, idx) => ({
        id: `gemini-call-${idx}`,
        name: fc.name,
        args: (fc.args && typeof fc.args === 'object' ? fc.args : {}) as Record<string, unknown>,
      }));

      let text = '';
      try {
        text = response.text();
      } catch {
        text = '';
      }

      return { content: text, toolCalls };
    } catch (error: unknown) {
      if (error instanceof GeminiProviderError) {
        throw error;
      }
      const rawMessage = error instanceof Error ? error.message : String(error);
      throw new GeminiProviderError(
        `Failed to generate tool response: ${rawMessage}`,
        'GENERATION_FAILED',
        error
      );
    }
  }

  public async *streamResponse(
    messages: Message[],
    systemPrompt: string,
    imageAttachment?: ImageAttachment
  ): AsyncGenerator<string> {
    try {
      const client = this.getClient();
      const model = client.getGenerativeModel({
        model: this.modelName,
        systemInstruction: systemPrompt,
      });

      const contents = this.buildContents(messages, imageAttachment);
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
