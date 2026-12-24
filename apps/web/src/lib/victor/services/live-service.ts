import { DEFAULT_SETTINGS } from '../sample-data'
import { formatStamp, todayIso } from '../dates'
import type {
  Agent,
  Approval,
  Capability,
  ChatMessage,
  ConfigChange,
  Conversation,
  DelegationEvent,
  Device,
  Integration,
  KnowledgeDocument,
  MemoryCategory,
  MemoryEntry,
  Priority,
  Recurrence,
  ScheduleItem,
  SecurityEvent,
  SettingsSection,
  Task,
  TaskStatus,
  VictorSettings,
  Workflow,
  WorkflowNode,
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

const LOCAL_SETTINGS_KEY = 'victor:studio-local-settings:v1'

function canUseStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
}

function randomHex(bytes: number): string {
  const buffer = new Uint8Array(bytes)
  crypto.getRandomValues(buffer)
  return Array.from(buffer, (b) => b.toString(16).padStart(2, '0')).join('')
}

/**
 * Server-backed Victor Owner Authentication client (/api/auth/owner/*).
 * Zero authentication secrets are ever stored in localStorage.
 */
export const liveAuth: VictorAuthService = {
  async getAccessStatus(): Promise<AccessStatus> {
    const res = await fetch('/api/auth/owner/status', { cache: 'no-store' })
    const data = await res.json().catch(() => ({}))
    const configured = Boolean(data?.configured)
    return {
      configured,
      passwordSet: configured,
      pinSet: configured,
      recoveryKeySet: configured,
      lockedUntil: data?.pinLockedUntil ?? data?.passwordLockedUntil ?? null,
    }
  },

  async setupAccess({ password, pin }) {
    const res = await fetch('/api/auth/owner/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password, pin }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error(data?.error || 'Owner setup failed.')
    }
    return { recoveryKey: String(data.recoveryKey) }
  },

  async unlockWithPin(pin) {
    const res = await fetch('/api/auth/owner/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ method: 'pin', pin }),
    })
    const data = await res.json().catch(() => ({}))
    if (res.ok && data.ok) return { ok: true }
    if (data?.reason === 'locked' && typeof data.lockedUntil === 'number') {
      return { ok: false, reason: 'locked', lockedUntil: data.lockedUntil }
    }
    if (data?.reason === 'not_configured') return { ok: false, reason: 'not_configured' }
    return { ok: false, reason: 'invalid', remainingAttempts: Number(data?.remainingAttempts ?? 0) }
  },

  async unlockWithPassword(password) {
    const res = await fetch('/api/auth/owner/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ method: 'password', password }),
    })
    const data = await res.json().catch(() => ({}))
    if (res.ok && data.ok) return { ok: true }
    if (data?.reason === 'locked' && typeof data.lockedUntil === 'number') {
      return { ok: false, reason: 'locked', lockedUntil: data.lockedUntil }
    }
    if (data?.reason === 'not_configured') return { ok: false, reason: 'not_configured' }
    return { ok: false, reason: 'invalid', remainingAttempts: Number(data?.remainingAttempts ?? 0) }
  },

  async verifyRecoveryKey() {
    return { ok: false, reason: 'invalid', remainingAttempts: 0 }
  },

  async regenerateRecoveryKey() {
    throw new Error('Use Change Master Password & PIN below to rotate your credentials and recovery key.')
  },
}

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const msg = typeof data?.error === 'string' ? data.error : `Request failed (HTTP ${res.status})`
    throw new Error(msg)
  }
  return data as T
}

function mapStateToTaskStatus(state: string, dueAt?: string | null): TaskStatus {
  if (state === 'completed') return 'done'
  if (state === 'in_progress') return 'in_progress'
  if (dueAt && dueAt.slice(0, 10) === todayIso()) return 'today'
  return 'backlog'
}

function mapTaskStatusToState(status: TaskStatus): string {
  if (status === 'done') return 'completed'
  if (status === 'in_progress') return 'in_progress'
  return 'planned'
}

function mapPriority(p: unknown): Priority {
  if (p === 'high' || p === 'urgent') return 'high'
  if (p === 'low') return 'low'
  return 'medium'
}

function mapRecurrence(r: unknown): Recurrence {
  if (r === 'daily' || r === 'weekly' || r === 'monthly') return r
  return 'none'
}

function mapMemoryCategory(cat: unknown): MemoryCategory {
  const map: Record<string, MemoryCategory> = {
    personal_context: 'personal_context',
    preferences: 'preferences',
    preference: 'preferences',
    projects: 'projects',
    project: 'projects',
    decisions: 'decisions',
    decision: 'decisions',
    routines: 'routines',
    routine: 'routines',
    important_facts: 'important_facts',
    fact: 'important_facts',
    conversation: 'conversation',
    identity: 'personal_context',
  }
  return typeof cat === 'string' && map[cat] ? map[cat] : 'important_facts'
}

function mapMemoryCategoryToBackend(cat: MemoryCategory): string {
  const map: Record<MemoryCategory, string> = {
    personal_context: 'identity',
    preferences: 'preference',
    projects: 'project',
    decisions: 'decision',
    routines: 'routine',
    important_facts: 'fact',
    conversation: 'conversation',
  }
  return map[cat] ?? 'fact'
}

function toIsoDate(raw: unknown): string {
  if (typeof raw !== 'string' || !raw) return todayIso()
  return raw.slice(0, 10)
}

function formatBackendStamp(raw: unknown): string {
  if (typeof raw !== 'string' || !raw) return formatStamp(new Date())
  const parsed = new Date(raw)
  return Number.isNaN(parsed.getTime()) ? String(raw) : formatStamp(parsed)
}

function readLocalSettings(): Partial<VictorSettings> {
  if (!canUseStorage()) return {}
  try {
    const raw = window.localStorage.getItem(LOCAL_SETTINGS_KEY)
    return raw ? (JSON.parse(raw) as Partial<VictorSettings>) : {}
  } catch {
    return {}
  }
}

function writeLocalSettings(next: Partial<VictorSettings>): void {
  if (!canUseStorage()) return
  window.localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(next))
}

let cachedStudio: any = null
let cachedToolsPayload: any = null

async function fetchStudio() {
  const data = await apiJson<{ studio: any }>('/api/victor/studio')
  cachedStudio = data.studio
  return data.studio
}

async function fetchTools() {
  const data = await apiJson<any>('/api/victor/tools')
  cachedToolsPayload = data
  return data
}

export const liveData: VictorDataService = {
  async listTasks(): Promise<Task[]> {
    const data = await apiJson<{ items?: any[] }>('/api/tasks')
    return (data.items ?? [])
      .filter((item) => item.kind !== 'event')
      .map((item) => ({
        id: String(item.id),
        title: String(item.title ?? ''),
        notes: String(item.notes ?? ''),
        status: mapStateToTaskStatus(String(item.state ?? 'planned'), item.dueAt),
        priority: mapPriority(item.priority),
        dueDate: item.dueAt ? toIsoDate(item.dueAt) : '',
        category: String(item.projectTag ?? 'General'),
        recurrence: mapRecurrence(item.recurrence),
      }))
  },

  async saveTask(task: Task): Promise<void> {
    await apiJson('/api/tasks', {
      method: 'PATCH',
      body: JSON.stringify({
        id: task.id,
        title: task.title,
        notes: task.notes,
        state: mapTaskStatusToState(task.status),
        priority: task.priority,
        dueAt: task.dueDate ? `${task.dueDate}T12:00:00.000Z` : null,
        projectTag: task.category || null,
        recurrence: task.recurrence,
      }),
    })
  },

  async createTask(input: NewTaskInput): Promise<Task> {
    const data = await apiJson<{ item: any }>('/api/tasks', {
      method: 'POST',
      body: JSON.stringify({
        kind: 'task',
        title: input.title,
        priority: input.priority,
        dueAt: input.dueDate ? `${input.dueDate}T12:00:00.000Z` : undefined,
        projectTag: input.category || undefined,
      }),
    })
    const item = data.item
    return {
      id: String(item.id),
      title: String(item.title ?? input.title),
      notes: String(item.notes ?? ''),
      status: mapStateToTaskStatus(String(item.state ?? 'planned'), item.dueAt),
      priority: mapPriority(item.priority ?? input.priority),
      dueDate: item.dueAt ? toIsoDate(item.dueAt) : input.dueDate,
      category: String(item.projectTag ?? input.category ?? 'General'),
      recurrence: mapRecurrence(item.recurrence),
    }
  },

  async deleteTask(id: string): Promise<void> {
    await apiJson(`/api/tasks?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
  },

  async listSchedule(): Promise<ScheduleItem[]> {
    const data = await apiJson<{ items?: any[] }>('/api/tasks')
    return (data.items ?? [])
      .filter((item) => item.kind === 'event' || item.kind === 'reminder')
      .map((item) => {
        const start = item.startAt || item.dueAt || item.createdAt
        const parsed = start ? new Date(start) : new Date()
        const time = Number.isNaN(parsed.getTime())
          ? '09:00'
          : `${String(parsed.getHours()).padStart(2, '0')}:${String(parsed.getMinutes()).padStart(2, '0')}`
        let durationMinutes = 30
        if (item.startAt && item.endAt) {
          const diff = (new Date(item.endAt).getTime() - new Date(item.startAt).getTime()) / 60000
          if (Number.isFinite(diff) && diff > 0) durationMinutes = Math.round(diff)
        }
        return {
          id: String(item.id),
          time,
          durationMinutes,
          title: String(item.title ?? ''),
          kind: item.kind === 'event' ? 'event' : 'reminder',
        }
      })
  },

  async listConversations(): Promise<Conversation[]> {
    const data = await apiJson<{ conversations?: any[] }>('/api/victor/conversations?limit=30')
    return (data.conversations ?? []).map((conv) => ({
      id: String(conv.id),
      title: String(conv.title || 'Untitled conversation'),
      preview: 'Synced from Victor Core',
      updatedAt: formatBackendStamp(conv.updated_at || conv.created_at),
    }))
  },

  async createConversation(): Promise<Conversation> {
    const data = await apiJson<{ conversation: any }>('/api/victor/conversations', {
      method: 'POST',
      body: JSON.stringify({ title: 'New conversation' }),
    })
    const conv = data.conversation
    return {
      id: String(conv.id),
      title: String(conv.title || 'New conversation'),
      preview: 'No messages yet',
      updatedAt: formatBackendStamp(conv.updated_at || conv.created_at),
    }
  },

  async listMessages(conversationId: string): Promise<ChatMessage[]> {
    const data = await apiJson<{ messages?: any[] }>(
      `/api/victor/conversations/${encodeURIComponent(conversationId)}`,
    )
    return (data.messages ?? []).map((msg) => ({
      id: String(msg.id),
      conversationId: String(msg.conversation_id ?? conversationId),
      role: msg.role === 'user' ? 'user' : msg.role === 'system' ? 'system' : 'victor',
      authorLabel: msg.role === 'user' ? 'You' : msg.role === 'system' ? 'System' : 'Victor',
      content: String(msg.content ?? ''),
      createdAt: formatBackendStamp(msg.created_at),
    }))
  },

  async sendMessage(conversationId: string, content: string): Promise<ChatMessage[]> {
    await apiJson('/api/victor/chat', {
      method: 'POST',
      body: JSON.stringify({
        message: content,
        conversationId,
        deviceType: 'web',
        stream: false,
      }),
    })
    return this.listMessages(conversationId)
  },

  async listMemories(): Promise<MemoryEntry[]> {
    const data = await apiJson<{ memories?: any[] }>('/api/victor/memories?limit=100')
    return (data.memories ?? []).map((m) => {
      const content = String(m.content ?? '')
      const firstLine = content.split('\n')[0] || content
      return {
        id: String(m.id),
        category: mapMemoryCategory(m.category),
        title: firstLine.slice(0, 72) || 'Memory',
        body: content,
        source: String(m.provenance || m.sourceRef || 'Victor Core'),
        status: 'confirmed',
        createdAt: toIsoDate(m.createdAt),
        updatedAt: toIsoDate(m.updatedAt || m.createdAt),
        archived: false,
      }
    })
  },

  async saveMemory(entry: MemoryEntry): Promise<void> {
    if (entry.id && !entry.id.startsWith('mem-')) {
      await apiJson(`/api/victor/memories/${encodeURIComponent(entry.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          content: entry.body || entry.title,
          category: mapMemoryCategoryToBackend(entry.category),
        }),
      })
      return
    }
    await apiJson('/api/victor/memories', {
      method: 'POST',
      body: JSON.stringify({
        content: entry.body || entry.title,
        category: mapMemoryCategoryToBackend(entry.category),
        source: entry.source || 'command_centre',
      }),
    })
  },

  async deleteMemory(id: string): Promise<void> {
    await apiJson(`/api/victor/memories/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
  },

  async listKnowledge(): Promise<KnowledgeDocument[]> {
    const data = await apiJson<{ documents?: any[] }>('/api/victor/knowledge')
    return (data.documents ?? []).map((doc) => ({
      id: String(doc.id),
      title: String(doc.title ?? 'Untitled document'),
      category: 'documents',
      source: String(doc.source_uri || doc.mime_type || 'Supabase Knowledge'),
      summary: `${doc.chunk_count ?? 0} indexed chunks`,
      status: Number(doc.chunk_count ?? 0) > 0 ? 'sample_indexed' : 'not_processed',
      addedAt: toIsoDate(doc.created_at),
    }))
  },

  async addKnowledge(input: NewKnowledgeInput): Promise<KnowledgeDocument> {
    const data = await apiJson<{ document?: any; chunkCount?: number }>('/api/victor/knowledge', {
      method: 'POST',
      body: JSON.stringify({
        title: input.title,
        content: input.summary || input.title,
        sourceUri: input.source || undefined,
        projectTag: input.category,
      }),
    })
    const doc = data.document
    return {
      id: String(doc?.id ?? `kn-${Date.now()}`),
      title: String(doc?.title ?? input.title),
      category: input.category,
      source: String(doc?.source_uri ?? input.source ?? 'Manual entry'),
      summary: input.summary || `${data.chunkCount ?? 1} indexed chunks`,
      status: 'sample_indexed',
      addedAt: todayIso(),
    }
  },

  async listDevices(): Promise<Device[]> {
    const data = await apiJson<{ devices?: any[] }>('/api/devices')
    return (data.devices ?? []).map((d) => {
      const rawType = String(d.type ?? '').toLowerCase()
      const type: Device['type'] =
        rawType === 'android' || rawType === 'phone' || rawType === 'mobile'
          ? 'phone'
          : rawType === 'tablet'
            ? 'tablet'
            : rawType === 'speaker'
              ? 'speaker'
              : 'laptop'
      const rawStatus = String(d.status ?? '').toLowerCase()
      const state: Device['state'] =
        rawStatus === 'online' || rawStatus === 'active'
          ? 'online'
          : rawStatus === 'revoked'
            ? 'revoked'
            : 'offline'
      return {
        id: String(d.id),
        name: String(d.name ?? 'Registered device'),
        type,
        state,
        lastSeen: formatBackendStamp(d.last_seen || d.enrolled_at),
        permissions: [`Type: ${d.type || 'device'}`, `Status: ${d.status || 'unknown'}`],
      }
    })
  },

  async listAgents(): Promise<Agent[]> {
    const studio = await fetchStudio()
    const agents: any[] = studio?.agents ?? []
    return agents.map((a, idx) => ({
      id: String(a.id),
      name: String(a.name),
      kind: idx === 0 || a.id === 'agent-victor-core' ? 'orchestrator' : 'managed',
      role: String(a.role ?? ''),
      responsibility: String(a.systemInstructions ?? ''),
      owner: 'You',
      connection: a.enabled ? 'core' : 'not_connected',
      availability: a.enabled ? 'Configured in Control Studio' : 'Disabled in Control Studio',
      lastActivity: null,
      assignedTasks: [],
      permissions: Array.isArray(a.allowedCapabilities) ? a.allowedCapabilities : [],
      approvalRequirement: 'consequential',
      delegationPolicy: 'ask_first',
      capabilities: Array.isArray(a.allowedCapabilities) ? a.allowedCapabilities : [],
    }))
  },

  async saveAgent(agent: Agent): Promise<void> {
    const studio = cachedStudio ?? (await fetchStudio())
    const existing: any[] = Array.isArray(studio?.agents) ? [...studio.agents] : []
    const mapped = {
      id: agent.id,
      name: agent.name,
      role: agent.role,
      systemInstructions: agent.responsibility,
      modelPreference: 'auto',
      allowedCapabilities: agent.capabilities,
      enabled: agent.connection === 'core',
    }
    const idx = existing.findIndex((item) => item.id === agent.id)
    if (idx === -1) existing.push(mapped)
    else existing[idx] = { ...existing[idx], ...mapped }
    const res = await apiJson<{ studio: any }>('/api/victor/studio', {
      method: 'POST',
      body: JSON.stringify({ agents: existing }),
    })
    cachedStudio = res.studio
  },

  async registerAgent(input: NewAgentInput): Promise<Agent> {
    const id = `agent-${randomHex(4)}`
    const agent: Agent = {
      id,
      name: input.name,
      kind: 'managed',
      role: input.role,
      responsibility: input.responsibility,
      owner: 'You',
      connection: 'core',
      availability: 'Configured in Control Studio',
      lastActivity: null,
      assignedTasks: [],
      permissions: [],
      approvalRequirement: 'always',
      delegationPolicy: 'manual_only',
      capabilities: [],
    }
    await this.saveAgent(agent)
    return agent
  },

  async listDelegationEvents(): Promise<DelegationEvent[]> {
    // No backend delegation event stream exists yet; return empty honestly.
    return []
  },

  async listApprovals(): Promise<Approval[]> {
    const data = await fetchTools()
    const pending: any[] = data?.pendingApprovals ?? []
    return pending.map((p) => ({
      id: String(p.id),
      token: String(p.token),
      capabilityId: String(p.capability_id),
      expiresAt: String(p.expires_at),
      title: String(p.action_name || p.capability_id),
      requestedBy: 'Victor VTE',
      risk: 'high',
      detail: JSON.stringify(p.params ?? {}),
      status: 'pending',
    }))
  },

  async resolveApproval(id: string, decision: 'approved' | 'declined'): Promise<void> {
    const data = cachedToolsPayload ?? (await fetchTools())
    const match = (data?.pendingApprovals ?? []).find((p: any) => String(p.id) === id)
    if (!match?.token) {
      throw new Error('Approval token not found or already expired.')
    }
    await apiJson('/api/victor/tools', {
      method: 'POST',
      body: JSON.stringify({
        token: match.token,
        decision: decision === 'approved' ? 'approve' : 'deny',
      }),
    })
    cachedToolsPayload = null
  },

  async listCapabilities(): Promise<Capability[]> {
    const data = await fetchTools()
    const caps: any[] = data?.capabilities ?? []
    const health: Record<string, { status?: string }> = data?.registryHealth ?? {}
    return caps.map((c) => {
      const level = Number(c.authorityLevel ?? 0)
      const capHealth = health[c.id]?.status
      const availability: Capability['availability'] =
        level >= 4
          ? 'restricted'
          : level === 3
            ? 'approval_required'
            : capHealth === 'healthy' || capHealth === 'available' || !capHealth
              ? 'available'
              : 'unavailable'
      return {
        id: String(c.id),
        name: String(c.name ?? c.id),
        kind: 'tool',
        category: String(c.category ?? 'general'),
        description: String(c.description ?? ''),
        permission: `VTE Level L${level}`,
        approvalRequired: level >= 3,
        availability,
      }
    })
  },

  async saveCapability(_capability: Capability): Promise<void> {
    throw new Error('Capability policy levels are enforced by Victor Core VTE and cannot be altered from the UI.')
  },

  async listWorkflows(): Promise<Workflow[]> {
    const studio = await fetchStudio()
    const wfs: any[] = studio?.workflows ?? []
    return wfs.map((wf) => ({
      id: String(wf.id),
      name: String(wf.name ?? 'Untitled workflow'),
      status: wf.enabled ? 'draft' : 'paused',
      nodes: Array.isArray(wf.steps)
        ? wf.steps.map((step: any, i: number): WorkflowNode => ({
            id: String(step.id ?? `step-${i + 1}`),
            kind: i === 0 ? 'trigger' : step.requiresApproval ? 'approval' : 'tool',
            label: String(step.name ?? step.capabilityId ?? 'Step'),
            detail: step.capabilityId ? String(step.capabilityId) : undefined,
          }))
        : [],
    }))
  },

  async saveWorkflow(workflow: Workflow): Promise<void> {
    const studio = cachedStudio ?? (await fetchStudio())
    const existing: any[] = Array.isArray(studio?.workflows) ? [...studio.workflows] : []
    const mapped = {
      id: workflow.id,
      name: workflow.name,
      description: `Saved from Control Studio (${workflow.nodes.length} steps)`,
      triggerType: 'manual',
      enabled: workflow.status !== 'paused',
      steps: workflow.nodes.map((node, i) => ({
        id: node.id || `step-${i + 1}`,
        name: node.label,
        capabilityId: node.detail || 'vic.capability.list',
        requiresApproval: node.kind === 'approval',
      })),
    }
    const idx = existing.findIndex((item) => item.id === workflow.id)
    if (idx === -1) existing.unshift(mapped)
    else existing[idx] = mapped
    const res = await apiJson<{ studio: any }>('/api/victor/studio', {
      method: 'POST',
      body: JSON.stringify({ workflows: existing }),
    })
    cachedStudio = res.studio
  },

  async listIntegrations(): Promise<Integration[]> {
    const [data, toolsData] = await Promise.all([
      apiJson<{ providers?: any[] }>('/api/settings/api-keys'),
      fetchTools().catch(() => null),
    ])
    const providerIntegrations: Integration[] = (data.providers ?? []).map((p) => ({
      id: `provider-${p.provider_id}`,
      name: String(p.name || p.provider_id),
      category: p.provider_id === 'brave' ? 'research' : 'external_agents',
      description: p.is_configured
        ? `Configured in Victor settings${p.model_override ? ` · model: ${p.model_override}` : ''}`
        : 'API key not configured in /settings',
      state: p.is_configured ? 'connected' : 'not_connected',
    }))

    const emailHealth = toolsData?.registryHealth?.['vic.email.send']
    const emailConnected = emailHealth?.status === 'healthy'
    const emailIntegration: Integration = {
      id: 'service-email-send',
      name: 'Email Delivery (Resend / Webhook)',
      category: 'communication',
      description: emailConnected
        ? 'Outbound email configured via RESEND_API_KEY or EMAIL_WEBHOOK_URL (L3 approval required).'
        : String(emailHealth?.reason || 'Configure RESEND_API_KEY or EMAIL_WEBHOOK_URL on the server.'),
      state: emailConnected ? 'connected' : 'not_connected',
    }

    return [...providerIntegrations, emailIntegration]
  },

  async listSecurityEvents(): Promise<SecurityEvent[]> {
    const data = cachedToolsPayload ?? (await fetchTools())
    const logs: any[] = data?.recentExecutions ?? data?.auditLog ?? []
    return logs.map((entry) => ({
      id: String(entry.id),
      time: formatBackendStamp(entry.created_at),
      event: String(entry.event_type || entry.capability_id || 'VTE Audit'),
      detail: String(entry.details || entry.reason || entry.state || ''),
    }))
  },

  async listConfigChanges(): Promise<ConfigChange[]> {
    const studio = cachedStudio ?? (await fetchStudio())
    if (!studio?.updatedAt) return []
    return [
      {
        id: 'studio-sync',
        time: formatBackendStamp(studio.updatedAt),
        summary: 'Control Studio configuration synced with Supabase user metadata.',
      },
    ]
  },

  async getSettings(): Promise<VictorSettings> {
    const [prefsRes, studioRes] = await Promise.all([
      apiJson<{ preferences?: any; snapshot?: any }>('/api/settings/preferences').catch(() => ({})),
      fetchStudio().catch(() => null),
    ])
    const local = readLocalSettings()
    const serverUi = (studioRes?.uiSettings ?? {}) as Partial<VictorSettings>
    const prefs = (prefsRes as any)?.preferences
    const personality = prefs?.personality
    const toneMap: Record<string, VictorSettings['identity']['tone']> = {
      warm: 'warm',
      neutral: 'neutral',
      formal: 'formal',
      tactical: 'direct',
      direct: 'direct',
    }
    return {
      ...structuredClone(DEFAULT_SETTINGS),
      ...local,
      ...serverUi,
      identity: {
        ...DEFAULT_SETTINGS.identity,
        ...local.identity,
        ...serverUi.identity,
        tone: toneMap[personality?.tonePreset] ?? serverUi.identity?.tone ?? local.identity?.tone ?? DEFAULT_SETTINGS.identity.tone,
        responseLength:
          personality?.conciseResponses === true
            ? 'short'
            : serverUi.identity?.responseLength ?? local.identity?.responseLength ?? DEFAULT_SETTINGS.identity.responseLength,
        instructions: personality?.customInstructions ?? serverUi.identity?.instructions ?? local.identity?.instructions ?? '',
      },
      preferences: {
        ...DEFAULT_SETTINGS.preferences,
        ...local.preferences,
        ...serverUi.preferences,
        mode: prefs?.experienceMode === 'advanced' ? 'advanced' : serverUi.preferences?.mode ?? local.preferences?.mode ?? 'simple',
        density:
          studioRes?.visualTheme?.hudDensity === 'compact'
            ? 'compact'
            : serverUi.preferences?.density ?? local.preferences?.density ?? 'comfortable',
      },
    }
  },

  async updateSettings<S extends SettingsSection>(section: S, value: VictorSettings[S]): Promise<void> {
    const local = readLocalSettings()
    writeLocalSettings({ ...local, [section]: value })

    const studioPayload: Record<string, unknown> = {
      uiSettings: { [section]: value },
    }
    if (section === 'preferences') {
      const prefVal = value as VictorSettings['preferences']
      studioPayload.visualTheme = { hudDensity: prefVal.density }
    }

    const syncCalls: Promise<unknown>[] = [
      apiJson('/api/victor/studio', {
        method: 'POST',
        body: JSON.stringify(studioPayload),
      }),
    ]

    if (section === 'identity') {
      const idVal = value as VictorSettings['identity']
      syncCalls.push(
        apiJson('/api/settings/preferences', {
          method: 'POST',
          body: JSON.stringify({
            personality: {
              tonePreset: idVal.tone === 'direct' ? 'tactical' : idVal.tone,
              conciseResponses: idVal.responseLength === 'short',
              customInstructions: idVal.instructions,
            },
          }),
        })
      )
    } else if (section === 'preferences') {
      const prefVal = value as VictorSettings['preferences']
      syncCalls.push(
        apiJson('/api/settings/preferences', {
          method: 'POST',
          body: JSON.stringify({
            experienceMode: prefVal.mode,
          }),
        })
      )
    }

    const results = await Promise.all(syncCalls)
    const studioResult = results[0] as { studio?: any } | undefined
    if (studioResult?.studio) {
      cachedStudio = studioResult.studio
    }
  },
}
