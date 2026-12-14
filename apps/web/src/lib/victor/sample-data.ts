import type {
  Agent,
  Approval,
  Capability,
  ChatMessage,
  Conversation,
  ConfigChange,
  Device,
  DelegationEvent,
  Integration,
  KnowledgeDocument,
  MemoryEntry,
  ScheduleItem,
  SecurityEvent,
  Task,
  VictorSettings,
  Workflow,
} from './types'
import { isoDaysFromToday, todayIso } from './dates'

/*
 * Centralised PROTOTYPE sample data. Nothing here is read from or written to
 * a Victor backend. Every consumer must label it as sample data in the UI.
 * Dates are anchored to the day the prototype loads, so the sample stays
 * current instead of drifting into the past.
 */

const day = (offset: number) => isoDaysFromToday(offset)
const at = (offset: number, time: string) => `${day(offset)}T${time}:00`
const stamp = (offset: number, time: string) => `${day(offset)} ${time}`

export const SAMPLE_TODAY = todayIso()

export const SAMPLE_TASKS: Task[] = [
  {
    id: 'task-1',
    title: 'Review quarterly household budget',
    notes: 'Compare utilities and subscriptions against last quarter.',
    status: 'in_progress',
    priority: 'high',
    dueDate: day(0),
    category: 'Personal',
    recurrence: 'monthly',
  },
  {
    id: 'task-2',
    title: 'Draft agenda for Thalos planning review',
    notes: 'Outline three decisions and two open questions for the business assistant.',
    status: 'today',
    priority: 'high',
    dueDate: day(0),
    category: 'Business',
    recurrence: 'none',
  },
  {
    id: 'task-3',
    title: 'Book dentist appointment',
    notes: 'Morning slots preferred.',
    status: 'backlog',
    priority: 'medium',
    dueDate: day(2),
    category: 'Health',
    recurrence: 'none',
  },
  {
    id: 'task-4',
    title: 'Weekly review of inbox routines',
    notes: 'Archive, reply, and flag follow-ups.',
    status: 'backlog',
    priority: 'low',
    dueDate: day(3),
    category: 'Routines',
    recurrence: 'weekly',
  },
  {
    id: 'task-5',
    title: 'Plan Victor knowledge import',
    notes: 'Choose the first ten reference documents to add to the library.',
    status: 'backlog',
    priority: 'medium',
    dueDate: day(6),
    category: 'Projects',
    recurrence: 'none',
  },
  {
    id: 'task-6',
    title: 'Renew passport photos',
    notes: '',
    status: 'done',
    priority: 'low',
    dueDate: day(-1),
    category: 'Personal',
    recurrence: 'none',
  },
  {
    id: 'task-7',
    title: 'Daily water and stretch reminder',
    notes: 'Gentle reminder at mid-morning.',
    status: 'today',
    priority: 'low',
    dueDate: day(0),
    category: 'Routines',
    recurrence: 'daily',
  },
]

export const SAMPLE_SCHEDULE: ScheduleItem[] = [
  { id: 'sch-1', time: '08:30', durationMinutes: 15, title: 'Morning briefing (sample)', kind: 'reminder' },
  { id: 'sch-2', time: '09:30', durationMinutes: 60, title: 'Design review, studio call (sample)', kind: 'event' },
  { id: 'sch-3', time: '11:00', durationMinutes: 30, title: 'Stretch and water reminder', kind: 'reminder' },
  { id: 'sch-4', time: '13:00', durationMinutes: 45, title: 'Lunch with Maya (sample)', kind: 'event' },
  { id: 'sch-5', time: '16:30', durationMinutes: 30, title: 'Submit budget notes', kind: 'reminder' },
  { id: 'sch-6', time: '19:00', durationMinutes: 60, title: 'Family dinner (sample)', kind: 'event' },
]

export const SAMPLE_CONVERSATIONS: Conversation[] = [
  {
    id: 'conv-1',
    title: 'Budget review for December',
    preview: 'Let us compare utilities and subscriptions first.',
    updatedAt: at(0, '08:12'),
  },
  {
    id: 'conv-2',
    title: 'Thalos planning agenda',
    preview: 'Three decisions and two open questions.',
    updatedAt: at(-1, '17:40'),
  },
  {
    id: 'conv-3',
    title: 'Ideas for a reading routine',
    preview: 'A twenty-minute block before bed works well.',
    updatedAt: at(-3, '21:05'),
  },
]

export const SAMPLE_MESSAGES: ChatMessage[] = [
  {
    id: 'msg-1',
    conversationId: 'conv-1',
    role: 'user',
    authorLabel: 'You',
    content: 'Can we review the December budget? I want to see where the subscriptions are going.',
    createdAt: at(0, '08:10'),
  },
  {
    id: 'msg-2',
    conversationId: 'conv-1',
    role: 'victor',
    authorLabel: 'Victor',
    content:
      'Sample response: I would start with recurring subscriptions, then utilities, then one-off spending. Victor Core is not connected in this prototype, so this text is illustrative only.',
    createdAt: at(0, '08:10'),
  },
  {
    id: 'msg-3',
    conversationId: 'conv-1',
    role: 'delegated',
    authorLabel: 'Delegated · Thalos (sample)',
    content:
      'Sample delegated result: three subscriptions overlap in storage plans. This is demonstration content, not a real analysis.',
    createdAt: at(0, '08:11'),
  },
  {
    id: 'msg-4',
    conversationId: 'conv-2',
    role: 'user',
    authorLabel: 'You',
    content: 'Draft an agenda for the Thalos planning review.',
    createdAt: at(-1, '17:38'),
  },
  {
    id: 'msg-5',
    conversationId: 'conv-2',
    role: 'victor',
    authorLabel: 'Victor',
    content: 'Sample response: three decisions, two open questions, and a close-out action list.',
    createdAt: at(-1, '17:40'),
  },
]

export const SAMPLE_MEMORIES: MemoryEntry[] = [
  {
    id: 'mem-1',
    category: 'preferences',
    title: 'Prefers concise morning briefings',
    body: 'Short bullet summaries before 9am; detail on request.',
    source: 'Chat · Morning briefing (sample)',
    status: 'confirmed',
    createdAt: at(-19, '09:00'),
    updatedAt: at(-19, '09:00'),
    archived: false,
  },
  {
    id: 'mem-2',
    category: 'routines',
    title: 'Weekly inbox review on Friday afternoons',
    body: 'Usually scheduled between 15:00 and 16:00.',
    source: 'Task · Weekly review (sample)',
    status: 'confirmed',
    createdAt: at(-67, '15:20'),
    updatedAt: at(-25, '10:05'),
    archived: false,
  },
  {
    id: 'mem-3',
    category: 'projects',
    title: 'Thalos planning review every second Tuesday',
    body: 'Business planning checkpoint with three decisions and two open questions.',
    source: 'Chat · Thalos planning agenda (sample)',
    status: 'proposed',
    createdAt: at(-1, '17:41'),
    updatedAt: at(-1, '17:41'),
    archived: false,
  },
  {
    id: 'mem-4',
    category: 'personal_context',
    title: 'Lives in a two-person household',
    body: 'Shares budget planning with one partner (sample).',
    source: 'Onboarding note (sample)',
    status: 'confirmed',
    createdAt: at(-90, '12:00'),
    updatedAt: at(-90, '12:00'),
    archived: false,
  },
  {
    id: 'mem-5',
    category: 'decisions',
    title: 'Chose annual plan for note-taking app',
    body: 'Decided against monthly billing to reduce admin overhead.',
    source: 'Chat · Budget review (sample)',
    status: 'proposed',
    createdAt: at(0, '08:14'),
    updatedAt: at(0, '08:14'),
    archived: false,
  },
  {
    id: 'mem-6',
    category: 'important_facts',
    title: 'Dentist preference: morning appointments',
    body: 'Morning slots are preferred for routine appointments.',
    source: 'Task · Book dentist appointment (sample)',
    status: 'confirmed',
    createdAt: at(-120, '10:00'),
    updatedAt: at(-120, '10:00'),
    archived: true,
  },
  {
    id: 'mem-7',
    category: 'conversation',
    title: 'Asked about reading routine ideas',
    body: 'Conversation summary retained for context (sample).',
    source: 'Chat · Ideas for a reading routine (sample)',
    status: 'confirmed',
    createdAt: at(-3, '21:06'),
    updatedAt: at(-3, '21:06'),
    archived: false,
  },
]

export const SAMPLE_KNOWLEDGE: KnowledgeDocument[] = [
  {
    id: 'kn-1',
    title: 'Household budget template',
    category: 'documents',
    source: 'Uploaded file (sample)',
    summary: 'Monthly categories, recurring payments and a quarterly review checklist.',
    status: 'sample_indexed',
    addedAt: day(-38),
  },
  {
    id: 'kn-2',
    title: 'Reading routine notes',
    category: 'notes',
    source: 'Personal note (sample)',
    summary: 'Ideas for building a consistent evening reading habit.',
    status: 'sample_indexed',
    addedAt: day(-49),
  },
  {
    id: 'kn-3',
    title: 'Insurance policy summary',
    category: 'reference',
    source: 'Uploaded file (sample)',
    summary: 'Key coverage limits, renewal date and claim contacts.',
    status: 'sample_indexed',
    addedAt: day(-70),
  },
  {
    id: 'kn-4',
    title: 'Thalos onboarding handbook',
    category: 'reference',
    source: 'Link (sample)',
    summary: 'Reference notes for the business assistant. Not yet processed.',
    status: 'not_processed',
    addedAt: day(-8),
  },
]

export const SAMPLE_DEVICES: Device[] = [
  {
    id: 'dev-1',
    name: 'Victor phone (sample)',
    type: 'phone',
    state: 'sample_online',
    lastSeen: stamp(0, '08:02'),
    permissions: ['Notifications', 'Microphone (placeholder)', 'Local files'],
  },
  {
    id: 'dev-2',
    name: 'Work laptop (sample)',
    type: 'laptop',
    state: 'sample_online',
    lastSeen: stamp(0, '07:55'),
    permissions: ['Notifications', 'Calendar read'],
  },
  {
    id: 'dev-3',
    name: 'Tablet in kitchen (sample)',
    type: 'tablet',
    state: 'sample_offline',
    lastSeen: stamp(-2, '19:40'),
    permissions: ['Notifications'],
  },
  {
    id: 'dev-4',
    name: 'Living room speaker (sample)',
    type: 'speaker',
    state: 'never_connected',
    lastSeen: 'Never',
    permissions: [],
  },
]

export const SAMPLE_AGENTS: Agent[] = [
  {
    id: 'victor',
    name: 'Victor',
    kind: 'orchestrator',
    role: 'Primary orchestrator',
    responsibility: 'Understands requests, decides whether to handle or delegate them, and presents unified responses.',
    owner: 'You',
    connection: 'core',
    availability: 'Prototype: Victor Core not connected',
    lastActivity: null,
    assignedTasks: [],
    permissions: ['Read prototype data', 'Propose approvals'],
    approvalRequirement: 'consequential',
    delegationPolicy: 'ask_first',
    capabilities: ['Reasoning', 'Planning', 'Memory retrieval', 'Delegation'],
  },
  {
    id: 'thalos',
    name: 'Thalos',
    kind: 'managed',
    role: 'Business operations assistant',
    responsibility: 'Business operations and planning support.',
    owner: 'You',
    connection: 'not_connected',
    availability: 'Not connected',
    lastActivity: null,
    assignedTasks: [],
    permissions: [],
    approvalRequirement: 'always',
    delegationPolicy: 'manual_only',
    capabilities: ['Business planning', 'Operations summaries'],
  },
  {
    id: 'yuvi',
    name: 'YUVI',
    kind: 'managed',
    role: 'Business assistance and growth',
    responsibility: 'Business assistance and growth planning.',
    owner: 'You',
    connection: 'not_connected',
    availability: 'Not connected',
    lastActivity: null,
    assignedTasks: [],
    permissions: [],
    approvalRequirement: 'always',
    delegationPolicy: 'manual_only',
    capabilities: ['Growth research', 'Business assistance'],
  },
  {
    id: 'bhumi',
    name: 'Bhumi',
    kind: 'planned',
    role: 'Dedicated assistant',
    responsibility: 'Planned dedicated assistant. Not yet defined.',
    owner: 'You',
    connection: 'planned',
    availability: 'Planned, not registered',
    lastActivity: null,
    assignedTasks: [],
    permissions: [],
    approvalRequirement: 'always',
    delegationPolicy: 'manual_only',
    capabilities: [],
  },
  {
    id: 'agni',
    name: 'Agni',
    kind: 'planned',
    role: 'Dedicated assistant',
    responsibility: 'Planned dedicated assistant. Not yet defined.',
    owner: 'You',
    connection: 'planned',
    availability: 'Planned, not registered',
    lastActivity: null,
    assignedTasks: [],
    permissions: [],
    approvalRequirement: 'always',
    delegationPolicy: 'manual_only',
    capabilities: [],
  },
]

export const SAMPLE_DELEGATION_EVENTS: DelegationEvent[] = [
  { id: 'del-1', time: stamp(-1, '17:38'), agentId: 'victor', summary: 'Sample: received request to draft a planning agenda.' },
  { id: 'del-2', time: stamp(-1, '17:39'), agentId: 'thalos', summary: 'Sample: delegation proposed, not sent (Thalos not connected).' },
  { id: 'del-3', time: stamp(0, '08:11'), agentId: 'thalos', summary: 'Sample: demonstration result shown in chat.' },
]

export const SAMPLE_APPROVALS: Approval[] = [
  {
    id: 'apr-1',
    title: 'Send planning agenda to Thalos',
    requestedBy: 'Victor (sample)',
    risk: 'medium',
    detail: 'Would share the drafted agenda with the business assistant. Nothing is sent in this prototype.',
    status: 'pending',
  },
  {
    id: 'apr-2',
    title: 'Save proposed memory: annual billing decision',
    requestedBy: 'Memory Engine (sample)',
    risk: 'low',
    detail: 'Would confirm a proposed memory entry about note-taking app billing.',
    status: 'pending',
  },
]

export const SAMPLE_WORKFLOWS: Workflow[] = [
  {
    id: 'wf-1',
    name: 'Morning briefing (draft)',
    status: 'draft',
    nodes: [
      { id: 'n1', kind: 'trigger', label: 'Every weekday at 08:30', detail: 'Schedule: weekdays, 08:30' },
      { id: 'n2', kind: 'tool', label: 'Read today’s schedule', detail: 'Tool: calendar read (not connected)' },
      { id: 'n3', kind: 'condition', label: 'If more than three events', detail: 'Rule: event count > 3' },
      { id: 'n4', kind: 'agent', label: 'Summarise with Thalos (not connected)', detail: 'Agent: Thalos' },
      { id: 'n5', kind: 'approval', label: 'Approve before sending', detail: 'Gate: always' },
      { id: 'n6', kind: 'action', label: 'Show briefing in Command Overview', detail: 'Output: Overview panel' },
    ],
  },
  {
    id: 'wf-2',
    name: 'Weekly inbox review (paused)',
    status: 'paused',
    nodes: [
      { id: 'n7', kind: 'trigger', label: 'Friday at 15:00', detail: 'Schedule: Fridays, 15:00' },
      { id: 'n8', kind: 'tool', label: 'Collect flagged messages', detail: 'Tool: mail summary (planned)' },
      { id: 'n9', kind: 'action', label: 'Create tasks from follow-ups', detail: 'Output: Tasks' },
    ],
  },
]

export const SAMPLE_CAPABILITIES: Capability[] = [
  { id: 'cap-1', name: 'Calendar read', kind: 'tool', category: 'Productivity', description: 'Reads events from a connected calendar.', permission: 'Calendar read', approvalRequired: false, availability: 'not_connected' },
  { id: 'cap-2', name: 'Task create and update', kind: 'tool', category: 'Productivity', description: 'Creates and edits tasks in Victor.', permission: 'Task write', approvalRequired: false, availability: 'planned' },
  { id: 'cap-3', name: 'Send message', kind: 'tool', category: 'Communication', description: 'Sends a message on your behalf.', permission: 'Outbound messaging', approvalRequired: true, availability: 'not_connected' },
  { id: 'cap-4', name: 'Web research', kind: 'tool', category: 'Research', description: 'Searches and reads public web sources.', permission: 'Public web access', approvalRequired: false, availability: 'planned' },
  { id: 'cap-5', name: 'Budget summary', kind: 'skill', category: 'Personal finance', description: 'Summarises recurring costs from your budget template.', permission: 'Knowledge read', approvalRequired: false, availability: 'planned' },
  { id: 'cap-6', name: 'Weekly review', kind: 'skill', category: 'Routines', description: 'Guides a weekly review of tasks, memory and follow-ups.', permission: 'Task read, Memory read', approvalRequired: false, availability: 'planned' },
  { id: 'cap-7', name: 'Delegate to agent', kind: 'skill', category: 'Orchestration', description: 'Hands a well-scoped task to a connected agent.', permission: 'Agent delegation', approvalRequired: true, availability: 'not_connected' },
]

export const SAMPLE_INTEGRATIONS: Integration[] = [
  { id: 'int-1', name: 'Google Calendar', category: 'productivity', description: 'Read events and reminders.', state: 'not_connected' },
  { id: 'int-2', name: 'Notion', category: 'productivity', description: 'Import pages as knowledge.', state: 'not_connected' },
  { id: 'int-3', name: 'Email (read-only)', category: 'communication', description: 'Summaries of flagged mail. Email-based login is excluded.', state: 'planned' },
  { id: 'int-4', name: 'Messaging', category: 'communication', description: 'Send and receive messages through a chosen app.', state: 'planned' },
  { id: 'int-5', name: 'Cloud storage', category: 'storage', description: 'Access documents stored in a personal drive.', state: 'not_connected' },
  { id: 'int-6', name: 'Web research', category: 'research', description: 'Public web search and reading.', state: 'planned' },
  { id: 'int-7', name: 'Smart home', category: 'devices', description: 'Control registered home devices.', state: 'not_connected' },
  { id: 'int-8', name: 'Thalos', category: 'external_agents', description: 'Business operations assistant.', state: 'not_connected' },
  { id: 'int-9', name: 'YUVI', category: 'external_agents', description: 'Business assistance and growth.', state: 'not_connected' },
  { id: 'int-10', name: 'Git repositories', category: 'developer', description: 'Read repository status for development tasks.', state: 'planned' },
]

export const SAMPLE_SECURITY_EVENTS: SecurityEvent[] = [
  { id: 'sec-1', time: stamp(0, '08:01'), event: 'Prototype session started', detail: 'Setup flow completed in this browser session (sample).' },
  { id: 'sec-2', time: stamp(-1, '21:14'), event: 'Lock', detail: 'Session locked after inactivity (sample).' },
  { id: 'sec-3', time: stamp(-1, '21:12'), event: 'Failed PIN attempt', detail: 'One incorrect PIN entry (sample).' },
  { id: 'sec-4', time: stamp(-2, '07:59'), event: 'Permission changed', detail: 'Notifications enabled for Victor phone (sample).' },
]

export const SAMPLE_CONFIG_CHANGES: ConfigChange[] = [
  { id: 'cfg-1', time: stamp(0, '07:50'), summary: 'Adjusted morning briefing length to medium (sample).' },
  { id: 'cfg-2', time: stamp(-1, '16:20'), summary: 'Enabled suggest-only initiative for planning (sample).' },
  { id: 'cfg-3', time: stamp(-3, '11:05'), summary: 'Added budget template to knowledge library (sample).' },
]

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
