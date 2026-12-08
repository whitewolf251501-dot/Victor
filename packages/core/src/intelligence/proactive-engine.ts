import type { ProductivityItemContract } from '@victor/shared';

export interface ProactiveSuggestion {
  id: string;
  kind: 'overdue_alert' | 'upcoming_event' | 'focus_recommendation' | 'routine_nudge';
  priority: 'high' | 'medium' | 'low';
  title: string;
  detail: string;
  targetItemId?: string;
}

export interface AutomationRuleEvaluation {
  ruleId: string;
  due: boolean;
  reason: string;
}

/**
 * Evaluates a simple interval/cron cadence check for scheduled automation triggers.
 */
export function evaluateCronIntervalDue(params: {
  intervalMinutes: number;
  lastRunAt?: string | null;
  now?: Date;
}): boolean {
  const now = params.now ?? new Date();
  if (!params.lastRunAt) return true;
  const lastMs = new Date(params.lastRunAt).getTime();
  if (Number.isNaN(lastMs)) return true;
  const elapsedMinutes = (now.getTime() - lastMs) / (1000 * 60);
  return elapsedMinutes >= Math.max(1, params.intervalMinutes);
}

/**
 * M6.3, M6.4 & M6.12 — Proactive Assistance & Automation Rule Engine
 * Synthesizes factual alerts and nudges strictly from persisted owner productivity data.
 */
export class ProactiveAssistantEngine {
  public static generateSuggestions(
    items: ProductivityItemContract[],
    now: Date = new Date()
  ): ProactiveSuggestion[] {
    const suggestions: ProactiveSuggestion[] = [];
    const nowMs = now.getTime();
    const next4hMs = nowMs + 4 * 60 * 60 * 1000;

    const active = items.filter((i) => i.state !== 'cancelled' && i.state !== 'completed');

    for (const item of active) {
      if (item.kind === 'reminder' && item.dueAt) {
        const dueMs = new Date(item.dueAt).getTime();
        if (!Number.isNaN(dueMs) && dueMs < nowMs) {
          suggestions.push({
            id: `overdue-${item.id}`,
            kind: 'overdue_alert',
            priority: 'high',
            title: `Overdue reminder: ${item.title}`,
            detail: `Due at ${new Date(item.dueAt).toISOString()}`,
            targetItemId: item.id,
          });
        }
      }

      if (item.kind === 'event' && item.startAt) {
        const startMs = new Date(item.startAt).getTime();
        if (!Number.isNaN(startMs) && startMs >= nowMs && startMs <= next4hMs) {
          suggestions.push({
            id: `event-${item.id}`,
            kind: 'upcoming_event',
            priority: 'medium',
            title: `Upcoming event: ${item.title}`,
            detail: `Starts at ${new Date(item.startAt).toISOString()}`,
            targetItemId: item.id,
          });
        }
      }

      if (item.kind === 'routine' && item.streakCount > 0 && item.dueAt) {
        const dueMs = new Date(item.dueAt).getTime();
        if (!Number.isNaN(dueMs) && dueMs <= next4hMs) {
          suggestions.push({
            id: `routine-${item.id}`,
            kind: 'routine_nudge',
            priority: 'medium',
            title: `Protect ${item.streakCount}-cycle streak: ${item.title}`,
            detail: `Recurrence: ${item.recurrence}`,
            targetItemId: item.id,
          });
        }
      }
    }

    const highOpenTasks = active.filter(
      (i) => i.kind === 'task' && (i.priority === 'critical' || i.priority === 'high')
    );
    if (highOpenTasks.length > 0) {
      const top = highOpenTasks[0];
      suggestions.push({
        id: `focus-${top.id}`,
        kind: 'focus_recommendation',
        priority: top.priority === 'critical' ? 'high' : 'medium',
        title: `Recommended focus: ${top.title}`,
        detail: `${highOpenTasks.length} high/critical task(s) open.`,
        targetItemId: top.id,
      });
    }

    return suggestions.slice(0, 10);
  }
}
