import type {
  Capability,
  IntegrationCategory,
  KnowledgeCategory,
  MemoryCategory,
  Priority,
  TaskStatus,
} from './types'

export const MEMORY_CATEGORY_LABELS: Record<MemoryCategory, string> = {
  personal_context: 'Personal context',
  preferences: 'Preferences',
  projects: 'Projects',
  decisions: 'Decisions',
  routines: 'Routines',
  important_facts: 'Important facts',
  conversation: 'Conversation summaries',
}

export const KNOWLEDGE_CATEGORY_LABELS: Record<KnowledgeCategory, string> = {
  documents: 'Documents',
  notes: 'Notes',
  reference: 'Reference',
}

export const INTEGRATION_CATEGORY_LABELS: Record<IntegrationCategory, string> = {
  productivity: 'Productivity',
  communication: 'Communication',
  storage: 'Storage',
  research: 'Research',
  devices: 'Devices',
  external_agents: 'External agents',
  developer: 'Developer',
}

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  backlog: 'Backlog',
  today: 'Today',
  in_progress: 'In progress',
  done: 'Done',
}

export const PRIORITY_LABELS: Record<Priority, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
}

export const AVAILABILITY_LABELS: Record<Capability['availability'], string> = {
  available: 'Available',
  approval_required: 'L3 Approval',
  restricted: 'L4 Restricted',
  unavailable: 'Unavailable',
  planned: 'Planned',
  not_connected: 'Not connected',
}
