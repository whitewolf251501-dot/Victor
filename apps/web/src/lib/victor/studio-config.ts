import type {
  AgentProfileSchema,
  SkillDefinitionSchema,
  WorkflowTemplateSchema,
} from '@victor/shared';

export interface StudioVisualTheme {
  accentColor: '#20caff' | '#a855f7' | '#10b981' | '#f59e0b';
  hudDensity: 'compact' | 'comfortable';
  showTelemetryStrip: boolean;
}

export interface VictorStudioState {
  skills: SkillDefinitionSchema[];
  agents: AgentProfileSchema[];
  workflows: WorkflowTemplateSchema[];
  visualTheme: StudioVisualTheme;
  uiSettings?: Record<string, unknown>;
  updatedAt: string;
}

export const DEFAULT_STUDIO_STATE: VictorStudioState = {
  skills: [
    {
      id: 'skill-research',
      name: 'Web & RAG Research',
      description: 'Search public web sources and fetch readable summaries into knowledge context.',
      capabilityIds: ['vic.web.search', 'vic.web.fetch'],
      defaultAuthorityLevel: 2,
      enabled: true,
      version: '1.0.0',
    },
    {
      id: 'skill-memory',
      name: 'Memory Vault',
      description: 'Read, persist, and consolidate long-term owner facts and decisions.',
      capabilityIds: ['vic.memory.read', 'vic.memory.write'],
      defaultAuthorityLevel: 2,
      enabled: true,
      version: '1.0.0',
    },
  ],
  agents: [
    {
      id: 'agent-victor-core',
      name: 'Victor Noctis Commander',
      role: 'Primary Reasoning & VTE Orchestrator',
      systemInstructions: 'Enforce L0-L4 VTE gates strictly and cite retrieved knowledge.',
      modelPreference: 'auto',
      allowedCapabilities: ['vic.web.search', 'vic.web.fetch', 'vic.memory.read', 'vic.memory.write'],
      enabled: true,
    },
    {
      id: 'agent-research-scout',
      name: 'Research Scout',
      role: 'Read-Only Web & Document Analyst',
      systemInstructions: 'Gather verified facts from public sources and summarize concisely.',
      modelPreference: 'gemini',
      allowedCapabilities: ['vic.web.search', 'vic.web.fetch', 'vic.memory.read'],
      enabled: true,
    },
  ],
  workflows: [
    {
      id: 'wf-memory-check',
      name: 'Memory & Capability Audit',
      description: 'Reads owner memories and lists active VTE capabilities in sequence.',
      triggerType: 'manual',
      steps: [
        {
          id: 'step-1',
          name: 'List Active Capabilities',
          capabilityId: 'vic.capability.list',
          requiresApproval: false,
        },
        {
          id: 'step-2',
          name: 'Read Recent Memories',
          capabilityId: 'vic.memory.read',
          requiresApproval: false,
        },
      ],
      enabled: true,
    },
  ],
  visualTheme: {
    accentColor: '#20caff',
    hudDensity: 'comfortable',
    showTelemetryStrip: true,
  },
  updatedAt: '2026-12-08T00:00:00.000Z',
};

export function normalizeStudioState(
  incoming?: Partial<VictorStudioState> | null,
  existing?: Partial<VictorStudioState> | null
): VictorStudioState {
  const base = existing ?? DEFAULT_STUDIO_STATE;
  const validAccents = new Set(['#20caff', '#a855f7', '#10b981', '#f59e0b']);
  const rawAccent = incoming?.visualTheme?.accentColor ?? base.visualTheme?.accentColor ?? '#20caff';
  const rawDensity = incoming?.visualTheme?.hudDensity ?? base.visualTheme?.hudDensity ?? 'comfortable';

  return {
    skills: Array.isArray(incoming?.skills)
      ? incoming!.skills
      : Array.isArray(base.skills)
      ? base.skills
      : DEFAULT_STUDIO_STATE.skills,
    agents: Array.isArray(incoming?.agents)
      ? incoming!.agents
      : Array.isArray(base.agents)
      ? base.agents
      : DEFAULT_STUDIO_STATE.agents,
    workflows: Array.isArray(incoming?.workflows)
      ? incoming!.workflows
      : Array.isArray(base.workflows)
      ? base.workflows
      : DEFAULT_STUDIO_STATE.workflows,
    visualTheme: {
      accentColor: validAccents.has(rawAccent) ? rawAccent : '#20caff',
      hudDensity: rawDensity === 'compact' ? 'compact' : 'comfortable',
      showTelemetryStrip:
        typeof incoming?.visualTheme?.showTelemetryStrip === 'boolean'
          ? incoming.visualTheme.showTelemetryStrip
          : base.visualTheme?.showTelemetryStrip ?? true,
    },
    uiSettings:
      incoming?.uiSettings && typeof incoming.uiSettings === 'object'
        ? { ...(base.uiSettings ?? {}), ...incoming.uiSettings }
        : base.uiSettings,
    updatedAt: new Date().toISOString(),
  };
}
