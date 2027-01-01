'use client'

import { useState } from 'react'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { victorData } from '@/lib/victor/services'
import {
  createDraftWorkflow,
  createNode,
  hasBlockingErrors,
  insertNode,
  LABEL_MAX_LENGTH,
  moveNode,
  NAME_MAX_LENGTH,
  NODE_KINDS,
  removeNode,
  validateWorkflow,
} from '@/lib/victor/workflow-model'
import type { NodeKind } from '@/lib/victor/workflow-model'
import type { Workflow, WorkflowNode } from '@/lib/victor/types'
import { KEYS, refresh, useWorkflows } from '@/lib/victor/use-victor-data'
import { Badge, Button, EmptyState, Field, INPUT_CLASS, LoadingText, Panel, SELECT_CLASS, Segmented, SettingsFooter, StatusMessage } from '../ui/primitives'

export function StudioWorkflows() {
  const { data: workflows, error } = useWorkflows()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  if (error) return <StatusMessage tone="danger">Workflows could not be loaded.</StatusMessage>
  if (!workflows) return <LoadingText>Loading workflows…</LoadingText>

  const selected = workflows.find((workflow) => workflow.id === selectedId) ?? workflows[0]

  async function createWorkflow() {
    setCreating(true)
    try {
      const workflow = createDraftWorkflow()
      await victorData.saveWorkflow(workflow)
      await refresh(KEYS.workflows)
      setSelectedId(workflow.id)
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <Panel title="Workflows" action={<Button variant="secondary" onClick={createWorkflow} disabled={creating}>New</Button>}>
        {workflows.length === 0 ? (
          <EmptyState>No workflows yet. Create one to sketch a process.</EmptyState>
        ) : (
          <ul className="space-y-1">
            {workflows.map((workflow) => {
              const isSelected = workflow.id === selected?.id
              return (
                <li key={workflow.id}>
                  <button
                    type="button"
                    aria-current={isSelected ? 'true' : undefined}
                    onClick={() => setSelectedId(workflow.id)}
                    className={`w-full rounded-lg px-3 py-2.5 text-left transition-colors ${
                      isSelected ? 'bg-elevated text-foreground' : 'text-muted-foreground hover:bg-surface-2 hover:text-foreground'
                    }`}
                  >
                    <span className="block truncate text-sm font-medium">{workflow.name}</span>
                    <span className="block text-xs text-subtle capitalize">{workflow.status}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Panel>

      {selected ? <WorkflowBuilder key={selected.id} saved={selected} /> : <EmptyState>Create a workflow to begin.</EmptyState>}
    </div>
  )
}

function WorkflowBuilder({ saved }: { saved: Workflow }) {
  const [draft, setDraft] = useState<Workflow>(saved)
  const [baseline, setBaseline] = useState<Workflow>(saved)
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [nextKind, setNextKind] = useState<NodeKind>('tool')
  const [attempted, setAttempted] = useState(false)
  const [running, setRunning] = useState(false)
  const [runReport, setRunReport] = useState<{ ok: boolean; message: string; events?: Array<{ stepId?: string; state?: string; message?: string }> } | null>(null)
  const issues = validateWorkflow(draft)
  const blocked = hasBlockingErrors(issues)
  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline)

  function edit(transform: (current: Workflow) => Workflow) {
    setDraft((current) => transform(current))
    setStatus('idle')
  }

  function updateNode(index: number, changes: Partial<WorkflowNode>) {
    edit((current) => ({
      ...current,
      nodes: current.nodes.map((node, position) => (position === index ? { ...node, ...changes } : node)),
    }))
  }

  async function save() {
    setAttempted(true)
    if (blocked) return
    setStatus('saving')
    try {
      await victorData.saveWorkflow(draft)
      setBaseline(draft)
      await refresh(KEYS.workflows)
      setStatus('saved')
    } catch {
      setStatus('error')
    }
  }

  async function runWorkflow() {
    setAttempted(true)
    if (blocked) return
    setRunning(true)
    setRunReport(null)
    try {
      const steps = draft.nodes
        .filter((node) => node.kind === 'tool')
        .map((node, idx, arr) => ({
          id: node.id || `step-${idx + 1}`,
          name: node.label || `Step ${idx + 1}`,
          capabilityId: (node.detail ?? '').trim().split(/\s+/)[0] || '',
          dependencies: idx > 0 ? [arr[idx - 1].id || `step-${idx}`] : [],
        }))
        .filter((step) => step.capabilityId.startsWith('vic.'))

      if (steps.length === 0) {
        setRunReport({
          ok: false,
          message: 'Add at least one Tool step whose Notes start with a valid capability ID (for example: vic.web.search).',
        })
        return
      }

      const res = await fetch('/api/victor/workflows/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ goal: draft.name, steps }),
      })
      const payload = (await res.json().catch(() => ({}))) as {
        error?: string
        plan?: { state?: string; error?: string }
        events?: Array<{ stepId?: string; state?: string; message?: string }>
      }
      if (!res.ok) {
        setRunReport({ ok: false, message: payload.error || `Workflow execution failed (HTTP ${res.status}).` })
        return
      }
      setRunReport({
        ok: payload.plan?.state === 'completed',
        message: `Plan state: ${payload.plan?.state ?? 'unknown'}${payload.plan?.error ? ` — ${payload.plan.error}` : ''}`,
        events: payload.events,
      })
    } catch (caught) {
      setRunReport({ ok: false, message: caught instanceof Error ? caught.message : 'Network error running workflow.' })
    } finally {
      setRunning(false)
    }
  }

  const nameError = attempted && !draft.name.trim() ? 'Give the workflow a name.' : undefined

  return (
    <div className="space-y-6">
      <Panel
        title="Workflow definition"
        description="Visual builder for ordered processes saved to Control Studio (/api/victor/studio) and runnable via the DAG executor (/api/victor/workflows/execute)."
        action={
          <Button variant="primary" onClick={() => void runWorkflow()} disabled={running || blocked}>
            {running ? 'Running…' : 'Run workflow'}
          </Button>
        }
      >
        {runReport && (
          <div className="mb-4 space-y-2">
            <StatusMessage tone={runReport.ok ? 'success' : 'danger'}>{runReport.message}</StatusMessage>
          </div>
        )}
        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
          <Field label="Name" error={nameError} hint={`Up to ${NAME_MAX_LENGTH} characters.`}>
            {(id, describedBy, invalid) => (
              <input
                id={id}
                value={draft.name}
                maxLength={NAME_MAX_LENGTH}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                onChange={(event) => edit((current) => ({ ...current, name: event.target.value }))}
                className={INPUT_CLASS}
              />
            )}
          </Field>
          <div className="space-y-2">
            <p className="text-sm font-medium">Status</p>
            <Segmented
              label="Workflow status"
              options={[
                { value: 'draft', label: 'Draft' },
                { value: 'paused', label: 'Paused' },
              ]}
              value={draft.status}
              onChange={(value) => edit((current) => ({ ...current, status: value }))}
            />
          </div>
        </div>
      </Panel>

      <Panel title="Steps" description="Steps run top to bottom. The first step must be a trigger.">
        <ol className="flex flex-col">
          {draft.nodes.map((node, index) => {
            const definition = NODE_KINDS.find((item) => item.kind === node.kind)
            return (
              <li key={node.id} className="flex flex-col">
                {index > 0 && (
                  <span aria-hidden="true" className="mx-auto h-6 w-px bg-border" />
                )}
                <div className="rounded-xl border border-border bg-surface-2/60 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="grid size-7 place-items-center rounded-full bg-elevated text-xs font-semibold">{index + 1}</span>
                      <Badge tone={node.kind === 'approval' ? 'warning' : node.kind === 'trigger' ? 'cyan' : 'neutral'}>{definition?.label}</Badge>
                    </div>
                    <div className="flex items-center gap-1">
                      <IconButton label={`Move step ${index + 1} up`} disabled={index === 0} onClick={() => edit((current) => ({ ...current, nodes: moveNode(current.nodes, index, -1) }))}>
                        <ArrowUp aria-hidden="true" className="size-4" />
                      </IconButton>
                      <IconButton label={`Move step ${index + 1} down`} disabled={index === draft.nodes.length - 1} onClick={() => edit((current) => ({ ...current, nodes: moveNode(current.nodes, index, 1) }))}>
                        <ArrowDown aria-hidden="true" className="size-4" />
                      </IconButton>
                      <IconButton label={`Remove step ${index + 1}`} onClick={() => edit((current) => ({ ...current, nodes: removeNode(current.nodes, index) }))}>
                        <Trash2 aria-hidden="true" className="size-4" />
                      </IconButton>
                    </div>
                  </div>
                  <div className="mt-4 grid gap-4 md:grid-cols-[12rem_minmax(0,1fr)]">
                    <Field label={`Step ${index + 1} type`}>
                      {(id, describedBy) => (
                        <select id={id} aria-describedby={describedBy} value={node.kind} onChange={(event) => updateNode(index, { kind: event.target.value as NodeKind })} className={SELECT_CLASS}>
                          {NODE_KINDS.map((item) => (
                            <option key={item.kind} value={item.kind}>
                              {item.label}
                            </option>
                          ))}
                        </select>
                      )}
                    </Field>
                    <Field label={`Step ${index + 1} label`} error={attempted && !node.label.trim() ? 'Every step needs a label.' : undefined}>
                      {(id, describedBy, invalid) => (
                        <input
                          id={id}
                          value={node.label}
                          maxLength={LABEL_MAX_LENGTH}
                          aria-describedby={describedBy}
                          aria-invalid={invalid || undefined}
                          onChange={(event) => updateNode(index, { label: event.target.value })}
                          className={INPUT_CLASS}
                        />
                      )}
                    </Field>
                  </div>
                  <div className="mt-4">
                    <Field label={`Step ${index + 1} notes`} hint={definition?.description}>
                      {(id, describedBy) => (
                        <input id={id} value={node.detail ?? ''} maxLength={160} aria-describedby={describedBy} onChange={(event) => updateNode(index, { detail: event.target.value })} className={INPUT_CLASS} />
                      )}
                    </Field>
                  </div>
                </div>
              </li>
            )
          })}
        </ol>

        <div className="mt-5 flex flex-wrap items-end gap-3 border-t border-border pt-5">
          <Field label="Add a step">
            {(id, describedBy) => (
              <select id={id} aria-describedby={describedBy} value={nextKind} onChange={(event) => setNextKind(event.target.value as NodeKind)} className={`${SELECT_CLASS} min-w-44`}>
                {NODE_KINDS.map((item) => (
                  <option key={item.kind} value={item.kind}>
                    {item.label}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Button variant="secondary" onClick={() => edit((current) => ({ ...current, nodes: insertNode(current.nodes, createNode(nextKind), null) }))}>
            <Plus aria-hidden="true" className="size-4" />
            Add step
          </Button>
        </div>
      </Panel>

      <Panel title="Checks" description="Errors block saving. Warnings do not.">
        {issues.length === 0 ? (
          <StatusMessage tone="success">No issues found.</StatusMessage>
        ) : (
          <ul className="space-y-2">
            {issues.map((issue) => (
              <li key={issue.message} className={`text-sm ${issue.severity === 'error' ? 'text-danger' : 'text-warning'}`}>
                {issue.severity === 'error' ? 'Error: ' : 'Warning: '}
                {issue.message}
              </li>
            ))}
          </ul>
        )}
        {attempted && blocked && <p className="mt-3 text-sm text-danger">Fix the errors above before saving.</p>}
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
    </div>
  )
}

function IconButton({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-11 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-surface hover:text-foreground disabled:opacity-40"
    >
      {children}
    </button>
  )
}
