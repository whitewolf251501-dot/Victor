'use client'

import { useState } from 'react'
import type { FormEvent } from 'react'
import { victorData } from '@/lib/victor/services'
import { formatDisplayDate } from '@/lib/victor/dates'
import { MEMORY_CATEGORY_LABELS } from '@/lib/victor/category-labels'
import type { MemoryCategory, MemoryEntry } from '@/lib/victor/types'
import { KEYS, refresh, useMemories } from '@/lib/victor/use-victor-data'
import { Badge, Button, EmptyState, Field, FilterChip, INPUT_CLASS, LoadingText, Panel, SELECT_CLASS, StatusMessage, TEXTAREA_CLASS, Toggle } from '../ui/primitives'

const CATEGORIES = Object.keys(MEMORY_CATEGORY_LABELS) as MemoryCategory[]

export function CommandMemory() {
  const { data: memories } = useMemories()
  const [category, setCategory] = useState<MemoryCategory | 'all'>('all')
  const [showArchived, setShowArchived] = useState(false)
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null)
  const [consolidating, setConsolidating] = useState(false)
  const [consolidateNote, setConsolidateNote] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function runConsolidation() {
    setConsolidating(true)
    setConsolidateNote(null)
    setError(null)
    try {
      const res = await fetch('/api/victor/memories/consolidate', { method: 'POST' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Consolidation failed.')
      setConsolidateNote(data.summary || `Consolidated memories (${data.merged ?? data.processed ?? 0} updated).`)
      await refresh(KEYS.memories)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Memory consolidation failed.')
    } finally {
      setConsolidating(false)
    }
  }

  if (!memories) return <LoadingText>Loading memory…</LoadingText>

  const proposed = memories.filter((entry) => entry.status === 'proposed' && !entry.archived)
  const visible = memories
    .filter((entry) => showArchived || !entry.archived)
    .filter((entry) => category === 'all' || entry.category === category)

  async function save(entry: MemoryEntry, changes: Partial<MemoryEntry>, failure: string) {
    setError(null)
    try {
      await victorData.saveMemory({ ...entry, ...changes, updatedAt: new Date().toISOString() })
      await refresh(KEYS.memories)
    } catch {
      setError(failure)
    }
  }

  async function remove(id: string) {
    setError(null)
    try {
      await victorData.deleteMemory(id)
      setConfirmingDeleteId(null)
      await refresh(KEYS.memories)
    } catch {
      setError('That memory could not be deleted. It is still stored.')
    }
  }

  return (
    <div className="space-y-6">
      {proposed.length > 0 && (
        <Panel title={`Proposed for your review (${proposed.length})`} description="Victor suggests these memories. Review their source below.">
          <ul className="divide-y divide-border">
            {proposed.map((item) => (
              <li key={item.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <p className="text-sm font-medium text-foreground">{item.title}</p>
                  {item.body && <p className="text-xs text-muted-foreground">{item.body}</p>}
                  <p className="text-xs text-subtle">
                    Source: {item.source} · {MEMORY_CATEGORY_LABELS[item.category]}
                  </p>
                </div>
                <Badge tone="warning">Unconfirmed</Badge>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
        <Panel title="Memory" description="Everything Victor retains about you, with its source. Archive keeps an entry out of answers without deleting it.">
          <div className="mb-4 space-y-4">
            <div role="group" aria-label="Filter by category" className="flex flex-wrap gap-2">
              <FilterChip pressed={category === 'all'} onClick={() => setCategory('all')}>
                All
              </FilterChip>
              {CATEGORIES.map((value) => (
                <FilterChip key={value} pressed={category === value} onClick={() => setCategory(value)}>
                  {MEMORY_CATEGORY_LABELS[value]}
                </FilterChip>
              ))}
            </div>
            <Toggle label="Show archived" description="Archived memories are hidden from Victor's answers." checked={showArchived} onChange={setShowArchived} />
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="ghost" onClick={() => void runConsolidation()} disabled={consolidating}>
                {consolidating ? 'Consolidating…' : 'Consolidate duplicate memories'}
              </Button>
              {consolidateNote && <StatusMessage tone="success">{consolidateNote}</StatusMessage>}
            </div>
          </div>
          {error && <StatusMessage tone="danger">{error}</StatusMessage>}

          {visible.length === 0 ? (
            <EmptyState>No memories match these filters.</EmptyState>
          ) : (
            <ul className="space-y-3">
              {visible.map((entry) => {
                const confirming = confirmingDeleteId === entry.id
                return (
                  <li key={entry.id} className={`rounded-xl border border-border bg-surface-2/60 p-4 ${entry.archived ? 'opacity-70' : ''}`}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="font-medium text-pretty">{entry.title}</p>
                      <div className="flex flex-wrap gap-2">
                        <Badge tone={entry.status === 'proposed' ? 'violet' : 'success'}>{entry.status === 'proposed' ? 'Proposed' : 'Confirmed'}</Badge>
                        {entry.archived && <Badge>Archived</Badge>}
                      </div>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground text-pretty">{entry.body}</p>
                    <p className="mt-2 text-xs text-subtle">
                      {MEMORY_CATEGORY_LABELS[entry.category]} · {entry.source} · Updated {formatDisplayDate(entry.updatedAt)}
                    </p>
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      {entry.status === 'proposed' && (
                        <>
                          <Button variant="primary" onClick={() => save(entry, { status: 'confirmed' }, 'Could not confirm this memory.')}>
                            Confirm
                          </Button>
                          <Button onClick={() => setConfirmingDeleteId(entry.id)}>Decline</Button>
                        </>
                      )}
                      <Button
                        variant="ghost"
                        onClick={() => save(entry, { archived: !entry.archived }, 'Could not change archive state.')}
                      >
                        {entry.archived ? 'Restore' : 'Archive'}
                      </Button>
                      {confirming ? (
                        <>
                          <Button variant="danger" onClick={() => remove(entry.id)}>
                            Delete permanently
                          </Button>
                          <Button variant="ghost" onClick={() => setConfirmingDeleteId(null)}>
                            Keep it
                          </Button>
                        </>
                      ) : (
                        <Button variant="ghost" onClick={() => setConfirmingDeleteId(entry.id)} aria-label={`Delete memory: ${entry.title}`}>
                          Delete
                        </Button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>

        <AddMemoryPanel />
      </div>
    </div>
  )
}

function AddMemoryPanel() {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [category, setCategory] = useState<MemoryCategory>('personal_context')
  const [attempted, setAttempted] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const titleError = attempted && !title.trim() ? 'Add a short title.' : undefined

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAttempted(true)
    if (!title.trim()) return
    const now = new Date().toISOString()
    const entry: MemoryEntry = {
      id: `mem-${Date.now().toString(36)}`,
      category,
      title: title.trim(),
      body: body.trim(),
      source: 'Entered manually',
      status: 'confirmed',
      createdAt: now,
      updatedAt: now,
      archived: false,
    }
    setError(null)
    try {
      await victorData.saveMemory(entry)
      setTitle('')
      setBody('')
      setAttempted(false)
      await refresh(KEYS.memories)
    } catch {
      setError('The memory could not be saved. Try again.')
    }
  }

  return (
    <Panel title="Add a memory" description="Entries you add are confirmed immediately.">
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <Field label="Title" error={titleError}>
          {(id, describedBy, invalid) => (
            <input id={id} value={title} maxLength={120} aria-describedby={describedBy} aria-invalid={invalid || undefined} onChange={(event) => setTitle(event.target.value)} className={INPUT_CLASS} />
          )}
        </Field>
        <Field label="Details">
          {(id, describedBy) => (
            <textarea id={id} value={body} rows={3} maxLength={600} aria-describedby={describedBy} onChange={(event) => setBody(event.target.value)} className={TEXTAREA_CLASS} />
          )}
        </Field>
        <Field label="Category">
          {(id, describedBy) => (
            <select id={id} value={category} aria-describedby={describedBy} onChange={(event) => setCategory(event.target.value as MemoryCategory)} className={SELECT_CLASS}>
              {CATEGORIES.map((value) => (
                <option key={value} value={value}>
                  {MEMORY_CATEGORY_LABELS[value]}
                </option>
              ))}
            </select>
          )}
        </Field>
        {error && <StatusMessage tone="danger">{error}</StatusMessage>}
        <div className="flex justify-end">
          <Button type="submit" variant="primary">
            Save memory
          </Button>
        </div>
      </form>
    </Panel>
  )
}
