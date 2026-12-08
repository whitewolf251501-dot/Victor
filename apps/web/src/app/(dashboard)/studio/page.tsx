'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { StudioShell, HudCard, HudMetricTile } from '@/components/control-studio/StudioShell';
import type {
  AgentProfileSchema,
  ExperienceMode,
  LanguageBlend,
  PersonalityTonePreset,
  SkillDefinitionSchema,
  WorkflowTemplateSchema,
} from '@victor/shared';

type StudioTab = 'prompt' | 'memory' | 'skills' | 'workflows' | 'permissions' | 'visual';

interface StudioPayload {
  skills: SkillDefinitionSchema[];
  agents: AgentProfileSchema[];
  workflows: WorkflowTemplateSchema[];
  visualTheme: {
    accentColor: '#20caff' | '#a855f7' | '#10b981' | '#f59e0b';
    hudDensity: 'compact' | 'comfortable';
    showTelemetryStrip: boolean;
  };
}

export default function ControlStudioPage() {
  const [activeTab, setActiveTab] = useState<StudioTab>('prompt');
  const [experienceMode, setExperienceMode] = useState<ExperienceMode>('simple');
  const [tonePreset, setTonePreset] = useState<PersonalityTonePreset>('tactical');
  const [languageBlend, setLanguageBlend] = useState<LanguageBlend>('hinglish');
  const [conciseResponses, setConciseResponses] = useState(true);
  const [customInstructions, setCustomInstructions] = useState('');
  const [companionScale, setCompanionScale] = useState(1.0);

  const [studio, setStudio] = useState<StudioPayload | null>(null);
  const [capabilities, setCapabilities] = useState<any[]>([]);
  const [providers, setProviders] = useState<any[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<any[]>([]);
  const [registryHealth, setRegistryHealth] = useState<Record<string, { status: string }>>({});
  const [memoriesCount, setMemoriesCount] = useState(0);
  const [docsCount, setDocsCount] = useState(0);

  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillDesc, setNewSkillDesc] = useState('');
  const [newAgentName, setNewAgentName] = useState('');
  const [newAgentRole, setNewAgentRole] = useState('');
  const [newWfName, setNewWfName] = useState('');
  const [newWfCapability, setNewWfCapability] = useState('vic.capability.list');

  const [workflowRunResult, setWorkflowRunResult] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const loadStudioData = useCallback(async () => {
    try {
      const [prefsRes, studioRes, toolsRes, memRes, knowRes, keysRes] = await Promise.all([
        fetch('/api/settings/preferences'),
        fetch('/api/victor/studio'),
        fetch('/api/victor/tools'),
        fetch('/api/victor/memories?limit=100'),
        fetch('/api/victor/knowledge'),
        fetch('/api/settings/api-keys'),
      ]);

      if (prefsRes.ok) {
        const p = (await prefsRes.json()).preferences;
        if (p) {
          setExperienceMode(p.experienceMode || 'simple');
          setCompanionScale(p.companionScale ?? 1.0);
          if (p.personality) {
            setTonePreset(p.personality.tonePreset || 'tactical');
            setLanguageBlend(p.personality.activeLanguageBlend || 'hinglish');
            setConciseResponses(p.personality.conciseResponses ?? true);
            setCustomInstructions(p.personality.customInstructions || '');
          }
        }
      }
      if (studioRes.ok) {
        const s = await studioRes.json();
        setStudio(s.studio);
      }
      if (toolsRes.ok) {
        const t = await toolsRes.json();
        setCapabilities(t.capabilities ?? []);
        setPendingApprovals(t.pendingApprovals ?? []);
        setRegistryHealth(t.registryHealth ?? {});
      }
      if (memRes.ok) {
        const m = await memRes.json();
        setMemoriesCount((m.memories ?? []).length);
      }
      if (knowRes.ok) {
        const k = await knowRes.json();
        setDocsCount(k.count ?? (k.documents ?? []).length);
      }
      if (keysRes.ok) {
        const kr = await keysRes.json();
        setProviders(kr.providers ?? []);
      }
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to load Control Studio');
    }
  }, []);

  useEffect(() => {
    loadStudioData();
  }, [loadStudioData]);

  const savePreferences = async (nextMode?: ExperienceMode) => {
    setIsBusy(true);
    setNotice(null);
    try {
      const targetMode = nextMode ?? experienceMode;
      const res = await fetch('/api/settings/preferences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          experienceMode: targetMode,
          companionScale,
          personality: {
            tonePreset,
            activeLanguageBlend: languageBlend,
            conciseResponses,
            customInstructions,
          },
        }),
      });
      if (!res.ok) throw new Error('Failed to save preferences');
      if (nextMode) setExperienceMode(nextMode);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('victor:theme-updated', { detail: { companionScale } }));
      }
      setNotice(`Saved Control Studio preferences (${targetMode.toUpperCase()} mode).`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setIsBusy(false);
    }
  };

  const persistStudio = async (next: StudioPayload, statusLabel: string) => {
    setIsBusy(true);
    setNotice(null);
    try {
      const res = await fetch('/api/victor/studio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save studio state');
      setStudio(data.studio);
      if (typeof window !== 'undefined' && data.studio?.visualTheme) {
        window.dispatchEvent(
          new CustomEvent('victor:theme-updated', {
            detail: {
              accentColor: data.studio.visualTheme.accentColor,
              hudDensity: data.studio.visualTheme.hudDensity,
            },
          })
        );
      }
      setNotice(statusLabel);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Studio save failed');
    } finally {
      setIsBusy(false);
    }
  };

  const handleRunWorkflow = async (wf: WorkflowTemplateSchema) => {
    setIsBusy(true);
    setWorkflowRunResult(null);
    try {
      const res = await fetch('/api/victor/workflows/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goal: wf.name,
          steps: wf.steps.map((s) => ({
            id: s.id,
            name: s.name,
            capabilityId: s.capabilityId,
            params: {},
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Workflow execution failed');
      setWorkflowRunResult(
        `Workflow "${wf.name}" finished with state: ${data.plan?.state} (${(data.events ?? []).length} events).`
      );
    } catch (err) {
      setWorkflowRunResult(err instanceof Error ? err.message : 'Workflow failed');
    } finally {
      setIsBusy(false);
    }
  };

  const handleApprovalDecision = async (token: string, decision: 'approve' | 'deny') => {
    setIsBusy(true);
    try {
      const res = await fetch('/api/victor/tools', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, decision }),
      });
      const data = await res.json();
      setNotice(data.message || `Approval ${decision}ed.`);
      await loadStudioData();
    } finally {
      setIsBusy(false);
    }
  };

  const visibleTabs: Array<[StudioTab, string]> =
    experienceMode === 'simple'
      ? [
          ['prompt', 'Prompt & Tone'],
          ['memory', 'Memory & RAG'],
          ['permissions', 'Permissions'],
          ['visual', 'Visual Theme'],
        ]
      : [
          ['prompt', 'Prompt & Tone'],
          ['memory', 'Memory & RAG'],
          ['skills', 'Skills & Agents'],
          ['workflows', 'Workflows'],
          ['permissions', 'Permissions'],
          ['visual', 'Visual Theme'],
        ];

  return (
    <StudioShell
      title="VICTOR CONTROL STUDIO"
      subtitle="Prompt Engineering, Memory/RAG, Skills, Agents, Workflows, Permissions & Visual Customization"
      badge="SYSTEM STUDIO"
      mode={experienceMode}
      actions={
        <div className="flex items-center gap-2 font-mono text-xs">
          <button
            type="button"
            onClick={() => savePreferences('simple')}
            className={`px-2.5 py-1.5 rounded-lg border ${
              experienceMode === 'simple'
                ? 'bg-[#20caff] text-black border-[#20caff] font-bold'
                : 'bg-[#0a121e] text-slate-300 border-[#1b2a40]'
            }`}
          >
            Simple Mode
          </button>
          <button
            type="button"
            onClick={() => savePreferences('advanced')}
            className={`px-2.5 py-1.5 rounded-lg border ${
              experienceMode === 'advanced'
                ? 'bg-purple-500 text-white border-purple-400 font-bold'
                : 'bg-[#0a121e] text-slate-300 border-[#1b2a40]'
            }`}
          >
            Advanced Mode
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <HudMetricTile label="Indexed Memories" value={memoriesCount} accent="cyan" />
        <HudMetricTile label="Knowledge Docs" value={docsCount} accent="purple" />
        <HudMetricTile label="VTE Capabilities" value={capabilities.length} accent="emerald" />
        <HudMetricTile label="Pending L3 Gates" value={pendingApprovals.length} accent="amber" />
      </div>

      {notice && (
        <div className="px-3.5 py-2 rounded-lg bg-sky-500/10 border border-sky-500/30 text-sky-200 text-xs font-mono flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-slate-400 hover:text-white">
            ✕
          </button>
        </div>
      )}

      <div className="flex flex-wrap gap-1.5 font-mono text-xs">
        {visibleTabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`px-3 py-1.5 rounded-lg border ${
              activeTab === id
                ? 'bg-[#20caff]/15 border-[#20caff] text-[#20caff] font-bold'
                : 'bg-[#0a121e] border-[#1b2a40] text-slate-400 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab === 'prompt' && (
        <HudCard title="Prompt & Personality Editor (M5.13)" subtitle="Synced to shared VictorPreferencesContract">
          <div className="space-y-4 text-xs font-mono">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-slate-400 mb-1">TONE PRESET</label>
                <select
                  value={tonePreset}
                  onChange={(e) => setTonePreset(e.target.value as PersonalityTonePreset)}
                  className="w-full bg-[#070b12] border border-[#1b2a40] rounded-lg px-3 py-2 text-white"
                >
                  <option value="tactical">Tactical Companion</option>
                  <option value="warm">Warm &amp; Loyal</option>
                  <option value="razor_sharp">Razor-Sharp</option>
                  <option value="minimal">Minimal HUD</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">LANGUAGE BLEND</label>
                <select
                  value={languageBlend}
                  onChange={(e) => setLanguageBlend(e.target.value as LanguageBlend)}
                  className="w-full bg-[#070b12] border border-[#1b2a40] rounded-lg px-3 py-2 text-white"
                >
                  <option value="english">English Only</option>
                  <option value="hinglish">English + Hinglish</option>
                  <option value="gujarati_blend">English + Hinglish + Gujarati</option>
                </select>
              </div>
              <div className="flex items-end">
                <label className="w-full flex items-center justify-between bg-[#070b12] border border-[#1b2a40] rounded-lg px-3 py-2">
                  <span>Concise Mode</span>
                  <input
                    type="checkbox"
                    checked={conciseResponses}
                    onChange={(e) => setConciseResponses(e.target.checked)}
                    className="accent-[#20caff]"
                  />
                </label>
              </div>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">OWNER BEHAVIORAL DIRECTIVES</label>
              <textarea
                rows={4}
                maxLength={1500}
                value={customInstructions}
                onChange={(e) => setCustomInstructions(e.target.value)}
                className="w-full bg-[#070b12] border border-[#1b2a40] rounded-lg px-3 py-2 text-white"
                placeholder="Custom behavioral guidance (always subordinate to VTE L0-L4 invariants)..."
              />
            </div>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => savePreferences()}
              className="px-4 py-2 rounded-lg bg-[#20caff] text-black font-bold hover:bg-[#38d4ff]"
            >
              {isBusy ? 'Syncing...' : 'Save Prompt Configuration'}
            </button>
          </div>
        </HudCard>
      )}

      {activeTab === 'memory' && (
        <HudCard title="Memory & RAG Control (M5.14)" subtitle="Vault inspection, duplicate consolidation & export">
          <div className="flex flex-wrap gap-2.5 text-xs font-mono">
            <Link
              href="/memories"
              className="px-3.5 py-2 rounded-lg bg-[#20caff]/15 border border-[#20caff]/40 text-[#20caff]"
            >
              Open Memory Matrix →
            </Link>
            <Link
              href="/dashboard#knowledge"
              className="px-3.5 py-2 rounded-lg bg-purple-500/15 border border-purple-500/40 text-purple-300"
            >
              Open Knowledge / RAG Upload →
            </Link>
            <button
              type="button"
              onClick={async () => {
                const res = await fetch('/api/victor/memories/consolidate', { method: 'POST' });
                const data = await res.json();
                setNotice(
                  `Consolidated ${data.report?.mergedCount ?? 0} duplicates across ${data.report?.scanned ?? 0} memories.`
                );
              }}
              className="px-3.5 py-2 rounded-lg bg-[#070b12] border border-[#1b2a40] text-slate-200 hover:border-[#20caff]"
            >
              Run Duplicate Consolidation
            </button>
          </div>
        </HudCard>
      )}

      {activeTab === 'skills' && studio && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <HudCard title="Skills Registry (M5.15)" subtitle="Modular skill bundles">
            <div className="space-y-2 text-xs font-mono mb-3">
              {studio.skills.map((sk) => (
                <div key={sk.id} className="p-2.5 rounded bg-[#070b12] border border-[#1b2a40] flex justify-between gap-2">
                  <div>
                    <div className="text-white font-bold">{sk.name}</div>
                    <div className="text-[11px] text-slate-400">{sk.description}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      persistStudio(
                        {
                          ...studio,
                          skills: studio.skills.map((x) =>
                            x.id === sk.id ? { ...x, enabled: !x.enabled } : x
                          ),
                        },
                        `Toggled skill "${sk.name}".`
                      )
                    }
                    className={`px-2 py-1 rounded h-fit border ${
                      sk.enabled
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                        : 'bg-slate-800 border-slate-600 text-slate-400'
                    }`}
                  >
                    {sk.enabled ? 'ENABLED' : 'PAUSED'}
                  </button>
                </div>
              ))}
            </div>
            <div className="flex gap-2 text-xs font-mono">
              <input
                value={newSkillName}
                onChange={(e) => setNewSkillName(e.target.value)}
                placeholder="Skill name"
                className="flex-1 bg-[#070b12] border border-[#1b2a40] rounded px-2.5 py-1.5 text-white"
              />
              <input
                value={newSkillDesc}
                onChange={(e) => setNewSkillDesc(e.target.value)}
                placeholder="Description"
                className="flex-1 bg-[#070b12] border border-[#1b2a40] rounded px-2.5 py-1.5 text-white"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newSkillName.trim()) return;
                  const next: SkillDefinitionSchema = {
                    id: `skill-${Date.now()}`,
                    name: newSkillName.trim(),
                    description: newSkillDesc.trim() || 'Custom Control Studio skill',
                    capabilityIds: ['vic.memory.read'],
                    defaultAuthorityLevel: 0,
                    enabled: true,
                    version: '1.0.0',
                  };
                  setNewSkillName('');
                  setNewSkillDesc('');
                  persistStudio({ ...studio, skills: [...studio.skills, next] }, `Added skill "${next.name}".`);
                }}
                className="px-3 py-1.5 rounded bg-[#20caff] text-black font-bold"
              >
                + Add
              </button>
            </div>
          </HudCard>

          <HudCard title="Specialized Agents (M5.15)" subtitle="Configured autonomous roles">
            <div className="space-y-2 text-xs font-mono mb-3">
              {studio.agents.map((ag) => (
                <div key={ag.id} className="p-2.5 rounded bg-[#070b12] border border-[#1b2a40] flex justify-between gap-2">
                  <div>
                    <div className="text-white font-bold">{ag.name}</div>
                    <div className="text-[11px] text-slate-400">{ag.role}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      persistStudio(
                        {
                          ...studio,
                          agents: studio.agents.map((x) =>
                            x.id === ag.id ? { ...x, enabled: !x.enabled } : x
                          ),
                        },
                        `Toggled agent "${ag.name}".`
                      )
                    }
                    className={`px-2 py-1 rounded h-fit border ${
                      ag.enabled
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                        : 'bg-slate-800 border-slate-600 text-slate-400'
                    }`}
                  >
                    {ag.enabled ? 'ACTIVE' : 'DISABLED'}
                  </button>
                </div>
              ))}
            </div>
            <div className="flex gap-2 text-xs font-mono">
              <input
                value={newAgentName}
                onChange={(e) => setNewAgentName(e.target.value)}
                placeholder="Agent name"
                className="flex-1 bg-[#070b12] border border-[#1b2a40] rounded px-2.5 py-1.5 text-white"
              />
              <input
                value={newAgentRole}
                onChange={(e) => setNewAgentRole(e.target.value)}
                placeholder="Role"
                className="flex-1 bg-[#070b12] border border-[#1b2a40] rounded px-2.5 py-1.5 text-white"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newAgentName.trim()) return;
                  const next: AgentProfileSchema = {
                    id: `agent-${Date.now()}`,
                    name: newAgentName.trim(),
                    role: newAgentRole.trim() || 'Assistant Specialist',
                    systemInstructions: 'Follow VTE L0-L4 rules strictly.',
                    modelPreference: 'auto',
                    allowedCapabilities: ['vic.memory.read', 'vic.web.search'],
                    enabled: true,
                  };
                  setNewAgentName('');
                  setNewAgentRole('');
                  persistStudio({ ...studio, agents: [...studio.agents, next] }, `Added agent "${next.name}".`);
                }}
                className="px-3 py-1.5 rounded bg-[#20caff] text-black font-bold"
              >
                + Add
              </button>
            </div>
          </HudCard>
        </div>
      )}

      {activeTab === 'workflows' && studio && (
        <HudCard title="Workflow Templates & Live Execution (M5.16)" subtitle="Runs through WorkflowOrchestrator + VTE">
          <div className="space-y-2.5 text-xs font-mono mb-4">
            {studio.workflows.map((wf) => (
              <div key={wf.id} className="p-3 rounded bg-[#070b12] border border-[#1b2a40] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-white font-bold">{wf.name}</div>
                  <div className="text-[11px] text-slate-400">
                    {wf.steps.map((s) => s.capabilityId).join(' → ')}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleRunWorkflow(wf)}
                  className="px-3 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-black font-bold shrink-0"
                >
                  ▶ Execute Workflow
                </button>
              </div>
            ))}
          </div>
          {workflowRunResult && (
            <div className="mb-3 p-2.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-mono">
              {workflowRunResult}
            </div>
          )}
          <div className="flex flex-wrap gap-2 text-xs font-mono">
            <input
              value={newWfName}
              onChange={(e) => setNewWfName(e.target.value)}
              placeholder="New workflow name"
              className="flex-1 bg-[#070b12] border border-[#1b2a40] rounded px-3 py-1.5 text-white"
            />
            <select
              value={newWfCapability}
              onChange={(e) => setNewWfCapability(e.target.value)}
              className="bg-[#070b12] border border-[#1b2a40] rounded px-3 py-1.5 text-white"
            >
              <option value="vic.capability.list">vic.capability.list (L0)</option>
              <option value="vic.memory.read">vic.memory.read (L0)</option>
              <option value="vic.web.search">vic.web.search (L2)</option>
            </select>
            <button
              type="button"
              onClick={() => {
                if (!newWfName.trim()) return;
                const next: WorkflowTemplateSchema = {
                  id: `wf-${Date.now()}`,
                  name: newWfName.trim(),
                  description: 'Custom automated workflow',
                  triggerType: 'manual',
                  steps: [
                    {
                      id: 'step-1',
                      name: newWfName.trim(),
                      capabilityId: newWfCapability,
                      requiresApproval: false,
                    },
                  ],
                  enabled: true,
                };
                setNewWfName('');
                persistStudio(
                  { ...studio, workflows: [...studio.workflows, next] },
                  `Added workflow "${next.name}".`
                );
              }}
              className="px-3 py-1.5 rounded bg-[#20caff] text-black font-bold"
            >
              + Save Workflow
            </button>
          </div>
        </HudCard>
      )}

      {activeTab === 'permissions' && (
        <div className="space-y-4">
          <HudCard
            title="Model Configuration & Routing"
            subtitle="Active primary LLM & fallback providers (synced with Settings → Integrations)"
            rightSlot={
              <Link href="/settings" className="text-[11px] font-mono text-[#20caff] hover:underline">
                Manage API Keys →
              </Link>
            }
          >
            {providers.length === 0 ? (
              <p className="text-xs font-mono text-slate-400">
                Using environment fallback provider chain. Configure keys in Settings.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs font-mono">
                {providers.map((p) => (
                  <div
                    key={p.provider_id}
                    className={`p-2.5 rounded border flex items-center justify-between gap-2 ${
                      p.is_active
                        ? 'bg-[#20caff]/10 border-[#20caff]/50'
                        : 'bg-[#070b12] border-[#1b2a40]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-white font-bold truncate">{p.name}</div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {p.model_override || 'Default model'}
                      </div>
                    </div>
                    {p.is_configured && p.provider_id !== 'brave' && (
                      p.is_active ? (
                        <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px]">
                          ACTIVE
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch('/api/settings/active-provider', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ provider: p.provider_id }),
                            });
                            setNotice(`Switched primary model provider to ${p.name}.`);
                            await loadStudioData();
                          }}
                          className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-sky-300 text-[10px]"
                        >
                          Set Active
                        </button>
                      )
                    )}
                  </div>
                ))}
              </div>
            )}
          </HudCard>
          {pendingApprovals.length > 0 && (
            <HudCard title="Pending L3 Approvals (M5.17)" subtitle="Explicit owner authorization required">
              <div className="space-y-2 text-xs font-mono">
                {pendingApprovals.map((pa) => (
                  <div key={pa.token} className="p-2.5 rounded bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-2">
                    <span className="text-amber-200">{pa.action_name} ({pa.capability_id})</span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleApprovalDecision(pa.token, 'approve')}
                        className="px-2.5 py-1 rounded bg-emerald-500 text-black font-bold"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApprovalDecision(pa.token, 'deny')}
                        className="px-2.5 py-1 rounded bg-red-500/20 border border-red-500/40 text-red-300"
                      >
                        Deny
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </HudCard>
          )}
          <HudCard title="VTE Capabilities & Adapter Health (M5.17)" subtitle="Read-only authority policy overview">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs font-mono">
              {capabilities.map((cap) => {
                const h = registryHealth[cap.id]?.status || 'unknown';
                return (
                  <div key={cap.id} className="p-2.5 rounded bg-[#070b12] border border-[#1b2a40] flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-white truncate">{cap.id}</div>
                      <div className="text-[10px] text-slate-400">L{cap.authorityLevel} · {cap.category}</div>
                    </div>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded uppercase ${
                        h === 'healthy'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {h}
                    </span>
                  </div>
                );
              })}
            </div>
          </HudCard>
        </div>
      )}

      {activeTab === 'visual' && studio && (
        <HudCard title="Visual Customization Editor (M5.19)" subtitle="Tune HUD accent, density, and companion scale">
          <div className="space-y-4 text-xs font-mono">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-slate-400 mb-1">HUD ACCENT</label>
                <select
                  value={studio.visualTheme.accentColor}
                  onChange={(e) =>
                    setStudio({
                      ...studio,
                      visualTheme: {
                        ...studio.visualTheme,
                        accentColor: e.target.value as StudioPayload['visualTheme']['accentColor'],
                      },
                    })
                  }
                  className="w-full bg-[#070b12] border border-[#1b2a40] rounded-lg px-3 py-2 text-white"
                >
                  <option value="#20caff">Electric Cyan (#20caff)</option>
                  <option value="#a855f7">Noctis Purple (#a855f7)</option>
                  <option value="#10b981">Tactical Emerald (#10b981)</option>
                  <option value="#f59e0b">Amber Alert (#f59e0b)</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">HUD DENSITY</label>
                <select
                  value={studio.visualTheme.hudDensity}
                  onChange={(e) =>
                    setStudio({
                      ...studio,
                      visualTheme: {
                        ...studio.visualTheme,
                        hudDensity: e.target.value as 'compact' | 'comfortable',
                      },
                    })
                  }
                  className="w-full bg-[#070b12] border border-[#1b2a40] rounded-lg px-3 py-2 text-white"
                >
                  <option value="comfortable">Comfortable</option>
                  <option value="compact">Compact (Landscape)</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">
                  COMPANION SCALE ({companionScale.toFixed(1)}x)
                </label>
                <input
                  type="range"
                  min={0.6}
                  max={1.8}
                  step={0.1}
                  value={companionScale}
                  onChange={(e) => setCompanionScale(Number(e.target.value))}
                  className="w-full accent-[#20caff]"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={isBusy}
                onClick={async () => {
                  await persistStudio(studio, 'Visual HUD theme saved.');
                  await savePreferences();
                }}
                className="px-4 py-2 rounded-lg bg-[#20caff] text-black font-bold hover:bg-[#38d4ff]"
              >
                Save Visual Settings
              </button>
            </div>
          </div>
        </HudCard>
      )}
    </StudioShell>
  );
}
