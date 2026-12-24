'use client'

import { formatDisplayStamp } from '@/lib/victor/dates'
import { useAccessStatus, useAgents, useConfigChanges, useIntegrations, useSettings } from '@/lib/victor/use-victor-data'
import { useOpenModule } from '../shell/navigation'
import { Badge, Button, EmptyState, LoadingText, Panel, StatTile } from '../ui/primitives'
import type { ModuleId } from '@/lib/victor/types'

const QUICK_LINKS: { id: ModuleId; label: string }[] = [
  { id: 'identity', label: 'Identity' },
  { id: 'memory-engine', label: 'Memory engine' },
  { id: 'studio-agents', label: 'Agents' },
  { id: 'security', label: 'Security' },
]

export function StudioOverview() {
  const openModule = useOpenModule()
  const { data: settings } = useSettings()
  const { data: access } = useAccessStatus()
  const { data: agents } = useAgents()
  const { data: integrations } = useIntegrations()
  const { data: changes } = useConfigChanges()

  if (!settings || !access || !agents || !integrations || !changes) {
    return <LoadingText>Loading Victor Core summary…</LoadingText>
  }

  const connectedIntegrations = integrations.filter((integration) => integration.state === 'connected').length
  const planned = integrations.filter((integration) => integration.state === 'planned').length
  const registeredAgents = agents.filter((agent) => agent.connection === 'registered').length

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Assistant" value={settings.identity.assistantName} hint={`${settings.identity.tone} tone`} tone="cyan" />
        <StatTile label="Access" value={access.configured ? 'Configured' : 'Not set up'} hint="Password, PIN and recovery key" tone={access.configured ? 'success' : 'warning'} />
        <StatTile label="Agents" value={agents.length} hint={`${registeredAgents} registered, others planned or absent`} />
        <StatTile
          label="Integrations"
          value={`${connectedIntegrations} of ${integrations.length}`}
          hint={connectedIntegrations > 0 ? `${connectedIntegrations} active connection${connectedIntegrations === 1 ? '' : 's'}` : `${planned} planned, none connected`}
          tone={connectedIntegrations > 0 ? 'success' : 'violet'}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel title="Current configuration" description="Summary of the settings Victor is using.">
          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs uppercase tracking-wider text-muted-foreground">Initiative</dt>
              <dd className="mt-1">{INITIATIVE_TEXT[settings.identity.initiative]}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wider text-muted-foreground">Memory extraction</dt>
              <dd className="mt-1">{EXTRACTION_TEXT[settings.memory.extraction]}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wider text-muted-foreground">Auto-lock</dt>
              <dd className="mt-1">{settings.security.autoLockMinutes} minutes</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wider text-muted-foreground">Agent approvals</dt>
              <dd className="mt-1">{settings.security.requireApprovalForAgents ? 'Required' : 'Not required'}</dd>
            </div>
          </dl>
          <div className="mt-6 flex flex-wrap gap-2">
            {QUICK_LINKS.map((link) => (
              <Button key={link.id} variant="secondary" onClick={() => openModule(link.id)}>
                {link.label}
              </Button>
            ))}
          </div>
        </Panel>

        <Panel title="Recent changes" description="Configuration changes recorded for this session.">
          {changes.length === 0 ? (
            <EmptyState>No configuration changes recorded.</EmptyState>
          ) : (
            <ol className="space-y-4">
              {changes.map((change) => (
                <li key={change.id} className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground">{formatDisplayStamp(change.time)}</span>
                  <span className="text-sm leading-relaxed text-pretty">{change.summary}</span>
                </li>
              ))}
            </ol>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            <Badge tone="success">Synced with Victor Studio</Badge>
          </div>
        </Panel>
      </div>
    </div>
  )
}

const INITIATIVE_TEXT = {
  none: 'Waits for requests',
  suggest: 'Suggests actions',
  prepare_with_approval: 'Prepares actions for approval',
} as const

const EXTRACTION_TEXT = {
  off: 'Off',
  suggest: 'Suggests memories',
  auto_low_risk: 'Keeps low-risk memories automatically',
} as const
