'use client'

import { useState } from 'react'
import type { FormEvent } from 'react'
import { victorData } from '@/lib/victor/services'
import type { Agent, AgentConnection } from '@/lib/victor/types'
import { KEYS, refresh, useAgents } from '@/lib/victor/use-victor-data'
import { Badge, Button, EmptyState, Field, INPUT_CLASS, LoadingText, Panel, SELECT_CLASS, SettingsFooter, StatusMessage, TEXTAREA_CLASS, Tone } from '../ui/primitives'

const CONNECTION_META: Record<AgentConnection, { label: string; tone: Tone }> = {
  core: { label: 'Core', tone: 'cyan' },
  registered: { label: 'Registered', tone: 'success' },
  not_connected: { label: 'Not connected', tone: 'neutral' },
  planned: { label: 'Planned', tone: 'violet' },
}

export function StudioAgents() {
  const { data: agents } = useAgents()
  const [selectedId, setSelectedId] = useState<string | null>(null)

  if (!agents) return <LoadingText>Loading agents…</LoadingText>

  const selected = agents.find((agent) => agent.id === selectedId) ?? agents[0]

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
      <div className="space-y-6">
        <Panel title="Directory">
          <ul className="space-y-1">
            {agents.map((agent) => {
              const isSelected = agent.id === selected?.id
              return (
                <li key={agent.id}>
                  <button
                    type="button"
                    aria-current={isSelected ? 'true' : undefined}
                    onClick={() => setSelectedId(agent.id)}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
                      isSelected ? 'bg-elevated text-foreground' : 'text-muted-foreground hover:bg-surface-2 hover:text-foreground'
                    }`}
                  >
                    <span className="truncate text-sm font-medium">{agent.name}</span>
                    <Badge tone={CONNECTION_META[agent.connection].tone}>{CONNECTION_META[agent.connection].label}</Badge>
                  </button>
                </li>
              )
            })}
          </ul>
        </Panel>
        <RegisterAgentPanel />
      </div>

      {selected ? (
        <AgentEditor key={selected.id} agent={selected} />
      ) : (
        <EmptyState>No agents are registered.</EmptyState>
      )}
    </div>
  )
}

function AgentEditor({ agent }: { agent: Agent }) {
  const [draft, setDraft] = useState<Agent>(agent)
  const [baseline, setBaseline] = useState<Agent>(agent)
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline)
  const isOrchestrator = agent.kind === 'orchestrator'

  function change(changes: Partial<Agent>) {
    setDraft((current) => ({ ...current, ...changes }))
    setStatus('idle')
  }

  async function save() {
    setStatus('saving')
    try {
      await victorData.saveAgent(draft)
      setBaseline(draft)
      await refresh(KEYS.agents)
      setStatus('saved')
    } catch {
      setStatus('error')
    }
  }

  return (
    <Panel
      title={agent.name}
      description={isOrchestrator ? 'Victor is the primary orchestrator. Its policies set how it hands work to other agents.' : agent.availability}
      action={<Badge tone={CONNECTION_META[agent.connection].tone}>{CONNECTION_META[agent.connection].label}</Badge>}
    >
      <div className="grid gap-5 md:grid-cols-2">
        <Field label="Role">
          {(id, describedBy) => (
            <input id={id} value={draft.role} aria-describedby={describedBy} onChange={(event) => change({ role: event.target.value })} className={INPUT_CLASS} maxLength={80} />
          )}
        </Field>
        <Field label="Delegation policy">
          {(id, describedBy) => (
            <select id={id} value={draft.delegationPolicy} aria-describedby={describedBy} onChange={(event) => change({ delegationPolicy: event.target.value as Agent['delegationPolicy'] })} className={SELECT_CLASS}>
              <option value="ask_first">Ask before delegating</option>
              <option value="delegate_routine">Delegate routine work</option>
              <option value="manual_only">Manual only</option>
            </select>
          )}
        </Field>
        <Field label="Approval requirement">
          {(id, describedBy) => (
            <select id={id} value={draft.approvalRequirement} aria-describedby={describedBy} onChange={(event) => change({ approvalRequirement: event.target.value as Agent['approvalRequirement'] })} className={SELECT_CLASS}>
              <option value="always">Always</option>
              <option value="consequential">Consequential actions</option>
              <option value="none">None</option>
            </select>
          )}
        </Field>
        <Field label="Owner">
          {(id, describedBy) => (
            <input id={id} value={draft.owner} aria-describedby={describedBy} onChange={(event) => change({ owner: event.target.value })} className={INPUT_CLASS} maxLength={60} />
          )}
        </Field>
      </div>

      <div className="mt-5">
        <Field label="Responsibility">
          {(id, describedBy) => (
            <textarea id={id} value={draft.responsibility} rows={3} aria-describedby={describedBy} onChange={(event) => change({ responsibility: event.target.value })} className={TEXTAREA_CLASS} maxLength={400} />
          )}
        </Field>
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Permissions</h3>
          {agent.permissions.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">No permissions granted.</p>
          ) : (
            <ul className="mt-2 flex flex-wrap gap-2">
              {agent.permissions.map((permission) => (
                <li key={permission}>
                  <Badge>{permission}</Badge>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Capabilities</h3>
          {agent.capabilities.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">None declared yet.</p>
          ) : (
            <ul className="mt-2 flex flex-wrap gap-2">
              {agent.capabilities.map((capability) => (
                <li key={capability}>
                  <Badge>{capability}</Badge>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <SettingsFooter
        dirty={dirty}
        status={status}
        onSave={save}
        onCancel={() => {
          setDraft(baseline)
          setStatus('idle')
        }}
      />
    </Panel>
  )
}

function RegisterAgentPanel() {
  const [name, setName] = useState('')
  const [role, setRole] = useState('')
  const [responsibility, setResponsibility] = useState('')
  const [attempted, setAttempted] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const nameError = attempted && !name.trim() ? 'Give the agent a name.' : undefined

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAttempted(true)
    if (!name.trim()) return
    setError(null)
    try {
      await victorData.registerAgent({ name: name.trim(), role: role.trim(), responsibility: responsibility.trim() })
      setName('')
      setRole('')
      setResponsibility('')
      setAttempted(false)
      await refresh(KEYS.agents, KEYS.delegation)
    } catch {
      setError('The agent could not be registered. Try again.')
    }
  }

  return (
    <Panel title="Register an agent" description="Saved to Control Studio (/api/victor/studio). External agent runtime is not connected.">
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <Field label="Name" error={nameError}>
          {(id, describedBy, invalid) => (
            <input id={id} value={name} maxLength={40} aria-describedby={describedBy} aria-invalid={invalid || undefined} onChange={(event) => setName(event.target.value)} className={INPUT_CLASS} />
          )}
        </Field>
        <Field label="Role">
          {(id, describedBy) => (
            <input id={id} value={role} maxLength={80} aria-describedby={describedBy} onChange={(event) => setRole(event.target.value)} className={INPUT_CLASS} />
          )}
        </Field>
        <Field label="Responsibility">
          {(id, describedBy) => (
            <textarea id={id} value={responsibility} rows={2} maxLength={400} aria-describedby={describedBy} onChange={(event) => setResponsibility(event.target.value)} className={TEXTAREA_CLASS} />
          )}
        </Field>
        {error && <StatusMessage tone="danger">{error}</StatusMessage>}
        <div className="flex justify-end">
          <Button type="submit" variant="primary">
            Register
          </Button>
        </div>
      </form>
    </Panel>
  )
}
