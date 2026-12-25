import type { Message } from '@victor/shared';
import type { ModelProvider, ToolCall, ToolCallResult, ToolDeclaration } from './provider.interface';

export interface OpenAICompatibleConfig {
  apiKey?: string;
  baseUrl?: string;
  modelName?: string;
  temperature?: number;
}

export class OpenAICompatibleError extends Error {
  public readonly code: string;
  public readonly originalError?: unknown;

  constructor(message: string, code: string = 'OPENAI_COMPATIBLE_ERROR', originalError?: unknown) {
    const sanitized = OpenAICompatibleError.sanitizeMessage(message);
    super(sanitized);
    this.name = 'OpenAICompatibleError';
    this.code = code;
    this.originalError = originalError;
  }

  public static sanitizeMessage(raw: string): string {
    return raw
      .replace(/Bearer\s+[A-Za-z0-9_\-\.]{20,}/gi, 'Bearer [REDACTED_API_KEY]')
      .replace(/sk-[A-Za-z0-9]{20,}/g, '[REDACTED_API_KEY]')
      .replace(/gsk_[A-Za-z0-9]{20,}/g, '[REDACTED_API_KEY]');
  }
}

export class OpenAICompatibleProvider implements ModelProvider {
  private readonly baseUrl: string;
  private readonly modelName: string;
  private readonly apiKey: string | null;
  private readonly temperature: number;

  constructor(config: OpenAICompatibleConfig = {}) {
    this.assertServerEnvironment();
    this.baseUrl = (config.baseUrl ?? process.env?.OPENAI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/+$/, '');
    this.modelName = config.modelName ?? process.env?.OPENAI_MODEL_NAME ?? 'gpt-4o-mini';
    this.apiKey = config.apiKey ?? process.env?.OPENAI_API_KEY ?? null;
    this.temperature = config.temperature ?? 0.7;
  }

  private assertServerEnvironment(): void {
    if (typeof window !== 'undefined') {
      throw new OpenAICompatibleError(
        'OpenAICompatibleProvider must only be executed in a server-side environment to protect credentials.',
        'CLIENT_ENVIRONMENT_RESTRICTED'
      );
    }
  }

  public getModelName(): string {
    return this.modelName;
  }

  public supportsVision(): boolean {
    const m = this.modelName.toLowerCase();
    return (
      m.includes('gpt-4o') ||
      m.includes('gpt-4.1') ||
      m.includes('gpt-4-vision') ||
      m.includes('vision') ||
      m.includes('llava') ||
      m.includes('gemini') ||
      m.includes('claude-3') ||
      m.includes('claude-4') ||
      m.includes('qwen2-vl') ||
      m.includes('qwen2.5-vl')
    );
  }

  public async isAvailable(): Promise<boolean> {
    try {
      this.assertServerEnvironment();
      return Boolean(this.apiKey && this.apiKey.trim().length > 0);
    } catch {
      return false;
    }
  }

  private formatMessages(messages: Message[], systemPrompt: string) {
    const allowImages = this.supportsVision();
    return [
      { role: 'system', content: systemPrompt },
      ...messages.map((m) => {
        if (allowImages && m.imageAttachment?.base64Data) {
          const mime = m.imageAttachment.mimeType || 'image/jpeg';
          return {
            role: m.role,
            content: [
              { type: 'text', text: m.content },
              {
                type: 'image_url',
                image_url: { url: `data:${mime};base64,${m.imageAttachment.base64Data}` },
              },
            ],
          };
        }
        return {
          role: m.role,
          content: m.content,
        };
      }),
    ];
  }

  private formatPayload(messages: Message[], systemPrompt: string, stream: boolean = false) {
    return {
      model: this.modelName,
      messages: this.formatMessages(messages, systemPrompt),
      temperature: this.temperature,
      stream,
    };
  }

  public async generateResponse(messages: Message[], systemPrompt: string): Promise<string> {
    this.assertServerEnvironment();
    if (!this.apiKey) {
      throw new OpenAICompatibleError('API key is not configured for OpenAI-compatible provider.', 'MISSING_API_KEY');
    }

    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify(this.formatPayload(messages, systemPrompt, false)),
      });

      if (!response.ok) {
        const errorBody = await response.text().catch(() => '');
        throw new OpenAICompatibleError(
          `Provider request failed with status ${response.status}: ${errorBody}`,
          `HTTP_${response.status}`
        );
      }

      const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
      const content = data.choices?.[0]?.message?.content;
      if (typeof content !== 'string') {
        throw new OpenAICompatibleError('Malformed response: choices[0].message.content is missing', 'MALFORMED_RESPONSE');
      }

      return content;
    } catch (error: unknown) {
      if (error instanceof OpenAICompatibleError) {
        throw error;
      }
      const rawMessage = error instanceof Error ? error.message : String(error);
      throw new OpenAICompatibleError(`Failed to generate response: ${rawMessage}`, 'GENERATION_FAILED', error);
    }
  }

  public async generateWithTools(
    messages: Message[],
    systemPrompt: string,
    tools: ToolDeclaration[]
  ): Promise<ToolCallResult> {
    this.assertServerEnvironment();
    if (!this.apiKey) {
      throw new OpenAICompatibleError('API key is not configured for OpenAI-compatible provider.', 'MISSING_API_KEY');
    }
    if (!tools || tools.length === 0) {
      return { content: await this.generateResponse(messages, systemPrompt), toolCalls: [] };
    }

    try {
      const basePayload = this.formatPayload(messages, systemPrompt, false);
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          ...basePayload,
          tools: tools.map((t) => ({
            type: 'function',
            function: {
              name: t.name,
              description: t.description,
              parameters: t.parameters,
            },
          })),
          tool_choice: 'auto',
        }),
      });

      if (!response.ok) {
        const errorBody = await response.text().catch(() => '');
        throw new OpenAICompatibleError(
          `Provider tool request failed with status ${response.status}: ${errorBody}`,
          `HTTP_${response.status}`
        );
      }

      const data = (await response.json()) as {
        choices?: Array<{
          message?: {
            content?: string | null;
            tool_calls?: Array<{
              id?: string;
              function?: { name?: string; arguments?: string };
            }>;
          };
        }>;
      };

      const msg = data.choices?.[0]?.message;
      const toolCalls: ToolCall[] = [];
      for (const tc of msg?.tool_calls ?? []) {
        const fnName = tc.function?.name;
        if (!fnName) continue;
        let parsedArgs: Record<string, unknown> = {};
        if (typeof tc.function?.arguments === 'string' && tc.function.arguments.trim()) {
          try {
            const rawParsed = JSON.parse(tc.function.arguments);
            if (rawParsed && typeof rawParsed === 'object' && !Array.isArray(rawParsed)) {
              parsedArgs = rawParsed as Record<string, unknown>;
            }
          } catch {
            parsedArgs = { __parseError: tc.function.arguments };
          }
        }
        toolCalls.push({ id: tc.id, name: fnName, args: parsedArgs });
      }

      return {
        content: typeof msg?.content === 'string' ? msg.content : '',
        toolCalls,
      };
    } catch (error: unknown) {
      if (error instanceof OpenAICompatibleError) {
        throw error;
      }
      const rawMessage = error instanceof Error ? error.message : String(error);
      throw new OpenAICompatibleError(`Failed to generate tool response: ${rawMessage}`, 'GENERATION_FAILED', error);
    }
  }

  public async *streamResponse(messages: Message[], systemPrompt: string): AsyncGenerator<string> {
    this.assertServerEnvironment();
    if (!this.apiKey) {
      throw new OpenAICompatibleError('API key is not configured for OpenAI-compatible provider.', 'MISSING_API_KEY');
    }

    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify(this.formatPayload(messages, systemPrompt, true)),
      });

      if (!response.ok || !response.body) {
        const errorBody = await response.text().catch(() => '');
        throw new OpenAICompatibleError(
          `Stream request failed with status ${response.status}: ${errorBody}`,
          `HTTP_${response.status}`
        );
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith('data:')) continue;
          const payload = trimmed.slice(5).trim();
          if (payload === '[DONE]') return;

          try {
            const parsed = JSON.parse(payload) as { choices?: Array<{ delta?: { content?: string } }> };
            const chunk = parsed.choices?.[0]?.delta?.content;
            if (chunk) {
              yield chunk;
            }
          } catch {
            // Skip unparseable chunks
          }
        }
      }
    } catch (error: unknown) {
      if (error instanceof OpenAICompatibleError) {
        throw error;
      }
      const rawMessage = error instanceof Error ? error.message : String(error);
      throw new OpenAICompatibleError(`Streaming failed: ${rawMessage}`, 'STREAMING_FAILED', error);
    }
  }
}
