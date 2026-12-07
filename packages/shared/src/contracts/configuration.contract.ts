/**
 * CS.01 / CS.02 / CS.03 — Victor Control Studio & Shared Settings Contracts
 */

export type ExperienceMode = 'simple' | 'advanced';

export type PersonalityTonePreset = 'tactical' | 'warm' | 'razor_sharp' | 'minimal';

export type LanguageBlend = 'english' | 'hinglish' | 'gujarati_blend';

export interface PromptConfiguration {
  version: string;
  tonePreset: PersonalityTonePreset;
  activeLanguageBlend: LanguageBlend;
  conciseResponses: boolean;
  customInstructions: string;
  updatedAt: string;
}

export interface VictorPreferencesContract {
  voiceRate: number;
  voicePitch: number;
  voiceLanguage: string;
  wakeWordEnabled: boolean;
  companionScale: number;
  experienceMode: ExperienceMode;
  personality: PromptConfiguration;
}

export interface ControlStudioConfigSnapshot {
  schemaVersion: '2026.12.1';
  experienceMode: ExperienceMode;
  preferences: VictorPreferencesContract;
  capabilities: {
    activeProvider?: string | null;
    autoExtractMemories: boolean;
    streamingEnabled: boolean;
  };
  updatedAt: string;
}

export const CONFIG_SCHEMA_VERSION = '2026.12.1' as const;

export const DEFAULT_PROMPT_CONFIG: PromptConfiguration = {
  version: '2026.11.1',
  tonePreset: 'tactical',
  activeLanguageBlend: 'hinglish',
  conciseResponses: true,
  customInstructions: '',
  updatedAt: '2026-12-07T00:00:00.000Z',
};

export const DEFAULT_VICTOR_PREFERENCES: VictorPreferencesContract = {
  voiceRate: 0.9,
  voicePitch: 0.85,
  voiceLanguage: 'en-IN',
  wakeWordEnabled: false,
  companionScale: 1.0,
  experienceMode: 'simple',
  personality: DEFAULT_PROMPT_CONFIG,
};

const VALID_TONES = new Set<PersonalityTonePreset>(['tactical', 'warm', 'razor_sharp', 'minimal']);
const VALID_LANGS = new Set<LanguageBlend>(['english', 'hinglish', 'gujarati_blend']);
const VALID_MODES = new Set<ExperienceMode>(['simple', 'advanced']);

export function normalizePromptConfiguration(
  incoming?: Partial<PromptConfiguration> | null,
  existing?: Partial<PromptConfiguration> | null
): PromptConfiguration {
  const base: PromptConfiguration = {
    ...DEFAULT_PROMPT_CONFIG,
    ...(existing ?? {}),
  };

  const toneCandidate = incoming?.tonePreset ?? base.tonePreset;
  const langCandidate = incoming?.activeLanguageBlend ?? base.activeLanguageBlend;
  const rawInstructions =
    typeof incoming?.customInstructions === 'string'
      ? incoming.customInstructions
      : base.customInstructions;

  return {
    version:
      typeof incoming?.version === 'string' && incoming.version.trim()
        ? incoming.version.trim()
        : base.version,
    tonePreset: VALID_TONES.has(toneCandidate) ? toneCandidate : DEFAULT_PROMPT_CONFIG.tonePreset,
    activeLanguageBlend: VALID_LANGS.has(langCandidate)
      ? langCandidate
      : DEFAULT_PROMPT_CONFIG.activeLanguageBlend,
    conciseResponses:
      typeof incoming?.conciseResponses === 'boolean'
        ? incoming.conciseResponses
        : base.conciseResponses,
    customInstructions: rawInstructions.trim().slice(0, 1500),
    updatedAt: new Date().toISOString(),
  };
}

export function normalizePreferencesContract(
  incoming?: Partial<VictorPreferencesContract> | null,
  existing?: Partial<VictorPreferencesContract> | null
): VictorPreferencesContract {
  const mergedExisting = existing ?? {};
  const modeCandidate = incoming?.experienceMode ?? mergedExisting.experienceMode ?? DEFAULT_VICTOR_PREFERENCES.experienceMode;

  return {
    voiceRate:
      typeof incoming?.voiceRate === 'number' && Number.isFinite(incoming.voiceRate)
        ? Math.min(2.0, Math.max(0.5, incoming.voiceRate))
        : mergedExisting.voiceRate ?? DEFAULT_VICTOR_PREFERENCES.voiceRate,
    voicePitch:
      typeof incoming?.voicePitch === 'number' && Number.isFinite(incoming.voicePitch)
        ? Math.min(2.0, Math.max(0.5, incoming.voicePitch))
        : mergedExisting.voicePitch ?? DEFAULT_VICTOR_PREFERENCES.voicePitch,
    voiceLanguage:
      typeof incoming?.voiceLanguage === 'string' && incoming.voiceLanguage.trim()
        ? incoming.voiceLanguage.trim().slice(0, 24)
        : mergedExisting.voiceLanguage ?? DEFAULT_VICTOR_PREFERENCES.voiceLanguage,
    wakeWordEnabled:
      typeof incoming?.wakeWordEnabled === 'boolean'
        ? incoming.wakeWordEnabled
        : mergedExisting.wakeWordEnabled ?? DEFAULT_VICTOR_PREFERENCES.wakeWordEnabled,
    companionScale:
      typeof incoming?.companionScale === 'number' && Number.isFinite(incoming.companionScale)
        ? Math.min(1.8, Math.max(0.6, incoming.companionScale))
        : mergedExisting.companionScale ?? DEFAULT_VICTOR_PREFERENCES.companionScale,
    experienceMode: VALID_MODES.has(modeCandidate)
      ? modeCandidate
      : DEFAULT_VICTOR_PREFERENCES.experienceMode,
    personality: normalizePromptConfiguration(incoming?.personality, mergedExisting.personality),
  };
}
