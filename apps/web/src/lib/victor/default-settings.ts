import type { VictorSettings } from './types'

export const DEFAULT_SETTINGS: VictorSettings = {
  identity: {
    assistantName: 'Victor',
    tone: 'warm',
    communicationStyle: 'conversational',
    conciseness: 3,
    initiative: 'suggest',
    responseLength: 'medium',
    askClarifyingQuestions: true,
    instructions: 'Keep briefings short. Ask before sending anything on my behalf.',
  },
  intelligence: {
    modelPreference: 'balanced',
    automaticRouting: true,
    reasoningMode: 'standard',
    fallback: 'same_family',
    contextManagement: 'standard',
    quality: 'balanced',
  },
  memory: {
    categories: {
      personal_context: true,
      preferences: true,
      projects: true,
      decisions: true,
      routines: true,
      important_facts: true,
      conversation: false,
    },
    extraction: 'suggest',
    confirmation: 'always',
    retention: '365',
    redactSecrets: true,
  },
  knowledge: {
    sourceEnabled: { notes: true, documents: true, reference: true, archive: false },
    retrievalDepth: 5,
    preferredSource: 'notes',
    includeArchived: false,
    automaticIngestion: false,
  },
  preferences: {
    density: 'comfortable',
    mode: 'simple',
    motion: 'system',
    largeText: false,
    notifications: { approvals: true, reminders: true, delegation: false },
    defaultWorkspace: 'command',
    defaultModule: 'overview',
  },
  security: {
    autoLockMinutes: 15,
    lowRiskApprovals: 'confirm',
    confirmExternalActions: true,
    requireApprovalForAgents: true,
  },
}
