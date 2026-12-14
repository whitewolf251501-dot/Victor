import {
  DEFAULT_SETTINGS,
  SAMPLE_AGENTS,
  SAMPLE_APPROVALS,
  SAMPLE_CAPABILITIES,
  SAMPLE_CONFIG_CHANGES,
  SAMPLE_CONVERSATIONS,
  SAMPLE_DELEGATION_EVENTS,
  SAMPLE_DEVICES,
  SAMPLE_INTEGRATIONS,
  SAMPLE_KNOWLEDGE,
  SAMPLE_MEMORIES,
  SAMPLE_MESSAGES,
  SAMPLE_SCHEDULE,
  SAMPLE_SECURITY_EVENTS,
  SAMPLE_TASKS,
  SAMPLE_WORKFLOWS,
} from '../sample-data'
import type {
  Agent,
  Approval,
  Capability,
  ChatMessage,
  Conversation,
  Device,
  KnowledgeDocument,
  MemoryEntry,
  Task,
  VictorSettings,
  Workflow,
} from '../types'
import type {
  AccessResult,
  AccessStatus,
  NewAgentInput,
  NewKnowledgeInput,
  NewTaskInput,
  VictorAuthService,
  VictorDataService,
} from './contracts'
import { formatStamp, todayIso } from '../dates'

/*
 * PROTOTYPE ADAPTER — in-memory only.
 * No network requests, no persistence, no backend. Data resets on reload.
 * Credentials exist only in this browser tab's memory and are stored as
 * salted SHA-256 digests for demonstration. This is NOT secure authentication.
 */

const READ_LATENCY_MS = 220
const WRITE_LATENCY_MS = 380
const AUTH_LATENCY_MS = 600
const MAX_FAILED_ATTEMPTS = 5
const LOCKOUT_MS = 30_000
const PASSWORD_MIN_LENGTH = 10
const PIN_LENGTH = 6
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

const clone = <T,>(value: T): T => structuredClone(value)

function randomHex(bytes: number): string {
  const buffer = new Uint8Array(bytes)
  crypto.getRandomValues(buffer)
  return Array.from(buffer, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function digest(value: string, salt: string): Promise<string> {
  const encoded = new TextEncoder().encode(`${salt}:${value}`)
  const hash = await crypto.subtle.digest('SHA-256', encoded)
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function generateRecoveryKey(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  const chars = Array.from(bytes, (byte) => RECOVERY_ALPHABET[byte % RECOVERY_ALPHABET.length])
  return chunk(chars.join(''), 4).join('-')
}

function chunk(value: string, size: number): string[] {
  const parts: string[] = []
  for (let index = 0; index < value.length; index += size) parts.push(value.slice(index, index + size))
  return parts
}

interface AccessRecord {
  salt: string
  passwordDigest: string
  pinDigest: string
  recoveryDigest: string
}

const access: {
  record: AccessRecord | null
  failedAttempts: number
  lockedUntil: number | null
} = { record: null, failedAttempts: 0, lockedUntil: null }

function currentLock(): number | null {
  if (access.lockedUntil && access.lockedUntil > Date.now()) return access.lockedUntil
  if (access.lockedUntil) {
    access.lockedUntil = null
    access.failedAttempts = 0
  }
  return null
}

function registerFailure(): AccessResult {
  access.failedAttempts += 1
  if (access.failedAttempts >= MAX_FAILED_ATTEMPTS) {
    access.lockedUntil = Date.now() + LOCKOUT_MS
    return { ok: false, reason: 'locked', lockedUntil: access.lockedUntil }
  }
  return {
    ok: false,
    reason: 'invalid',
    remainingAttempts: MAX_FAILED_ATTEMPTS - access.failedAttempts,
  }
}

function registerSuccess(): AccessResult {
  access.failedAttempts = 0
  access.lockedUntil = null
  return { ok: true }
}

export const prototypeAuth: VictorAuthService = {
  async getAccessStatus(): Promise<AccessStatus> {
    await wait(READ_LATENCY_MS)
    return {
      configured: access.record !== null,
      passwordSet: access.record !== null,
      pinSet: access.record !== null,
      recoveryKeySet: access.record !== null,
      lockedUntil: currentLock(),
    }
  },

  async setupAccess({ password, pin }) {
    await wait(AUTH_LATENCY_MS)
    if (password.length < PASSWORD_MIN_LENGTH) throw new Error('Password is too short.')
    if (!new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin)) throw new Error('PIN must be six digits.')
    const recoveryKey = generateRecoveryKey()
    const salt = randomHex(16)
    access.record = {
      salt,
      passwordDigest: await digest(password, salt),
      pinDigest: await digest(pin, salt),
      recoveryDigest: await digest(recoveryKey, salt),
    }
    access.failedAttempts = 0
    access.lockedUntil = null
    return { recoveryKey }
  },

  async unlockWithPin(pin) {
    await wait(AUTH_LATENCY_MS)
    if (!access.record) return { ok: false, reason: 'not_configured' }
    const lockedUntil = currentLock()
    if (lockedUntil) return { ok: false, reason: 'locked', lockedUntil }
    const matches = (await digest(pin, access.record.salt)) === access.record.pinDigest
    return matches ? registerSuccess() : registerFailure()
  },

  async unlockWithPassword(password) {
    await wait(AUTH_LATENCY_MS)
    if (!access.record) return { ok: false, reason: 'not_configured' }
    const lockedUntil = currentLock()
    if (lockedUntil) return { ok: false, reason: 'locked', lockedUntil }
    const matches = (await digest(password, access.record.salt)) === access.record.passwordDigest
    return matches ? registerSuccess() : registerFailure()
  },

  async verifyRecoveryKey(recoveryKey) {
    await wait(AUTH_LATENCY_MS)
    if (!access.record) return { ok: false, reason: 'not_configured' }
    const normalised = recoveryKey.trim().toUpperCase()
    const matches = (await digest(normalised, access.record.salt)) === access.record.recoveryDigest
    return matches ? registerSuccess() : registerFailure()
  },

  async regenerateRecoveryKey() {
    await wait(AUTH_LATENCY_MS)
    if (!access.record) throw new Error('Access has not been set up.')
    const recoveryKey = generateRecoveryKey()
    access.record = { ...access.record, recoveryDigest: await digest(recoveryKey, access.record.salt) }
    return { recoveryKey }
  },
}

const store = {
  tasks: clone(SAMPLE_TASKS),
  conversations: clone(SAMPLE_CONVERSATIONS),
  messages: clone(SAMPLE_MESSAGES),
  memories: clone(SAMPLE_MEMORIES),
  knowledge: clone(SAMPLE_KNOWLEDGE),
  agents: clone(SAMPLE_AGENTS),
  approvals: clone(SAMPLE_APPROVALS),
  workflows: clone(SAMPLE_WORKFLOWS),
  capabilities: clone(SAMPLE_CAPABILITIES),
  settings: clone(DEFAULT_SETTINGS),
}

function upsert<T extends { id: string }>(list: T[], item: T): void {
  const index = list.findIndex((existing) => existing.id === item.id)
  if (index === -1) list.unshift(item)
  else list[index] = item
}

function sampleStamp(): string {
  return formatStamp(new Date())
}

function nextId(prefix: string): string {
  return `${prefix}-${randomHex(4)}`
}

export const prototypeData: VictorDataService = {
  async listTasks() {
    await wait(READ_LATENCY_MS)
    return clone(store.tasks)
  },
  async saveTask(task) {
    await wait(WRITE_LATENCY_MS)
    upsert(store.tasks, clone(task))
  },
  async createTask(input: NewTaskInput): Promise<Task> {
    await wait(WRITE_LATENCY_MS)
    const task: Task = {
      id: nextId('task'),
      title: input.title,
      notes: '',
      status: 'backlog',
      priority: input.priority,
      dueDate: input.dueDate,
      category: input.category,
      recurrence: 'none',
    }
    store.tasks.unshift(task)
    return clone(task)
  },
  async listSchedule() {
    await wait(READ_LATENCY_MS)
    return clone(SAMPLE_SCHEDULE)
  },

  async listConversations() {
    await wait(READ_LATENCY_MS)
    return clone(store.conversations)
  },
  async createConversation() {
    await wait(WRITE_LATENCY_MS)
    const conversation: Conversation = {
      id: nextId('conv'),
      title: 'New conversation',
      preview: 'No messages yet',
      updatedAt: sampleStamp(),
    }
    store.conversations.unshift(conversation)
    return clone(conversation)
  },
  async listMessages(conversationId) {
    await wait(READ_LATENCY_MS)
    return clone(store.messages.filter((message) => message.conversationId === conversationId))
  },
  async sendMessage(conversationId, content) {
    await wait(WRITE_LATENCY_MS)
    const userMessage: ChatMessage = {
      id: nextId('msg'),
      conversationId,
      role: 'user',
      authorLabel: 'You',
      content,
      createdAt: sampleStamp(),
    }
    const note: ChatMessage = {
      id: nextId('msg'),
      conversationId,
      role: 'system',
      authorLabel: 'Prototype',
      content: 'Saved on this screen only. Victor Core is not connected, so no reply was generated.',
      createdAt: sampleStamp(),
    }
    store.messages.push(userMessage, note)
    const conversation = store.conversations.find((item) => item.id === conversationId)
    if (conversation) {
      conversation.preview = content.slice(0, 80)
      conversation.updatedAt = sampleStamp()
      if (conversation.title === 'New conversation') conversation.title = content.slice(0, 40)
    }
    return clone(store.messages.filter((message) => message.conversationId === conversationId))
  },

  async listMemories() {
    await wait(READ_LATENCY_MS)
    return clone(store.memories)
  },
  async saveMemory(entry: MemoryEntry) {
    await wait(WRITE_LATENCY_MS)
    upsert(store.memories, clone(entry))
  },
  async deleteMemory(id) {
    await wait(WRITE_LATENCY_MS)
    store.memories = store.memories.filter((entry) => entry.id !== id)
  },

  async listKnowledge() {
    await wait(READ_LATENCY_MS)
    return clone(store.knowledge)
  },
  async addKnowledge(input: NewKnowledgeInput): Promise<KnowledgeDocument> {
    await wait(WRITE_LATENCY_MS)
    const document: KnowledgeDocument = {
      id: nextId('kn'),
      title: input.title,
      category: input.category,
      source: input.source || 'Entered manually (sample)',
      summary: input.summary || 'No summary provided.',
      status: 'not_processed',
      addedAt: todayIso(),
    }
    store.knowledge.unshift(document)
    return clone(document)
  },

  async listDevices(): Promise<Device[]> {
    await wait(READ_LATENCY_MS)
    return clone(SAMPLE_DEVICES)
  },

  async listAgents() {
    await wait(READ_LATENCY_MS)
    return clone(store.agents)
  },
  async saveAgent(agent: Agent) {
    await wait(WRITE_LATENCY_MS)
    upsert(store.agents, clone(agent))
  },
  async registerAgent(input: NewAgentInput): Promise<Agent> {
    await wait(WRITE_LATENCY_MS)
    const agent: Agent = {
      id: nextId('agent'),
      name: input.name,
      kind: 'planned',
      role: input.role,
      responsibility: input.responsibility,
      owner: 'You',
      connection: 'registered',
      availability: 'Registered as a concept — not connected',
      lastActivity: null,
      assignedTasks: [],
      permissions: [],
      approvalRequirement: 'always',
      delegationPolicy: 'manual_only',
      capabilities: [],
    }
    store.agents.push(agent)
    return clone(agent)
  },
  async listDelegationEvents() {
    await wait(READ_LATENCY_MS)
    return clone(SAMPLE_DELEGATION_EVENTS)
  },

  async listApprovals() {
    await wait(READ_LATENCY_MS)
    return clone(store.approvals)
  },
  async resolveApproval(id, decision) {
    await wait(WRITE_LATENCY_MS)
    const approval = store.approvals.find((item) => item.id === id)
    if (approval) approval.status = decision
  },

  async listCapabilities(): Promise<Capability[]> {
    await wait(READ_LATENCY_MS)
    return clone(store.capabilities)
  },
  async saveCapability(capability: Capability) {
    await wait(WRITE_LATENCY_MS)
    upsert(store.capabilities, clone(capability))
  },
  async listWorkflows() {
    await wait(READ_LATENCY_MS)
    return clone(store.workflows)
  },
  async saveWorkflow(workflow: Workflow) {
    await wait(WRITE_LATENCY_MS)
    upsert(store.workflows, clone(workflow))
  },
  async listIntegrations() {
    await wait(READ_LATENCY_MS)
    return clone(SAMPLE_INTEGRATIONS)
  },
  async listSecurityEvents() {
    await wait(READ_LATENCY_MS)
    return clone(SAMPLE_SECURITY_EVENTS)
  },
  async listConfigChanges() {
    await wait(READ_LATENCY_MS)
    return clone(SAMPLE_CONFIG_CHANGES)
  },

  async getSettings() {
    await wait(READ_LATENCY_MS)
    return clone(store.settings)
  },
  async updateSettings(section, value) {
    await wait(WRITE_LATENCY_MS)
    Object.assign(store.settings[section], clone(value))
  },
}
