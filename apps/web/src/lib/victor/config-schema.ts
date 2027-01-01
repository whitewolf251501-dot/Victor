export const MAX_HISTORY_ENTRIES = 20;

export const FORBIDDEN_SECRET_KEYS = [
  'apiKey',
  'api_key',
  'secret',
  'password',
  'token',
  'GEMINI_API_KEY',
  'GROQ_API_KEY',
  'OPENAI_API_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'BRAVE_SEARCH_API_KEY',
  'RESEND_API_KEY',
] as const;

export const IMMUTABLE_SYSTEM_POLICIES = [
  'Safety & Permission Policies (VTE L0-L4) cannot be overridden by owner prompts.',
  'Never claim human consciousness or fabricate execution results without verified evidence.',
  'API secrets are never stored in versioned configuration exports.',
] as const;

export interface LayeredPromptConfig {
  coreIdentity?: string;
  personalityEngine?: string;
  communicationStyle?: string;
  relationshipModel?: string;
  intelligenceDirectives?: string;
  autonomyRules?: string;
  memoryDirectives?: string;
  behaviourAdaptation?: string;
  missionIntelligence?: string;
}

export interface VicConfigPayload {
  identity: Record<string, unknown>;
  personality: Record<string, unknown>;
  communication: Record<string, unknown>;
  humourAndSarcasm: Record<string, unknown>;
  relationship: Record<string, unknown>;
  socialIntelligence: Record<string, unknown>;
  personalIntelligence: Record<string, unknown>;
  executiveIntelligence: Record<string, unknown>;
  memory: Record<string, unknown>;
  proactiveInteraction: Record<string, unknown>;
  autonomyAndPermissions: Record<string, unknown>;
  voiceAndLanguage: Record<string, unknown>;
  customSystemInstructions: string;
  customBehaviourInstructions: string;
  missionSettings: Record<string, unknown>;
  privacyAndRetention: Record<string, unknown>;
  layeredPrompts: LayeredPromptConfig;
}

export interface ConfigSnapshot {
  version: number;
  savedAt: string;
  reason: string;
  config: VicConfigPayload;
}

export interface StoredVersionedConfig {
  version: number;
  updatedAt: string;
  roadmap2Activated: boolean;
  config: VicConfigPayload;
  history: ConfigSnapshot[];
}

export const DEFAULT_CONFIG_PAYLOAD: VicConfigPayload = {
  identity: { name: 'Victor', fullName: 'Victor Noctis', mode: 'roadmap1_engineering' },
  personality: {},
  communication: { responseLength: 'adaptive', style: 'natural' },
  humourAndSarcasm: {},
  relationship: {},
  socialIntelligence: {},
  personalIntelligence: {},
  executiveIntelligence: {},
  memory: { autoExtract: true, autoPruneEnabled: false, deletionPolicy: 'strict_l3' },
  proactiveInteraction: { quietHoursEnabled: true },
  autonomyAndPermissions: { defaultDeleteLevel: 3 },
  voiceAndLanguage: { language: 'en-IN', rate: 1.02, pitch: 0.95, provider: 'system' },
  customSystemInstructions: '',
  customBehaviourInstructions: '',
  missionSettings: { enabled: false },
  privacyAndRetention: { exportExcludesSecrets: true },
  layeredPrompts: {},
};

export function findSecretKeys(obj: unknown, prefix = ''): string[] {
  if (Array.isArray(obj)) {
    return obj.flatMap((item, idx) => findSecretKeys(item, `${prefix}[${idx}]`));
  }
  if (!obj || typeof obj !== 'object') return [];
  const found: string[] = [];
  for (const [key, val] of Object.entries(obj as Record<string, unknown>)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (FORBIDDEN_SECRET_KEYS.some((bad) => key.toLowerCase().includes(bad.toLowerCase()))) {
      found.push(path);
      continue;
    }
    found.push(...findSecretKeys(val, path));
  }
  return found;
}

export function stripSecretKeys(obj: unknown): unknown {
  if (Array.isArray(obj)) return obj.map(stripSecretKeys);
  if (!obj || typeof obj !== 'object') return obj;
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(obj as Record<string, unknown>)) {
    if (FORBIDDEN_SECRET_KEYS.some((bad) => key.toLowerCase().includes(bad.toLowerCase()))) {
      continue;
    }
    out[key] = stripSecretKeys(val);
  }
  return out;
}

export function normalizeConfigPayload(
  input: Partial<VicConfigPayload> | undefined,
  base: VicConfigPayload
): VicConfigPayload {
  const safe = (stripSecretKeys(input ?? {}) ?? {}) as Partial<VicConfigPayload>;
  return {
    identity: { ...base.identity, ...(safe.identity ?? {}) },
    personality: { ...base.personality, ...(safe.personality ?? {}) },
    communication: { ...base.communication, ...(safe.communication ?? {}) },
    humourAndSarcasm: { ...base.humourAndSarcasm, ...(safe.humourAndSarcasm ?? {}) },
    relationship: { ...base.relationship, ...(safe.relationship ?? {}) },
    socialIntelligence: { ...base.socialIntelligence, ...(safe.socialIntelligence ?? {}) },
    personalIntelligence: { ...base.personalIntelligence, ...(safe.personalIntelligence ?? {}) },
    executiveIntelligence: { ...base.executiveIntelligence, ...(safe.executiveIntelligence ?? {}) },
    memory: { ...base.memory, ...(safe.memory ?? {}) },
    proactiveInteraction: { ...base.proactiveInteraction, ...(safe.proactiveInteraction ?? {}) },
    autonomyAndPermissions: { ...base.autonomyAndPermissions, ...(safe.autonomyAndPermissions ?? {}) },
    voiceAndLanguage: { ...base.voiceAndLanguage, ...(safe.voiceAndLanguage ?? {}) },
    customSystemInstructions:
      typeof safe.customSystemInstructions === 'string'
        ? safe.customSystemInstructions.slice(0, 8000)
        : base.customSystemInstructions,
    customBehaviourInstructions:
      typeof safe.customBehaviourInstructions === 'string'
        ? safe.customBehaviourInstructions.slice(0, 8000)
        : base.customBehaviourInstructions,
    missionSettings: { ...base.missionSettings, ...(safe.missionSettings ?? {}) },
    privacyAndRetention: { ...base.privacyAndRetention, ...(safe.privacyAndRetention ?? {}) },
    layeredPrompts: { ...base.layeredPrompts, ...(safe.layeredPrompts ?? {}) },
  };
}

export function buildConfigDryRunPreview(
  current: VicConfigPayload,
  candidateInput: Partial<VicConfigPayload> | undefined
): {
  preview: true;
  persisted: false;
  roadmap2Activated: false;
  valid: true;
  changedSections: string[];
  strippedSecretKeys: string[];
  candidateConfig: VicConfigPayload;
  immutablePolicies: readonly string[];
} {
  const strippedSecretKeys = findSecretKeys(candidateInput ?? {});
  const candidateConfig = normalizeConfigPayload(candidateInput, current);
  const changedSections = (Object.keys(candidateConfig) as Array<keyof VicConfigPayload>).filter(
    (section) => JSON.stringify(current[section]) !== JSON.stringify(candidateConfig[section])
  );

  return {
    preview: true,
    persisted: false,
    roadmap2Activated: false,
    valid: true,
    changedSections,
    strippedSecretKeys,
    candidateConfig,
    immutablePolicies: IMMUTABLE_SYSTEM_POLICIES,
  };
}

export function extractStoredVersionedConfig(
  studioUiSettings: Record<string, unknown> | undefined
): StoredVersionedConfig {
  const raw = studioUiSettings?.versionedConfig as Partial<StoredVersionedConfig> | undefined;
  return {
    version: typeof raw?.version === 'number' && raw.version >= 1 ? raw.version : 1,
    updatedAt: typeof raw?.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
    roadmap2Activated: false, // Locked until Roadmap 1 passes all 5 Acceptance Gates
    config: normalizeConfigPayload(raw?.config, DEFAULT_CONFIG_PAYLOAD),
    history: Array.isArray(raw?.history) ? raw.history.slice(0, MAX_HISTORY_ENTRIES) : [],
  };
}
