'use client'

import { useEffect, useState } from 'react'
import { Download, History, RotateCcw, Save, Upload } from 'lucide-react'
import { Badge, Button, Field, INPUT_CLASS, LoadingText, Panel, StatusMessage, TEXTAREA_CLASS } from '../ui/primitives'

interface ConfigSnapshot {
  version: number
  savedAt: string
  reason: string
  config: Record<string, unknown>
}

interface VersionedConfigResponse {
  version: number
  updatedAt: string
  roadmap2Activated: boolean
  config: Record<string, unknown>
  history: ConfigSnapshot[]
  immutablePolicies: string[]
}

const SECTION_KEYS: Array<{ key: string; label: string }> = [
  { key: 'identity', label: '1. Identity' },
  { key: 'personality', label: '2. Personality' },
  { key: 'communication', label: '3. Communication' },
  { key: 'humourAndSarcasm', label: '4. Humour & Sarcasm' },
  { key: 'relationship', label: '5. Relationship' },
  { key: 'socialIntelligence', label: '6. Social Intelligence' },
  { key: 'personalIntelligence', label: '7. Personal Intelligence' },
  { key: 'executiveIntelligence', label: '8. Executive Intelligence' },
  { key: 'memory', label: '9. Memory' },
  { key: 'proactiveInteraction', label: '10. Proactive Interaction' },
  { key: 'autonomyAndPermissions', label: '11. Autonomy & Permissions' },
  { key: 'voiceAndLanguage', label: '12. Voice & Language' },
  { key: 'missionSettings', label: '15. Mission Settings' },
  { key: 'privacyAndRetention', label: '16. Privacy & Retention' },
]

const PROMPT_SLOTS: Array<{ key: string; label: string }> = [
  { key: 'coreIdentity', label: 'Layer 2: Core Identity' },
  { key: 'personalityEngine', label: 'Layer 3: Personality Engine' },
  { key: 'communicationStyle', label: 'Layer 4: Communication Style' },
  { key: 'relationshipModel', label: 'Layer 5: Relationship Model' },
  { key: 'intelligenceDirectives', label: 'Layer 6: Intelligence Directives' },
  { key: 'autonomyRules', label: 'Layer 7: Autonomy Rules (bounded by Layer 1)' },
  { key: 'memoryDirectives', label: 'Layer 8: Memory Directives' },
  { key: 'behaviourAdaptation', label: 'Layer 9: Behaviour Adaptation' },
  { key: 'missionIntelligence', label: 'Layer 10: Mission Intelligence' },
]

export function ConfigurationEditor() {
  const [data, setData] = useState<VersionedConfigResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [reason, setReason] = useState('')
  const [activeSection, setActiveSection] = useState<string>('identity')
  const [sectionJson, setSectionJson] = useState<string>('{}')
  const [customSystem, setCustomSystem] = useState('')
  const [customBehaviour, setCustomBehaviour] = useState('')
  const [layeredPrompts, setLayeredPrompts] = useState<Record<string, string>>({})
  const [importText, setImportText] = useState('')

  function hydrateEditor(payload: VersionedConfigResponse) {
    setData(payload)
    const sectionVal = payload.config?.[activeSection] ?? {}
    setSectionJson(JSON.stringify(sectionVal, null, 2))
    setCustomSystem(String(payload.config?.customSystemInstructions ?? ''))
    setCustomBehaviour(String(payload.config?.customBehaviourInstructions ?? ''))
    const rawLayers = (payload.config?.layeredPrompts ?? {}) as Record<string, unknown>
    const mapped: Record<string, string> = {}
    for (const slot of PROMPT_SLOTS) {
      mapped[slot.key] = typeof rawLayers[slot.key] === 'string' ? (rawLayers[slot.key] as string) : ''
    }
    setLayeredPrompts(mapped)
  }

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const res = await fetch('/api/victor/config', { cache: 'no-store' })
        const json = (await res.json().catch(() => ({}))) as VersionedConfigResponse & { error?: string }
        if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`)
        if (active) hydrateEditor(json)
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load versioned configuration.')
      }
    }
    void load()
    return () => { active = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function selectSection(key: string) {
    setActiveSection(key)
    setError(null)
    setNotice(null)
    if (data) {
      setSectionJson(JSON.stringify(data.config?.[key] ?? {}, null, 2))
    }
  }

  async function saveConfig() {
    if (!data) return
    setError(null)
    setNotice(null)
    let parsedSection: unknown
    try {
      parsedSection = JSON.parse(sectionJson)
      if (!parsedSection || typeof parsedSection !== 'object' || Array.isArray(parsedSection)) {
        throw new Error('Section JSON must be an object.')
      }
    } catch (err) {
      setError(`Invalid JSON in ${activeSection}: ${err instanceof Error ? err.message : 'parse error'}`)
      return
    }
    setBusy(true)
    try {
      const nextConfig = {
        ...data.config,
        [activeSection]: parsedSection,
        customSystemInstructions: customSystem,
        customBehaviourInstructions: customBehaviour,
        layeredPrompts,
      }
      const res = await fetch('/api/victor/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save',
          reason: reason.trim() || `Updated ${activeSection} / layered prompts`,
          config: nextConfig,
        }),
      })
      const json = (await res.json().catch(() => ({}))) as VersionedConfigResponse & { error?: string }
      if (!res.ok) throw new Error(json.error || `Save failed (HTTP ${res.status})`)
      hydrateEditor(json)
      setReason('')
      setNotice(`Saved configuration version v${json.version}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save configuration.')
    } finally {
      setBusy(false)
    }
  }

  async function rollbackTo(targetVersion: number) {
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      const res = await fetch('/api/victor/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'rollback', targetVersion }),
      })
      const json = (await res.json().catch(() => ({}))) as VersionedConfigResponse & { error?: string }
      if (!res.ok) throw new Error(json.error || `Rollback failed (HTTP ${res.status})`)
      hydrateEditor(json)
      setNotice(`Rolled back to snapshot v${targetVersion} (recorded as v${json.version}).`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rollback failed.')
    } finally {
      setBusy(false)
    }
  }

  async function exportConfig() {
    setError(null)
    setNotice(null)
    try {
      const res = await fetch('/api/victor/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'export' }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || `Export failed (HTTP ${res.status})`)
      const blob = new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `victor-config-v${json.version ?? 'export'}.json`
      a.click()
      URL.revokeObjectURL(url)
      setNotice('Exported secret-free configuration bundle.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.')
    }
  }

  async function importConfig() {
    setError(null)
    setNotice(null)
    let parsed: Record<string, unknown>
    try {
      const raw = JSON.parse(importText) as Record<string, unknown>
      parsed = (raw.config && typeof raw.config === 'object' ? raw.config : raw) as Record<string, unknown>
    } catch {
      setError('Import JSON is invalid.')
      return
    }
    setBusy(true)
    try {
      const res = await fetch('/api/victor/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'import', config: parsed, reason: 'Imported from Studio UI' }),
      })
      const json = (await res.json().catch(() => ({}))) as VersionedConfigResponse & { error?: string }
      if (!res.ok) throw new Error(json.error || `Import failed (HTTP ${res.status})`)
      hydrateEditor(json)
      setImportText('')
      setNotice(`Imported configuration as v${json.version} (secrets automatically stripped).`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed.')
    } finally {
      setBusy(false)
    }
  }

  if (error && !data) return <StatusMessage tone="danger">{error}</StatusMessage>
  if (!data) return <LoadingText>Loading versioned configuration…</LoadingText>

  return (
    <div className="space-y-6">
      <Panel
        title="Versioned VIC Configuration (Phase 6 Infrastructure)"
        description="Stores all 17 configuration sections and 10 layered prompt slots in user_studio_state. Roadmap 2 personality activation remains LOCKED until Roadmap 1 passes all 5 gates."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="cyan">v{data.version}</Badge>
            <Badge tone="warning">Roadmap 2: Locked</Badge>
            <Button variant="ghost" onClick={() => void exportConfig()}>
              <Download aria-hidden="true" className="size-4" />
              Export JSON
            </Button>
          </div>
        }
      >
        {error && <StatusMessage tone="danger">{error}</StatusMessage>}
        {notice && <StatusMessage tone="success">{notice}</StatusMessage>}

        <div className="mt-4 rounded-xl border border-border bg-surface-2/60 p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Layer 1: Immutable System Policies (Read-Only)
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
            {data.immutablePolicies.map((policy) => (
              <li key={policy}>{policy}</li>
            ))}
          </ul>
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
          <div className="space-y-1">
            {SECTION_KEYS.map((sec) => (
              <button
                key={sec.key}
                type="button"
                onClick={() => selectSection(sec.key)}
                className={`w-full rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                  activeSection === sec.key ? 'bg-elevated text-foreground' : 'text-muted-foreground hover:bg-surface-2'
                }`}
              >
                {sec.label}
              </button>
            ))}
          </div>
          <div className="space-y-4">
            <Field label={`Section JSON: ${SECTION_KEYS.find((s) => s.key === activeSection)?.label ?? activeSection}`}>
              {(id) => (
                <textarea
                  id={id}
                  rows={6}
                  value={sectionJson}
                  onChange={(e) => setSectionJson(e.target.value)}
                  className={`${TEXTAREA_CLASS} font-mono text-xs`}
                />
              )}
            </Field>

            <Field label="13. Custom System Instructions">
              {(id) => (
                <textarea
                  id={id}
                  rows={3}
                  value={customSystem}
                  onChange={(e) => setCustomSystem(e.target.value)}
                  className={TEXTAREA_CLASS}
                />
              )}
            </Field>

            <Field label="14. Custom Behaviour Instructions">
              {(id) => (
                <textarea
                  id={id}
                  rows={3}
                  value={customBehaviour}
                  onChange={(e) => setCustomBehaviour(e.target.value)}
                  className={TEXTAREA_CLASS}
                />
              )}
            </Field>
          </div>
        </div>

        <div className="mt-6 space-y-4 border-t border-border pt-5">
          <p className="text-sm font-semibold">Layered Prompt Stack (Layers 2–10)</p>
          <div className="grid gap-4 md:grid-cols-2">
            {PROMPT_SLOTS.map((slot) => (
              <Field key={slot.key} label={slot.label}>
                {(id) => (
                  <textarea
                    id={id}
                    rows={2}
                    value={layeredPrompts[slot.key] ?? ''}
                    onChange={(e) => setLayeredPrompts((prev) => ({ ...prev, [slot.key]: e.target.value }))}
                    className={TEXTAREA_CLASS}
                  />
                )}
              </Field>
            ))}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-end gap-3 border-t border-border pt-5">
          <div className="min-w-64 flex-1">
            <Field label="Change note (optional)">
              {(id) => (
                <input
                  id={id}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Describe why you changed this config"
                  className={INPUT_CLASS}
                />
              )}
            </Field>
          </div>
          <Button variant="primary" disabled={busy} onClick={() => void saveConfig()}>
            <Save aria-hidden="true" className="size-4" />
            {busy ? 'Saving…' : 'Save new version'}
          </Button>
        </div>
      </Panel>

      <Panel title="17. Configuration History & Rollback" description="Restore any previous snapshot. Rollbacks are recorded as a new version.">
        {data.history.length === 0 ? (
          <p className="text-xs text-muted-foreground">No prior versions yet. Saving changes will create history snapshots.</p>
        ) : (
          <ul className="divide-y divide-border">
            {data.history.map((snap) => (
              <li key={`${snap.version}-${snap.savedAt}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-medium">
                    <History aria-hidden="true" className="mr-1.5 inline size-3.5 text-muted-foreground" />
                    v{snap.version} — {snap.reason}
                  </p>
                  <p className="text-xs text-subtle">{new Date(snap.savedAt).toLocaleString()}</p>
                </div>
                <Button variant="ghost" disabled={busy} onClick={() => void rollbackTo(snap.version)}>
                  <RotateCcw aria-hidden="true" className="size-4" />
                  Restore v{snap.version}
                </Button>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-5 space-y-3 border-t border-border pt-5">
          <Field label="Import Configuration JSON (secrets stripped automatically)">
            {(id) => (
              <textarea
                id={id}
                rows={3}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder='{"config": { ... }}'
                className={`${TEXTAREA_CLASS} font-mono text-xs`}
              />
            )}
          </Field>
          <Button variant="secondary" disabled={busy || !importText.trim()} onClick={() => void importConfig()}>
            <Upload aria-hidden="true" className="size-4" />
            Import as new version
          </Button>
        </div>
      </Panel>
    </div>
  )
}
