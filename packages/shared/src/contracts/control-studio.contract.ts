import type { AuthorityLevel } from '../types/capability';
import type { TaskState } from '../types/task';

/**
 * CS.05 & CS.06 — Skills, Agents, Workflows, Design System & Productivity Contracts
 */

export interface SkillDefinitionSchema {
  id: string;
  name: string;
  description: string;
  capabilityIds: string[];
  defaultAuthorityLevel: AuthorityLevel;
  enabled: boolean;
  version: string;
}

export interface AgentProfileSchema {
  id: string;
  name: string;
  role: string;
  systemInstructions: string;
  modelPreference: 'auto' | 'gemini' | 'groq' | 'openai';
  allowedCapabilities: string[];
  enabled: boolean;
}

export type WorkflowTriggerType = 'manual' | 'scheduled' | 'event' | 'proactive';

export interface WorkflowTemplateSchema {
  id: string;
  name: string;
  description: string;
  triggerType: WorkflowTriggerType;
  scheduleExpression?: string;
  steps: Array<{
    id: string;
    name: string;
    capabilityId: string;
    requiresApproval: boolean;
  }>;
  enabled: boolean;
}

export type ProductivityItemKind =
  | 'task'
  | 'reminder'
  | 'event'
  | 'note'
  | 'routine'
  | 'project';

export type ProductivityPriority = 'low' | 'medium' | 'high' | 'critical';

export type RecurrenceFrequency = 'none' | 'daily' | 'weekdays' | 'weekly';

export interface ProductivityItemContract {
  id: string;
  ownerId: string;
  kind: ProductivityItemKind;
  title: string;
  notes?: string;
  state: TaskState;
  priority: ProductivityPriority;
  dueAt?: string;
  startAt?: string;
  endAt?: string;
  projectTag?: string;
  recurrence: RecurrenceFrequency;
  streakCount: number;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProductivityProgressMetrics {
  totalTasks: number;
  completedTasks: number;
  openTasks: number;
  completionRatePct: number;
  overdueReminders: number;
  dueSoonReminders: number;
  upcomingEvents: number;
  activeProjects: number;
  notesCount: number;
  activeRoutines: number;
  bestRoutineStreak: number;
}

export interface ProductivityBriefSummary {
  period: 'daily' | 'weekly';
  periodStart: string;
  periodEnd: string;
  metrics: ProductivityProgressMetrics;
  focusItems: ProductivityItemContract[];
  dueReminders: ProductivityItemContract[];
  scheduledEvents: ProductivityItemContract[];
  activeProjects: Array<{ tag: string; title: string; openCount: number; completedCount: number }>;
  highlights: string[];
  generatedAt: string;
}

export const VICTOR_HUD_THEME = {
  bgVoid: '#070b12',
  bgCanvas: '#0a0a0f',
  bgPanel: '#0a121e',
  bgCard: '#111118',
  borderSubtle: '#1b2a40',
  borderCard: '#2a2a3a',
  accentCyan: '#20caff',
  accentElectric: '#00f0ff',
  accentPurple: '#a855f7',
  accentAmber: '#f59e0b',
  accentEmerald: '#10b981',
  textPrimary: '#e2e8f0',
  textMuted: '#94a3b8',
} as const;
