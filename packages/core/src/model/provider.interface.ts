import type { Message } from '@victor/shared';

export interface ToolParameterProperty {
  type: 'string' | 'number' | 'boolean' | 'array' | 'object';
  description?: string;
  enum?: string[];
}

export interface ToolDeclaration {
  name: string;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<string, ToolParameterProperty>;
    required?: string[];
  };
}

export interface ToolCall {
  id?: string;
  name: string;
  args: Record<string, unknown>;
}

export interface ToolCallResult {
  content: string;
  toolCalls: ToolCall[];
}

export interface ModelProvider {
  /**
   * Generates a complete response for the given conversation history and system prompt.
   */
  generateResponse(messages: Message[], systemPrompt: string): Promise<string>;

  /**
   * Optional structured tool-calling generation for providers supporting native function declarations.
   */
  generateWithTools?(
    messages: Message[],
    systemPrompt: string,
    tools: ToolDeclaration[]
  ): Promise<ToolCallResult>;

  /**
   * Streams token chunks for the given conversation history and system prompt.
   */
  streamResponse(messages: Message[], systemPrompt: string): AsyncGenerator<string>;

  /**
   * Verifies if the provider is currently available and configured properly.
   */
  isAvailable(): Promise<boolean>;

  /**
   * Returns the canonical name of the model being served.
   */
  getModelName(): string;

  /**
   * Returns true if this provider/model can accept multimodal image attachments.
   */
  supportsVision?(): boolean;
}
