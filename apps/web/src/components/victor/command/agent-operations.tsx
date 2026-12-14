'use client'

import { formatDisplayStamp } from '@/lib/victor/dates'
import type { Agent, AgentConnection } from '@/lib/victor/types'
import { useAgents, useDelegationEvents } from '@/lib/victor/use-victor-data'
import { Badge, EmptyState, LoadingText, Panel, Tone } from '../ui/primitives'
import { VictorMark } from '../victor-mark'

const CONNECTION_META: Record<AgentConnection, { label: string; tone: Tone }> = {
  core: { label: 'Core', tone: 'cyan' },
  registered: { label: 'Registered', tone: 'success' },
  not_connected: { label: 'Not connected', tone: 'neutral' },
  planned: { label: 'Planned', tone: 'violet' },
}

const APPROVAL_TEXT: Record<Agent['approvalRequirement'], string> = {
  always: 'Victor asks before any action from this agent.',
  consequential: 'Victor asks before consequential actions.',
  none: 'No approval required.',
}

export function CommandAgentOperations() {
  const { data: agents } = useAgents()
  const { data: events } = useDelegationEvents()

  if (!agents || !events) return <LoadingText>Loading agents…</LoadingText>

  const orchestrator = agents.find((agent) => agent.kind === 'orchestrator')
  const ecosystem = agents.filter((agent) => agent.id !== orchestrator?.id)
  const nameOf = (agentId: string) => agents.find((agent) => agent.id === agentId)?.name ?? agentId

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <div className="space-y-6">
        {orchestrator && (
          <Panel title="Primary orchestrator">
            <div className="flex flex-col gap-4">
              <VictorMark />
              <p className="text-sm leading-relaxed text-muted-foreground text-pretty">{orchestrator.responsibility}</p>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs uppercase tracking-wider text-muted-foreground">Availability</dt>
                  <dd className="mt-1">{orchestrator.availability}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wider text-muted-foreground">Approvals</dt>
                  <dd className="mt-1 text-pretty">{APPROVAL_TEXT[orchestrator.approvalRequirement]}</dd>
                </div>
              </dl>
              <ul className="flex flex-wrap gap-2">
                {orchestrator.capabilities.map((capability) => (
                  <li key={capability}>
                    <Badge>{capability}</Badge>
                  </li>
                ))}
              </ul>
            </div>
          </Panel>
        )}

        <Panel title="Agent ecosystem" description="Agents configured in Control Studio. Live delegation stream is not yet connected.">
          <ul className="divide-y divide-border">
            {ecosystem.map((agent) => (
              <li key={agent.id} className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="font-medium">{agent.name}</p>
                  <p className="text-sm text-muted-foreground text-pretty">{agent.role}</p>
                </div>
                <Badge tone={CONNECTION_META[agent.connection].tone}>{CONNECTION_META[agent.connection].label}</Badge>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Panel title="Delegation log" description="Records what Victor has handed off, or proposed handing off.">
        {events.length === 0 ? (
          <EmptyState>No delegation activity yet.</EmptyState>
        ) : (
          <ol className="relative space-y-5 border-l border-border pl-5">
            {[...events].reverse().map((event) => (
              <li key={event.id} className="relative">
                <span aria-hidden="true" className="absolute -left-[1.6rem] top-1.5 size-2.5 rounded-full bg-violet" />
                <p className="text-xs text-muted-foreground">
                  {formatDisplayStamp(event.time)} · {nameOf(event.agentId)}
                </p>
                <p className="mt-0.5 text-sm leading-relaxed text-pretty">{event.summary}</p>
              </li>
            ))}
          </ol>
        )}
      </Panel>
    </div>
  )
}
