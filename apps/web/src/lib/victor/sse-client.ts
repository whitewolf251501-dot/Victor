import type { KnowledgeCitation } from '@victor/shared';

export interface ChatSseFrame {
  chunk?: string;
  done?: boolean;
  response?: string;
  conversationId?: string;
  messageId?: string;
  error?: string;
  requiresSetup?: boolean;
  memoriesCount?: number;
  knowledgeCount?: number;
  citations?: KnowledgeCitation[];
  metrics?: {
    provider?: string;
    model?: string;
    fallbackUsed?: boolean;
    latencyMs?: number;
  };
}

/**
 * Splits an incremental SSE text buffer into parsed JSON frames and any incomplete trailing line.
 */
export function parseSseChunkBuffer(buffer: string): {
  frames: ChatSseFrame[];
  remainder: string;
} {
  const lines = buffer.split('\n');
  const remainder = lines.pop() ?? '';
  const frames: ChatSseFrame[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('data:')) continue;
    const rawJson = trimmed.slice(5).trim();
    if (!rawJson || rawJson === '[DONE]') continue;
    try {
      const parsed = JSON.parse(rawJson) as ChatSseFrame;
      frames.push(parsed);
    } catch {
      // Skip malformed partial lines
    }
  }

  return { frames, remainder };
}
