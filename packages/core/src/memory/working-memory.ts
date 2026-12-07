import { normalizeProjectTag, type Message, type WorkingMemoryState } from '@victor/shared';

/**
 * Extracts and structures ephemeral thread-level working memory
 * (active project, immediate goals, scratch constraints) from conversation turns
 * without polluting permanent long-term memory.
 */
export class WorkingMemoryExtractor {
  private static readonly PROJECT_PATTERNS = [
    /\[project:([a-z0-9-_]+)\]/i,
    /\bworking on (?:the )?(?:project\s+)?([A-Za-z0-9][A-Za-z0-9 _-]{2,36})/i,
    /\bfor project\s+([A-Za-z0-9][A-Za-z0-9 _-]{2,36})/i,
  ];

  private static readonly GOAL_PATTERNS = [
    /\b(?:my goal is|i want to|we need to|let's focus on|currently building|trying to)\s+(.+?)(?:[.!?]+(?:\s+|$)|$)/i,
  ];

  private static readonly NOTE_PATTERNS = [
    /\b(?:for now|temporarily|in this session|assume that|keep in mind for this task)\s*[,:]?\s*(.+?)(?:[.!?]+(?:\s+|$)|$)/i,
  ];

  public static extractFromTurns(params: {
    conversationId: string;
    recentMessages: Message[];
    currentQuery?: string;
  }): WorkingMemoryState {
    const { conversationId, recentMessages, currentQuery } = params;
    const texts: string[] = [];

    for (const msg of recentMessages) {
      if (msg.role === 'user' && msg.content.trim()) {
        texts.push(msg.content.trim());
      }
    }
    if (currentQuery && currentQuery.trim()) {
      const last = texts[texts.length - 1];
      if (last !== currentQuery.trim()) {
        texts.push(currentQuery.trim());
      }
    }

    let activeProject: string | undefined;
    const activeGoals: string[] = [];
    const temporaryNotes: string[] = [];

    for (const text of texts) {
      for (const p of this.PROJECT_PATTERNS) {
        const m = p.exec(text);
        if (m?.[1]) {
          const normalized = normalizeProjectTag(m[1]);
          if (normalized) activeProject = normalized;
        }
      }

      for (const p of this.GOAL_PATTERNS) {
        const m = p.exec(text);
        if (m?.[1]) {
          const goal = m[1].trim().slice(0, 160);
          if (goal && !activeGoals.includes(goal)) {
            activeGoals.push(goal);
          }
        }
      }

      for (const p of this.NOTE_PATTERNS) {
        const m = p.exec(text);
        if (m?.[1]) {
          const note = m[1].trim().slice(0, 160);
          if (note && !temporaryNotes.includes(note)) {
            temporaryNotes.push(note);
          }
        }
      }
    }

    return {
      conversationId,
      activeProject,
      activeGoals: activeGoals.slice(-4),
      temporaryNotes: temporaryNotes.slice(-4),
      focusEntity: activeProject,
      updatedAt: new Date().toISOString(),
    };
  }

  public static formatBlock(state: WorkingMemoryState): string {
    const lines: string[] = [];
    if (state.activeProject) {
      lines.push(`- Active Project Scope: ${state.activeProject}`);
    }
    if (state.activeGoals.length > 0) {
      lines.push(`- Immediate Thread Goals: ${state.activeGoals.join(' | ')}`);
    }
    if (state.temporaryNotes.length > 0) {
      lines.push(`- Session Constraints / Scratchpad: ${state.temporaryNotes.join(' | ')}`);
    }
    return lines.join('\n');
  }
}
