'use client'

import { useState } from 'react'
import type { FormEvent } from 'react'
import { victorData } from '@/lib/victor/services'
import { dueStatus, todayIso } from '@/lib/victor/dates'
import { PRIORITY_LABELS, TASK_STATUS_LABELS } from '@/lib/victor/category-labels'
import type { Priority, Task, TaskStatus } from '@/lib/victor/types'
import { KEYS, refresh, useTasks } from '@/lib/victor/use-victor-data'
import { Badge, Button, EmptyState, Field, FilterChip, INPUT_CLASS, LoadingText, Panel, SELECT_CLASS, SearchField, StatusMessage } from '../ui/primitives'

const TASK_STATUSES: TaskStatus[] = ['backlog', 'today', 'in_progress', 'done']
const PRIORITIES: Priority[] = ['high', 'medium', 'low']
const PRIORITY_TONE = { high: 'danger', medium: 'warning', low: 'neutral' } as const
const DUE_TONE = { overdue: 'danger', today: 'cyan', soon: 'warning', later: 'neutral', none: 'neutral' } as const

export function CommandTasks() {
  const { data: tasks } = useTasks()
  const [filter, setFilter] = useState<TaskStatus | 'all'>('all')
  const [query, setQuery] = useState('')
  const [error, setError] = useState<string | null>(null)

  if (!tasks) return <LoadingText>Loading tasks…</LoadingText>

  const today = todayIso()
  const normalisedQuery = query.trim().toLowerCase()
  const visible = tasks
    .filter((task) => filter === 'all' || task.status === filter)
    .filter((task) => !normalisedQuery || `${task.title} ${task.category}`.toLowerCase().includes(normalisedQuery))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))

  async function changeStatus(task: Task, status: TaskStatus) {
    setError(null)
    try {
      await victorData.saveTask({ ...task, status })
      await refresh(KEYS.tasks)
    } catch {
      setError('The status could not be changed. Try again.')
    }
  }

  async function removeTask(id: string) {
    if (!victorData.deleteTask) return
    setError(null)
    try {
      await victorData.deleteTask(id)
      await refresh(KEYS.tasks)
    } catch {
      setError('The task could not be deleted. Try again.')
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
      <NewTaskPanel onCreated={() => refresh(KEYS.tasks)} />

      <Panel title="All tasks" action={<span className="text-xs text-muted-foreground">{visible.length} shown</span>}>
        <div className="mb-4 space-y-3">
          <SearchField label="Search tasks" placeholder="Search tasks or categories" value={query} onChange={setQuery} />
          <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-2">
            <FilterChip pressed={filter === 'all'} onClick={() => setFilter('all')}>
              All
            </FilterChip>
            {TASK_STATUSES.map((status) => (
              <FilterChip key={status} pressed={filter === status} onClick={() => setFilter(status)}>
                {TASK_STATUS_LABELS[status]}
              </FilterChip>
            ))}
          </div>
        </div>
        {error && <StatusMessage tone="danger">{error}</StatusMessage>}

        {visible.length === 0 ? (
          <EmptyState>No tasks match these filters.</EmptyState>
        ) : (
          <ul className="divide-y divide-border">
            {visible.map((task) => {
              const due = dueStatus(task.dueDate, today)
              return (
                <li key={task.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className={`font-medium text-pretty ${task.status === 'done' ? 'text-muted-foreground line-through' : ''}`}>
                      {task.title}
                    </p>
                    {task.notes && <p className="mt-1 text-xs text-muted-foreground text-pretty">{task.notes}</p>}
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Badge tone={PRIORITY_TONE[task.priority]}>{PRIORITY_LABELS[task.priority]}</Badge>
                      <Badge tone={DUE_TONE[due.tone]}>{due.label}</Badge>
                      <Badge>{task.category}</Badge>
                      {task.recurrence !== 'none' && <Badge>Repeats {task.recurrence}</Badge>}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-end gap-2">
                    <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                      <span>Status for {task.title}</span>
                      <select
                        value={task.status}
                        onChange={(event) => changeStatus(task, event.target.value as TaskStatus)}
                        className={`${SELECT_CLASS} min-w-40 text-foreground`}
                      >
                        {TASK_STATUSES.map((status) => (
                          <option key={status} value={status}>
                            {TASK_STATUS_LABELS[status]}
                          </option>
                        ))}
                      </select>
                    </label>
                    {victorData.deleteTask && (
                      <Button
                        variant="ghost"
                        onClick={() => removeTask(task.id)}
                        aria-label={`Delete task ${task.title}`}
                      >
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
    </div>
  )
}

function NewTaskPanel({ onCreated }: { onCreated: () => void }) {
  const [title, setTitle] = useState('')
  const [priority, setPriority] = useState<Priority>('medium')
  const [dueDate, setDueDate] = useState(todayIso())
  const [category, setCategory] = useState('Personal')
  const [attempted, setAttempted] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const titleError = attempted && !title.trim() ? 'Give the task a title.' : undefined

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAttempted(true)
    if (!title.trim()) return
    setError(null)
    try {
      await victorData.createTask({ title: title.trim(), priority, dueDate, category: category.trim() || 'Personal' })
      setTitle('')
      setAttempted(false)
      onCreated()
    } catch {
      setError('The task could not be added. Try again.')
    }
  }

  return (
    <Panel title="Add a task">
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <Field label="Title" error={titleError}>
          {(id, describedBy, invalid) => (
            <input
              id={id}
              value={title}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              onChange={(event) => setTitle(event.target.value)}
              className={INPUT_CLASS}
              maxLength={160}
            />
          )}
        </Field>
        <Field label="Priority">
          {(id, describedBy) => (
            <select id={id} aria-describedby={describedBy} value={priority} onChange={(event) => setPriority(event.target.value as Priority)} className={SELECT_CLASS}>
              {PRIORITIES.map((value) => (
                <option key={value} value={value}>
                  {PRIORITY_LABELS[value]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Due date">
          {(id, describedBy) => (
            <input id={id} type="date" aria-describedby={describedBy} value={dueDate} onChange={(event) => setDueDate(event.target.value)} className={INPUT_CLASS} />
          )}
        </Field>
        <Field label="Category">
          {(id, describedBy) => (
            <input id={id} aria-describedby={describedBy} value={category} onChange={(event) => setCategory(event.target.value)} className={INPUT_CLASS} maxLength={40} />
          )}
        </Field>
        {error && <StatusMessage tone="danger">{error}</StatusMessage>}
        <div className="flex justify-end">
          <Button type="submit" variant="primary">
            Add task
          </Button>
        </div>
      </form>
    </Panel>
  )
}
