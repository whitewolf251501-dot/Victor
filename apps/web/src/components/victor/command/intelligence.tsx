'use client'

import { useState } from 'react'
import { victorData } from '@/lib/victor/services'
import { AVAILABILITY_LABELS } from '@/lib/victor/category-labels'
import type { Capability } from '@/lib/victor/types'
import { KEYS, refresh, useCapabilities } from '@/lib/victor/use-victor-data'
import { Badge, Button, EmptyState, FilterChip, LoadingText, Panel, StatTile, StatusMessage } from '../ui/primitives'

export function CommandIntelligence() {
  const { data: capabilities } = useCapabilities()
  const [kind, setKind] = useState<Capability['kind'] | 'all'>('all')
  const [error, setError] = useState<string | null>(null)
  const [packHistory, setPackHistory] = useState<string | null>(null)
  const [systemStatus, setSystemStatus] = useState<string | null>(null)
  const [profileInfo, setProfileInfo] = useState<string | null>(null)
  const [plansSummary, setPlansSummary] = useState<string | null>(null)
  const [productivityInfo, setProductivityInfo] = useState<string | null>(null)
  const [busyPanel, setBusyPanel] = useState<string | null>(null)

  async function inspectEndpoint(key: string, url: string, setter: (val: string) => void) {
    setBusyPanel(key)
    setError(null)
    try {
      const res = await fetch(url, { cache: 'no-store' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || `Failed to load ${url}`)
      setter(JSON.stringify(data, null, 2).slice(0, 1200))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : `Could not fetch ${url}.`)
    } finally {
      setBusyPanel(null)
    }
  }

  if (!capabilities) return <LoadingText>Loading capabilities…</LoadingText>

  const visible = capabilities.filter((capability) => kind === 'all' || capability.kind === kind)
  const groups = visible.reduce<Record<string, Capability[]>>((acc, capability) => {
    acc[capability.category] = [...(acc[capability.category] ?? []), capability]
    return acc
  }, {})
  const approvalCount = capabilities.filter((capability) => capability.approvalRequired).length
  const availableCount = capabilities.filter((capability) => capability.availability === 'available').length

  async function setApprovalRequired(capability: Capability, approvalRequired: boolean) {
    setError(null)
    try {
      await victorData.saveCapability({ ...capability, approvalRequired })
      await refresh(KEYS.capabilities)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'That setting could not be saved.')
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatTile label="Capabilities" value={capabilities.length} hint="Registered in Victor Core" />
        <StatTile label="Need approval" value={approvalCount} hint="VTE L3/L4 gated" tone="cyan" />
        <StatTile label="Available now" value={availableCount} hint="L0-L2 ready" tone="success" />
      </div>

      <Panel
        title="What Victor can do"
        description="Live capability registry from Victor Core (/api/victor/tools). Authority levels L0–L4 are enforced by VTE."
      >
        <div role="group" aria-label="Filter by kind" className="mb-5 flex flex-wrap gap-2">
          <FilterChip pressed={kind === 'all'} onClick={() => setKind('all')}>
            All
          </FilterChip>
          <FilterChip pressed={kind === 'tool'} onClick={() => setKind('tool')}>
            Tools
          </FilterChip>
          <FilterChip pressed={kind === 'skill'} onClick={() => setKind('skill')}>
            Skills
          </FilterChip>
        </div>
        {error && <StatusMessage tone="danger">{error}</StatusMessage>}

        {Object.keys(groups).length === 0 ? (
          <EmptyState>No capabilities match this filter.</EmptyState>
        ) : (
          <div className="space-y-6">
            {Object.entries(groups).map(([category, items]) => (
              <section key={category} aria-labelledby={`cap-${category}`}>
                <h3 id={`cap-${category}`} className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {category}
                </h3>
                <ul className="divide-y divide-border rounded-xl border border-border">
                  {items.map((capability) => (
                    <li key={capability.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="font-medium">{capability.name}</p>
                        <p className="mt-1 text-sm leading-relaxed text-muted-foreground text-pretty">{capability.description}</p>
                        <p className="mt-1 text-xs text-subtle">Permission: {capability.permission}</p>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-3">
                        <Badge tone="neutral">{capability.kind === 'tool' ? 'Tool' : 'Skill'}</Badge>
                        <Badge tone={capability.availability === 'planned' ? 'violet' : 'warning'}>{AVAILABILITY_LABELS[capability.availability]}</Badge>
                        <label className="flex items-center gap-2 text-xs text-muted-foreground">
                          <input
                            type="checkbox"
                            role="switch"
                            checked={capability.approvalRequired}
                            onChange={(event) => setApprovalRequired(capability, event.target.checked)}
                            aria-label={`Require approval for ${capability.name}`}
                            className="size-4 accent-primary"
                          />
                          Approval
                        </label>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </Panel>

      <Panel
        title="Backend Operations & Diagnostics"
        description="Direct live panels for Packs History, System Health, Profile, Plans, and Productivity Summary APIs."
      >
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" disabled={busyPanel === 'packs'} onClick={() => void inspectEndpoint('packs', '/api/victor/packs/history', setPackHistory)}>
            {busyPanel === 'packs' ? 'Loading…' : 'Load Skill/Pack History'}
          </Button>
          <Button variant="ghost" disabled={busyPanel === 'system'} onClick={() => void inspectEndpoint('system', '/api/victor/system', setSystemStatus)}>
            {busyPanel === 'system' ? 'Loading…' : 'System Diagnostics'}
          </Button>
          <Button variant="ghost" disabled={busyPanel === 'profile'} onClick={() => void inspectEndpoint('profile', '/api/victor/profile', setProfileInfo)}>
            {busyPanel === 'profile' ? 'Loading…' : 'Owner Profile'}
          </Button>
          <Button variant="ghost" disabled={busyPanel === 'plans'} onClick={() => void inspectEndpoint('plans', '/api/plans', setPlansSummary)}>
            {busyPanel === 'plans' ? 'Loading…' : 'Load Plans'}
          </Button>
          <Button variant="ghost" disabled={busyPanel === 'prod'} onClick={() => void inspectEndpoint('prod', '/api/productivity/summary', setProductivityInfo)}>
            {busyPanel === 'prod' ? 'Loading…' : 'Productivity Summary'}
          </Button>
        </div>

        <div className="mt-4 space-y-3">
          {packHistory && (
            <pre className="max-h-48 overflow-auto rounded-lg border border-border bg-black/40 p-3 text-xs text-muted-foreground">{packHistory}</pre>
          )}
          {systemStatus && (
            <pre className="max-h-48 overflow-auto rounded-lg border border-border bg-black/40 p-3 text-xs text-muted-foreground">{systemStatus}</pre>
          )}
          {profileInfo && (
            <pre className="max-h-48 overflow-auto rounded-lg border border-border bg-black/40 p-3 text-xs text-muted-foreground">{profileInfo}</pre>
          )}
          {plansSummary && (
            <pre className="max-h-48 overflow-auto rounded-lg border border-border bg-black/40 p-3 text-xs text-muted-foreground">{plansSummary}</pre>
          )}
          {productivityInfo && (
            <pre className="max-h-48 overflow-auto rounded-lg border border-border bg-black/40 p-3 text-xs text-muted-foreground">{productivityInfo}</pre>
          )}
        </div>
      </Panel>
    </div>
  )
}
