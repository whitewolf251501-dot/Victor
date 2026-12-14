export type WorkspaceId = 'command' | 'studio'

export type CommandModuleId =
  | 'overview'
  | 'chat'
  | 'my-day'
  | 'tasks'
  | 'memory'
  | 'knowledge'
  | 'intelligence'
  | 'devices'
  | 'agents'

export type StudioModuleId =
  | 'studio-overview'
  | 'identity'
  | 'intelligence-config'
  | 'memory-engine'
  | 'knowledge-rag'
  | 'studio-agents'
  | 'tools-skills'
  | 'workflows'
  | 'integrations'
  | 'security'
  | 'preferences'

export type ModuleId = CommandModuleId | StudioModuleId

export type TaskStatus = 'backlog' | 'today' | 'in_progress' | 'done'
export type Priority = 'high' | 'medium' | 'low'
export type Recurrence = 'none' | 'daily' | 'weekly' | 'monthly'

export interface Task {
  id: string
  title: string
  notes: string
  status: TaskStatus
  priority: Priority
  dueDate: string
  category: string
  recurrence: Recurrence
}

export interface ScheduleItem {
  id: string
  time: string
  durationMinutes: number
  title: string
  kind: 'event' | 'reminder'
}

export interface Conversation {
  id: string
  title: string
  preview: string
  updatedAt: string
}

export type MessageRole = 'user' | 'victor' | 'delegated' | 'system'

export interface ChatMessage {
  id: string
  conversationId: string
  role: MessageRole
  authorLabel: string
  content: string
  createdAt: string
}

export type MemoryCategory =
  | 'personal_context'
  | 'preferences'
  | 'projects'
  | 'decisions'
  | 'routines'
  | 'important_facts'
  | 'conversation'

export interface MemoryEntry {
  id: string
  category: MemoryCategory
  title: string
  body: string
  source: string
  status: 'confirmed' | 'proposed'
  createdAt: string
  updatedAt: string
  archived: boolean
}

export type KnowledgeCategory = 'documents' | 'notes' | 'reference'

export interface KnowledgeDocument {
  id: string
  title: string
  category: KnowledgeCategory
  source: string
  summary: string
  status: 'sample_indexed' | 'not_processed'
  addedAt: string
}

export type DeviceState =
  | 'online'
  | 'offline'
  | 'revoked'
  | 'sample_online'
  | 'sample_offline'
  | 'never_connected'

export interface Device {
  id: string
  name: string
  type: 'phone' | 'laptop' | 'tablet' | 'speaker'
  state: DeviceState
  lastSeen: string
  permissions: string[]
}

export type AgentKind = 'orchestrator' | 'managed' | 'planned'
export type AgentConnection = 'core' | 'not_connected' | 'planned' | 'registered'

export interface Agent {
  id: string
  name: string
  kind: AgentKind
  role: string
  responsibility: string
  owner: string
  connection: AgentConnection
  availability: string
  lastActivity: string | null
  assignedTasks: string[]
  permissions: string[]
  approvalRequirement: 'always' | 'consequential' | 'none'
  delegationPolicy: 'ask_first' | 'delegate_routine' | 'manual_only'
  capabilities: string[]
}

export interface DelegationEvent {
  id: string
  time: string
  agentId: string
  summary: string
}

export interface Approval {
  id: string
  token?: string
  capabilityId?: string
  expiresAt?: string
  title: string
  requestedBy: string
  risk: 'low' | 'medium' | 'high'
  detail: string
  status: 'pending' | 'approved' | 'declined'
}

export interface WorkflowNode {
  id: string
  kind: 'trigger' | 'condition' | 'tool' | 'agent' | 'approval' | 'action'
  label: string
  detail?: string
}

export interface Workflow {
  id: string
  name: string
  status: 'draft' | 'paused'
  nodes: WorkflowNode[]
}

export interface Capability {
  id: string
  name: string
  kind: 'tool' | 'skill'
  category: string
  description: string
  permission: string
  approvalRequired: boolean
  availability:
    | 'available'
    | 'approval_required'
    | 'restricted'
    | 'unavailable'
    | 'planned'
    | 'not_connected'
}

export type IntegrationCategory =
  | 'productivity'
  | 'communication'
  | 'storage'
  | 'research'
  | 'devices'
  | 'external_agents'
  | 'developer'

export interface Integration {
  id: string
  name: string
  category: IntegrationCategory
  description: string
  state: 'connected' | 'not_connected' | 'planned'
}

export interface SecurityEvent {
  id: string
  time: string
  event: string
  detail: string
}

export interface ConfigChange {
  id: string
  time: string
  summary: string
}

export interface VictorSettings {
  identity: {
    assistantName: string
    tone: 'warm' | 'neutral' | 'formal' | 'direct'
    communicationStyle: 'conversational' | 'structured' | 'technical'
    conciseness: 1 | 2 | 3 | 4 | 5
    initiative: 'none' | 'suggest' | 'prepare_with_approval'
    responseLength: 'short' | 'medium' | 'long'
    askClarifyingQuestions: boolean
    instructions: string
  }
  intelligence: {
    modelPreference: 'balanced' | 'fast' | 'deep'
    automaticRouting: boolean
    reasoningMode: 'standard' | 'extended' | 'minimal'
    fallback: 'same_family' | 'cross_provider' | 'none'
    contextManagement: 'compact' | 'standard' | 'extended'
    quality: 'speed' | 'balanced' | 'quality'
  }
  memory: {
    categories: Record<MemoryCategory, boolean>
    extraction: 'off' | 'suggest' | 'auto_low_risk'
    confirmation: 'always' | 'sensitive_only'
    retention: '90' | '365' | 'indefinite'
    redactSecrets: boolean
  }
  knowledge: {
    sourceEnabled: Record<string, boolean>
    retrievalDepth: 3 | 5 | 8
    preferredSource: 'notes' | 'documents' | 'reference'
    includeArchived: boolean
    automaticIngestion: boolean
  }
  preferences: {
    density: 'comfortable' | 'compact'
    mode: 'simple' | 'advanced'
    motion: 'system' | 'reduced' | 'full'
    largeText: boolean
    notifications: { approvals: boolean; reminders: boolean; delegation: boolean }
    defaultWorkspace: WorkspaceId
    defaultModule: ModuleId
  }
  security: {
    autoLockMinutes: 5 | 15 | 30 | 60
    lowRiskApprovals: 'auto' | 'confirm'
    confirmExternalActions: boolean
    requireApprovalForAgents: boolean
  }
}

export type SettingsSection = keyof VictorSettings
