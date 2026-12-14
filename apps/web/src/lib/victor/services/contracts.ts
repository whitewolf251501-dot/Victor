import type {
  Agent,
  Approval,
  Capability,
  ChatMessage,
  ConfigChange,
  Conversation,
  Device,
  DelegationEvent,
  Integration,
  KnowledgeDocument,
  MemoryEntry,
  Priority,
  ScheduleItem,
  SecurityEvent,
  Task,
  VictorSettings,
  Workflow,
  SettingsSection,
} from '../types'

/*
 * Typed integration boundary for Victor Core.
 *
 * The UI depends only on these interfaces. The prototype implementation in
 * prototype-service.ts is in-memory sample data. A future Victor Core client
 * implements the same contracts over the existing backend without changing
 * any component. Nothing in this file performs network access.
 */

export interface AccessStatus {
  configured: boolean
  passwordSet: boolean
  pinSet: boolean
  recoveryKeySet: boolean
  lockedUntil: number | null
}

export type AccessResult =
  | { ok: true }
  | { ok: false; reason: 'invalid'; remainingAttempts: number }
  | { ok: false; reason: 'locked'; lockedUntil: number }
  | { ok: false; reason: 'not_configured' }

export interface VictorAuthService {
  getAccessStatus(): Promise<AccessStatus>
  setupAccess(input: { password: string; pin: string }): Promise<{ recoveryKey: string }>
  unlockWithPin(pin: string): Promise<AccessResult>
  unlockWithPassword(password: string): Promise<AccessResult>
  verifyRecoveryKey(recoveryKey: string): Promise<AccessResult>
  regenerateRecoveryKey(): Promise<{ recoveryKey: string }>
}

export interface NewTaskInput {
  title: string
  priority: Priority
  dueDate: string
  category: string
}

export interface NewKnowledgeInput {
  title: string
  category: KnowledgeDocument['category']
  source: string
  summary: string
}

export interface NewAgentInput {
  name: string
  role: string
  responsibility: string
}

export interface VictorDataService {
  listTasks(): Promise<Task[]>
  saveTask(task: Task): Promise<void>
  createTask(input: NewTaskInput): Promise<Task>
  deleteTask?(id: string): Promise<void>
  listSchedule(): Promise<ScheduleItem[]>

  listConversations(): Promise<Conversation[]>
  createConversation(): Promise<Conversation>
  listMessages(conversationId: string): Promise<ChatMessage[]>
  sendMessage(conversationId: string, content: string): Promise<ChatMessage[]>

  listMemories(): Promise<MemoryEntry[]>
  saveMemory(entry: MemoryEntry): Promise<void>
  deleteMemory(id: string): Promise<void>

  listKnowledge(): Promise<KnowledgeDocument[]>
  addKnowledge(input: NewKnowledgeInput): Promise<KnowledgeDocument>

  listDevices(): Promise<Device[]>

  listAgents(): Promise<Agent[]>
  saveAgent(agent: Agent): Promise<void>
  registerAgent(input: NewAgentInput): Promise<Agent>
  listDelegationEvents(): Promise<DelegationEvent[]>

  listApprovals(): Promise<Approval[]>
  resolveApproval(id: string, decision: 'approved' | 'declined'): Promise<void>

  listCapabilities(): Promise<Capability[]>
  saveCapability(capability: Capability): Promise<void>
  listWorkflows(): Promise<Workflow[]>
  saveWorkflow(workflow: Workflow): Promise<void>
  listIntegrations(): Promise<Integration[]>
  listSecurityEvents(): Promise<SecurityEvent[]>
  listConfigChanges(): Promise<ConfigChange[]>

  getSettings(): Promise<VictorSettings>
  updateSettings<S extends SettingsSection>(section: S, value: VictorSettings[S]): Promise<void>
}
