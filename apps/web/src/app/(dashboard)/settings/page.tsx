'use client';

import React, { useState, useEffect } from 'react';
import { signOutAction } from '@/app/(auth)/login/actions';
import { WolfAvatar } from '@/components/victor/wolf-avatar';
import {
  DEFAULT_PROMPT_CONFIG,
  type ExperienceMode,
  type LanguageBlend,
  type PersonalityTonePreset,
} from '@victor/shared';

interface ProviderItem {
  name: string;
  provider_id: string;
  is_configured: boolean;
  is_active: boolean;
  is_verified: boolean;
  last_verified_at: string | null;
  base_url: string | null;
  model_override: string | null;
}

const PROVIDER_PRESETS: Record<string, { base_url: string | null; model: string }> = {
  gemini: { base_url: null, model: 'gemini-3.5-flash' },
  openai: { base_url: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  groq: { base_url: 'https://api.groq.com/openai/v1', model: 'openai/gpt-oss-120b' },
  together: { base_url: 'https://api.together.xyz/v1', model: 'meta-llama/Llama-3-70b-chat-hf' },
  mistral: { base_url: 'https://api.mistral.ai/v1', model: 'mistral-small-latest' },
  brave: { base_url: null, model: 'brave-search-v1' },
  custom: { base_url: '', model: '' },
};

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<'integrations' | 'profile'>('integrations');

  // Integrations state
  const [providers, setProviders] = useState<ProviderItem[]>([]);
  const [isLoadingProviders, setIsLoadingProviders] = useState(true);
  const [modalProvider, setModalProvider] = useState<ProviderItem | null>(null);
  const [modalKey, setModalKey] = useState('');
  const [modalBaseUrl, setModalBaseUrl] = useState('');
  const [modalModel, setModalModel] = useState('');
  const [isSavingKey, setIsSavingKey] = useState(false);
  const [testResult, setTestResult] = useState<{
    providerId: string;
    success?: boolean;
    latency_ms?: number;
    error?: string;
  } | null>(null);
  const [isTestingProvider, setIsTestingProvider] = useState<string | null>(null);

  // Profile & Personality Configuration state
  const [displayName, setDisplayName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [experienceMode, setExperienceMode] = useState<ExperienceMode>('simple');
  const [tonePreset, setTonePreset] = useState<PersonalityTonePreset>(DEFAULT_PROMPT_CONFIG.tonePreset);
  const [languageBlend, setLanguageBlend] = useState<LanguageBlend>(DEFAULT_PROMPT_CONFIG.activeLanguageBlend);
  const [conciseResponses, setConciseResponses] = useState<boolean>(DEFAULT_PROMPT_CONFIG.conciseResponses);
  const [customInstructions, setCustomInstructions] = useState('');
  const [isSavingPrefs, setIsSavingPrefs] = useState(false);
  const [prefsNotice, setPrefsNotice] = useState<string | null>(null);

  const fetchProviders = async () => {
    try {
      setIsLoadingProviders(true);
      const res = await fetch('/api/settings/api-keys');
      if (res.ok) {
        const data = await res.json();
        setProviders(data.providers || []);
      }
    } catch (err) {
      console.error('Failed to load API keys:', err);
    } finally {
      setIsLoadingProviders(false);
    }
  };

  useEffect(() => {
    fetchProviders();

    // Fetch profile
    fetch('/api/victor/profile')
      .then((r) => r.json())
      .then((data) => {
        if (data.profile) {
          setDisplayName(data.profile.displayName || '');
          setOwnerEmail(data.profile.email || '');
          setOwnerId(data.profile.id || '');
        }
      })
      .catch(() => {});

    // Fetch synced preferences & personality configuration
    fetch('/api/settings/preferences')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const prefs = data?.preferences;
        if (!prefs) return;
        if (prefs.experienceMode) setExperienceMode(prefs.experienceMode);
        if (prefs.personality) {
          if (prefs.personality.tonePreset) setTonePreset(prefs.personality.tonePreset);
          if (prefs.personality.activeLanguageBlend) setLanguageBlend(prefs.personality.activeLanguageBlend);
          if (typeof prefs.personality.conciseResponses === 'boolean') {
            setConciseResponses(prefs.personality.conciseResponses);
          }
          if (typeof prefs.personality.customInstructions === 'string') {
            setCustomInstructions(prefs.personality.customInstructions);
          }
        }
      })
      .catch(() => {});

    const savedTts = localStorage.getItem('vic_tts_enabled');
    if (savedTts !== null) {
      setTtsEnabled(savedTts === 'true');
    }
  }, []);

  const handleSavePersonalityConfig = async () => {
    setIsSavingPrefs(true);
    setPrefsNotice(null);
    try {
      const res = await fetch('/api/settings/preferences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          experienceMode,
          personality: {
            tonePreset,
            activeLanguageBlend: languageBlend,
            conciseResponses,
            customInstructions,
          },
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `HTTP ${res.status}`);
      }
      setPrefsNotice('Personality & experience preferences synced across all devices.');
    } catch (err: unknown) {
      setPrefsNotice(
        `Failed to save configuration: ${err instanceof Error ? err.message : 'Unknown error'}`
      );
    } finally {
      setIsSavingPrefs(false);
    }
  };

  const openConfigModal = (p: ProviderItem) => {
    setModalProvider(p);
    setModalKey('');
    setModalBaseUrl(p.base_url || PROVIDER_PRESETS[p.provider_id]?.base_url || '');
    setModalModel(p.model_override || PROVIDER_PRESETS[p.provider_id]?.model || '');
    setTestResult(null);
  };

  const handleSaveModal = async () => {
    if (!modalProvider) return;
    setIsSavingKey(true);
    try {
      const res = await fetch('/api/settings/api-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: modalProvider.provider_id,
          api_key: modalKey,
          base_url: modalBaseUrl || null,
          model_override: modalModel || null,
        }),
      });
      if (res.ok) {
        setModalProvider(null);
        await fetchProviders();
      }
    } catch (err) {
      console.error('Failed to save key:', err);
    } finally {
      setIsSavingKey(false);
    }
  };

  const handleSetActive = async (providerId: string) => {
    try {
      const res = await fetch('/api/settings/api-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: providerId,
          is_active: true,
        }),
      });
      if (res.ok) {
        await fetchProviders();
      }
    } catch (err) {
      console.error('Failed to set active:', err);
    }
  };

  const handleRemoveKey = async (providerId: string) => {
    if (!confirm(`Remove API key for ${providerId}?`)) return;
    try {
      const res = await fetch('/api/settings/api-keys', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: providerId }),
      });
      if (res.ok) {
        await fetchProviders();
      }
    } catch (err) {
      console.error('Failed to delete key:', err);
    }
  };

  const handleTestProvider = async (providerId: string) => {
    setIsTestingProvider(providerId);
    setTestResult(null);
    try {
      const res = await fetch('/api/settings/api-keys/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: providerId }),
      });
      const data = await res.json();
      setTestResult({
        providerId,
        success: data.success,
        latency_ms: data.latency_ms,
        error: data.error,
      });
      if (data.success) {
        await fetchProviders();
      }
    } catch (err: any) {
      setTestResult({
        providerId,
        success: false,
        error: err.message || 'Connection test failed',
      });
    } finally {
      setIsTestingProvider(null);
    }
  };

  const handleTestModalInPlace = async () => {
    if (!modalProvider || !modalKey.trim()) return;
    setIsTestingProvider(modalProvider.provider_id);
    setTestResult(null);
    try {
      const res = await fetch('/api/settings/api-keys/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: modalProvider.provider_id,
          api_key: modalKey.trim(),
          base_url: modalBaseUrl || null,
          model_override: modalModel || null,
        }),
      });
      const data = await res.json();
      setTestResult({
        providerId: modalProvider.provider_id,
        success: data.success,
        latency_ms: data.latency_ms,
        error: data.error,
      });
    } catch (err: any) {
      setTestResult({
        providerId: modalProvider.provider_id,
        success: false,
        error: err.message || 'Connection test failed',
      });
    } finally {
      setIsTestingProvider(null);
    }
  };

  return (
    <div className="flex-1 flex flex-col p-4 sm:p-6 max-w-5xl mx-auto w-full">
      {/* Top Header */}
      <div className="flex items-center justify-between border-b border-[#2a2a3a] pb-4 mb-6">
        <div>
          <h1 className="text-xl font-bold font-mono tracking-wider text-white">
            SETTINGS & INTEGRATIONS
          </h1>
          <p className="text-xs text-slate-400 font-mono">
            Configure Victor&apos;s AI intelligence models, search providers, and preferences
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('integrations')}
            className={`px-3 py-1.5 text-xs font-mono rounded-lg border transition-colors ${
              activeTab === 'integrations'
                ? 'bg-sky-500/10 border-sky-500/40 text-sky-400'
                : 'border-[#2a2a3a] text-slate-400 hover:text-white'
            }`}
          >
            AI Providers
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`px-3 py-1.5 text-xs font-mono rounded-lg border transition-colors ${
              activeTab === 'profile'
                ? 'bg-sky-500/10 border-sky-500/40 text-sky-400'
                : 'border-[#2a2a3a] text-slate-400 hover:text-white'
            }`}
          >
            Profile & Voice
          </button>
        </div>
      </div>

      {activeTab === 'integrations' && (
        <div className="space-y-4">
          <div className="bg-[#111118] border border-[#2a2a3a] rounded-xl p-4">
            <h2 className="text-sm font-bold font-mono text-white mb-1">
              Active Intelligence Providers
            </h2>
            <p className="text-xs text-slate-400 mb-4">
              All credentials are stored securely in database table{' '}
              <code className="text-sky-400">user_api_settings</code> and never exposed to the
              client.
            </p>

            {isLoadingProviders ? (
              <div className="text-xs font-mono text-slate-500 py-6 text-center">
                Loading intelligence providers...
              </div>
            ) : (
              <div className="space-y-3">
                {providers.map((p) => {
                  const isCurrentTesting = isTestingProvider === p.provider_id;
                  const currentTest =
                    testResult && testResult.providerId === p.provider_id ? testResult : null;

                  return (
                    <div
                      key={p.provider_id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 rounded-lg border border-[#2a2a3a] bg-[#1a1a24]/50 hover:border-[#38bdf8]/40 transition-colors gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-[#252533] border border-[#2a2a3a] flex items-center justify-center font-mono font-bold text-xs text-sky-400">
                          {p.provider_id.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-white">{p.name}</span>
                            {p.is_active && (
                              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-bold">
                                ACTIVE
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-mono text-slate-500">
                            {p.is_configured
                              ? p.is_verified
                                ? `Connected ✓ (${p.model_override || 'default model'})`
                                : 'Configured (Unverified)'
                              : 'Not configured'}
                          </span>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-2 self-end sm:self-auto flex-wrap">
                        {currentTest && (
                          <span
                            className={`text-[11px] font-mono ${
                              currentTest.success ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            {currentTest.success
                              ? `✓ ${currentTest.latency_ms}ms`
                              : `✗ Failed`}
                          </span>
                        )}

                        {p.is_configured ? (
                          <>
                            {!p.is_active && p.provider_id !== 'brave' && (
                              <button
                                type="button"
                                onClick={() => handleSetActive(p.provider_id)}
                                className="px-2.5 py-1 text-xs font-mono rounded bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 border border-sky-500/30"
                              >
                                Set Active
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleTestProvider(p.provider_id)}
                              disabled={isCurrentTesting}
                              className="px-2.5 py-1 text-xs font-mono rounded bg-[#252533] hover:bg-[#2f2f42] text-slate-300 border border-[#2a2a3a]"
                            >
                              {isCurrentTesting ? 'Testing...' : 'Test'}
                            </button>
                            <button
                              type="button"
                              onClick={() => openConfigModal(p)}
                              className="px-2.5 py-1 text-xs font-mono rounded bg-[#252533] hover:bg-[#2f2f42] text-slate-300 border border-[#2a2a3a]"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveKey(p.provider_id)}
                              className="px-2.5 py-1 text-xs font-mono rounded bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20"
                            >
                              Remove
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openConfigModal(p)}
                            className="px-3 py-1 text-xs font-mono rounded bg-sky-500 hover:bg-sky-400 text-black font-semibold"
                          >
                            Configure
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'profile' && (
        <div className="bg-[#111118] border border-[#2a2a3a] rounded-xl p-6 space-y-6">
          <div>
            <h2 className="text-sm font-bold font-mono text-white mb-1">Owner Identity</h2>
            <p className="text-xs text-slate-400">Authenticated commander session details</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 font-mono text-xs">
            <div>
              <span className="text-slate-500 block">CALLSIGN / NAME</span>
              <span className="text-white font-semibold">{displayName || 'Commander'}</span>
            </div>
            <div>
              <span className="text-slate-500 block">EMAIL</span>
              <span className="text-white">{ownerEmail || '—'}</span>
            </div>
            <div>
              <span className="text-slate-500 block">OWNER UUID</span>
              <span className="text-slate-400 truncate block">{ownerId || '—'}</span>
            </div>
            <div>
              <span className="text-slate-500 block">VOICE SYNTHESIS</span>
              <button
                type="button"
                onClick={() => {
                  const next = !ttsEnabled;
                  setTtsEnabled(next);
                  localStorage.setItem('vic_tts_enabled', String(next));
                }}
                className={`mt-1 px-2.5 py-1 rounded text-xs border ${
                  ttsEnabled
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                    : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}
              >
                TTS Output: {ttsEnabled ? 'ENABLED' : 'MUTED'}
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-[#2a2a3a] space-y-4">
            <div>
              <h3 className="text-xs font-bold font-mono text-sky-400 uppercase tracking-wider">
                Victor Personality &amp; Control Studio Mode
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Syncs system prompt style and interface complexity via shared owner preferences.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono text-xs">
              <div>
                <label className="block text-slate-500 mb-1">EXPERIENCE MODE</label>
                <select
                  value={experienceMode}
                  onChange={(e) => setExperienceMode(e.target.value as ExperienceMode)}
                  className="w-full bg-[#1a1a24] border border-[#2a2a3a] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-sky-500"
                >
                  <option value="simple">Simple Mode</option>
                  <option value="advanced">Advanced Mode</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">TONE PRESET</label>
                <select
                  value={tonePreset}
                  onChange={(e) => setTonePreset(e.target.value as PersonalityTonePreset)}
                  className="w-full bg-[#1a1a24] border border-[#2a2a3a] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-sky-500"
                >
                  <option value="tactical">Tactical Companion</option>
                  <option value="warm">Warm &amp; Loyal</option>
                  <option value="razor_sharp">Razor-Sharp</option>
                  <option value="minimal">Minimal HUD</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">LANGUAGE BLEND</label>
                <select
                  value={languageBlend}
                  onChange={(e) => setLanguageBlend(e.target.value as LanguageBlend)}
                  className="w-full bg-[#1a1a24] border border-[#2a2a3a] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-sky-500"
                >
                  <option value="english">English Only</option>
                  <option value="hinglish">English + Hinglish</option>
                  <option value="gujarati_blend">English + Hinglish + Gujarati</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between bg-[#161622] border border-[#2a2a3a] rounded-lg px-3 py-2">
              <span className="text-xs font-mono text-slate-300">Concise Tactical Responses</span>
              <input
                type="checkbox"
                checked={conciseResponses}
                onChange={(e) => setConciseResponses(e.target.checked)}
                className="accent-sky-500 w-4 h-4"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-slate-500 mb-1">
                CUSTOM BEHAVIORAL INSTRUCTIONS (SUBORDINATE TO VTE L0–L4 INVARIANTS)
              </label>
              <textarea
                rows={3}
                maxLength={1500}
                value={customInstructions}
                onChange={(e) => setCustomInstructions(e.target.value)}
                placeholder="e.g., Address me as Boss. Keep code reviews blunt and highlight edge-case risks first."
                className="w-full bg-[#1a1a24] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-mono text-sky-300">{prefsNotice ?? ''}</span>
              <button
                type="button"
                disabled={isSavingPrefs}
                onClick={handleSavePersonalityConfig}
                className="px-4 py-2 bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-black text-xs font-mono font-bold rounded-lg transition-colors"
              >
                {isSavingPrefs ? 'Saving...' : 'Save Personality Config'}
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-[#2a2a3a] flex justify-end">
            <button
              type="button"
              onClick={async () => {
                await signOutAction();
              }}
              className="px-4 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 text-xs font-mono rounded-lg transition-colors"
            >
              Sign Out
            </button>
          </div>
        </div>
      )}

      {/* Configuration Modal */}
      {modalProvider && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#111118] border border-[#2a2a3a] rounded-xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#2a2a3a] mb-4">
              <h3 className="text-sm font-bold font-mono text-white">
                Configure {modalProvider.name}
              </h3>
              <button
                type="button"
                onClick={() => setModalProvider(null)}
                className="text-slate-400 hover:text-white text-xs font-mono"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-mono text-slate-400 mb-1">API KEY</label>
                <input
                  type="password"
                  placeholder="Paste API Key..."
                  value={modalKey}
                  onChange={(e) => setModalKey(e.target.value)}
                  className="w-full bg-[#1a1a24] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-sky-500"
                />
              </div>

              {modalProvider.provider_id !== 'gemini' && modalProvider.provider_id !== 'brave' && (
                <div>
                  <label className="block text-xs font-mono text-slate-400 mb-1">BASE URL</label>
                  <input
                    type="text"
                    placeholder="https://api.openai.com/v1"
                    value={modalBaseUrl}
                    onChange={(e) => setModalBaseUrl(e.target.value)}
                    className="w-full bg-[#1a1a24] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-mono text-slate-400 mb-1">
                  MODEL OVERRIDE (OPTIONAL)
                </label>
                <input
                  type="text"
                  placeholder={PROVIDER_PRESETS[modalProvider.provider_id]?.model || 'default'}
                  value={modalModel}
                  onChange={(e) => setModalModel(e.target.value)}
                  className="w-full bg-[#1a1a24] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-sky-500"
                />
              </div>

              {testResult && testResult.providerId === modalProvider.provider_id && (
                <div
                  className={`p-2.5 rounded text-xs font-mono border ${
                    testResult.success
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                      : 'bg-red-500/10 border-red-500/30 text-red-400'
                  }`}
                >
                  {testResult.success
                    ? `✓ Connection successful (${testResult.latency_ms}ms)`
                    : `✗ ${testResult.error || 'Connection failed'}`}
                </div>
              )}

              <div className="flex items-center justify-between pt-3 border-t border-[#2a2a3a]">
                <button
                  type="button"
                  onClick={handleTestModalInPlace}
                  disabled={isTestingProvider !== null || !modalKey.trim()}
                  className="px-3 py-1.5 bg-[#252533] hover:bg-[#2f2f42] text-xs font-mono rounded text-slate-300 disabled:opacity-50"
                >
                  {isTestingProvider ? 'Testing...' : 'Test Connection'}
                </button>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setModalProvider(null)}
                    className="px-3 py-1.5 bg-[#1a1a24] text-xs font-mono rounded text-slate-400"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveModal}
                    disabled={isSavingKey}
                    className="px-4 py-1.5 bg-sky-500 hover:bg-sky-400 text-black font-semibold text-xs rounded transition-colors"
                  >
                    {isSavingKey ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
