'use client'

import { useState } from 'react'
import { victorData } from '@/lib/victor/services'
import { AVAILABILITY_LABELS } from '@/lib/victor/category-labels'
import type { Capability } from '@/lib/victor/types'
import { KEYS, refresh, useCapabilities } from '@/lib/victor/use-victor-data'
import { Badge, EmptyState, FilterChip, LoadingText, Panel, StatusMessage } from '../ui/primitives'

export function StudioToolsSkills() {
  const { data: capabilities } = useCapabilities()
  const [kind, setKind] = useState<Capability['kind'] | 'all'>('all')
  const [error, setError] = useState<string | null>(null)

  if (!capabilities) return <LoadingText>Loading tools and skills…</LoadingText>

  const visible = capabilities.filter((capability) => kind === 'all' || capability.kind === kind)

  async function setApproval(capability: Capability, approvalRequired: boolean) {
    setError(null)
    try {
      await victorData.saveCapability({ ...capability, approvalRequired })
      await refresh(KEYS.capabilities)
    } catch {
      setError('The approval setting could not be saved. Try again.')
    }
  }

  return (
    <Panel
      title="Registered tools and skills"
      description="Tools act on external systems; skills are reusable procedures. Approval settings describe the intended policy only."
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
      {visible.length === 0 ? (
        <EmptyState>Nothing registered in this category.</EmptyState>
      ) : (
        <ul className="divide-y divide-border">
          {visible.map((capability) => (
            <li key={capability.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="font-medium">{capability.name}</p>
                <p className="mt-1 text-sm text-muted-foreground text-pretty">{capability.description}</p>
                <p className="mt-1 text-xs text-subtle">
                  {capability.category} · Permission: {capability.permission}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-3">
                <Badge>{capability.kind === 'tool' ? 'Tool' : 'Skill'}</Badge>
                <Badge tone={capability.availability === 'planned' ? 'violet' : 'warning'}>{AVAILABILITY_LABELS[capability.availability]}</Badge>
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    role="switch"
                    checked={capability.approvalRequired}
                    onChange={(event) => setApproval(capability, event.target.checked)}
                    aria-label={`Require approval for ${capability.name}`}
                    className="size-4 accent-primary"
                  />
                  Approval
                </label>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
