'use client'

import { INTEGRATION_CATEGORY_LABELS } from '@/lib/victor/category-labels'
import type { Integration, IntegrationCategory } from '@/lib/victor/types'
import { useIntegrations } from '@/lib/victor/use-victor-data'
import { Badge, Button, EmptyState, LoadingText, Panel, StatusMessage } from '../ui/primitives'

export function StudioIntegrations() {
  const { data: integrations, error } = useIntegrations()

  if (error) return <StatusMessage tone="danger">Integrations could not be loaded.</StatusMessage>
  if (!integrations) return <LoadingText>Loading integrations…</LoadingText>

  const categories = Object.keys(INTEGRATION_CATEGORY_LABELS) as IntegrationCategory[]
  const grouped = categories
    .map((category) => ({ category, items: integrations.filter((integration) => integration.category === category) }))
    .filter((group) => group.items.length > 0)

  return (
    <div className="space-y-6">
      <Panel title="Connections" description="Configured AI and search providers reflect /api/settings/api-keys. External app connectors are not yet implemented.">
        <p className="text-sm leading-relaxed text-muted-foreground text-pretty">
          Manage provider API keys in Settings. External calendar, mail, and developer connectors remain disabled until backend OAuth adapters are implemented.
        </p>
      </Panel>

      {grouped.length === 0 ? (
        <EmptyState>No integrations are listed.</EmptyState>
      ) : (
        grouped.map((group) => (
          <Panel key={group.category} title={INTEGRATION_CATEGORY_LABELS[group.category]}>
            <ul className="divide-y divide-border">
              {group.items.map((integration) => (
                <IntegrationRow key={integration.id} integration={integration} />
              ))}
            </ul>
          </Panel>
        ))
      )}
    </div>
  )
}

function IntegrationRow({ integration }: { integration: Integration }) {
  const connected = integration.state === 'connected'
  const planned = integration.state === 'planned'
  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="font-medium">{integration.name}</p>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground text-pretty">{integration.description}</p>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <Badge tone={connected ? 'success' : planned ? 'violet' : 'neutral'}>
          {connected ? 'Connected' : planned ? 'Planned' : 'Not connected'}
        </Badge>
        <Button disabled aria-label={connected ? `${integration.name} connected via Settings` : `Connect ${integration.name} (not implemented)`}>
          {connected ? 'Configured' : 'Connect'}
        </Button>
      </div>
    </li>
  )
}
