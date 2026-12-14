'use client'

import { useState } from 'react'
import { victorData } from '@/lib/victor/services'
import { dueStatus, todayIso } from '@/lib/victor/dates'
import type { Task } from '@/lib/victor/types'
import { KEYS, refresh, useSchedule, useTasks } from '@/lib/victor/use-victor-data'
import { Badge, Button, EmptyState, LoadingText, Panel, StatusMessage } from '../ui/primitives'
import { PRIORITY_LABELS } from '@/lib/victor/category-labels'

const PRIORITY_TONE = { high: 'danger', medium: 'warning', low: 'neutral' } as const

export function CommandMyDay() {
  const { data: tasks } = useTasks()
  const { data: schedule } = useSchedule()
  const [error, setError] = useState<string | null>(null)

  if (!tasks || !schedule) return <LoadingText>Loading your day…</LoadingText>

  const today = todayIso()
  const focus = tasks.filter(
    (task) =>
      task.status !== 'done' &&
      (task.status === 'today' || task.status === 'in_progress' || dueStatus(task.dueDate, today).tone === 'today'),
  )
  const completedToday = tasks.filter((task) => task.status === 'done' && task.dueDate === today).length
  const planned = focus.length + completedToday
  const progress = planned === 0 ? 0 : Math.round((completedToday / planned) * 100)

  async function update(task: Task, changes: Partial<Task>) {
    setError(null)
    try {
      await victorData.saveTask({ ...task, ...changes })
      await refresh(KEYS.tasks)
    } catch {
      setError('That change could not be saved. Try again.')
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <Panel title="Today's focus" description={`${completedToday} of ${planned} planned items complete`}>
        <div
          role="progressbar"
          aria-label="Today's progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
          className="mb-5 h-2 overflow-hidden rounded-full bg-surface-2"
        >
          <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${progress}%` }} />
        </div>
        {error && <StatusMessage tone="danger">{error}</StatusMessage>}
        {focus.length === 0 ? (
          <EmptyState>Nothing is queued for today. Add something from Tasks, or enjoy the space.</EmptyState>
        ) : (
          <ul className="space-y-3">
            {focus.map((task) => {
              const due = dueStatus(task.dueDate, today)
              const inProgress = task.status === 'in_progress'
              return (
                <li key={task.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface-2/60 p-4">
                  <label className="flex min-w-0 flex-1 items-start gap-3">
                    <input
                      type="checkbox"
                      checked={false}
                      onChange={() => update(task, { status: 'done' })}
                      aria-label={`Mark complete: ${task.title}`}
                      className="mt-1 size-5 shrink-0 accent-primary"
                    />
                    <span className="min-w-0">
                      <span className="block font-medium text-pretty">{task.title}</span>
                      <span className="mt-1 flex flex-wrap gap-2">
                        <Badge tone={PRIORITY_TONE[task.priority]}>{PRIORITY_LABELS[task.priority]} priority</Badge>
                        <Badge tone={due.tone === 'overdue' ? 'danger' : 'neutral'}>{due.label}</Badge>
                      </span>
                    </span>
                  </label>
                  <Button
                    onClick={() => update(task, { status: inProgress ? 'today' : 'in_progress' })}
                    aria-pressed={inProgress}
                  >
                    {inProgress ? 'Pause' : 'Start'}
                  </Button>
                </li>
              )
            })}
          </ul>
        )}
      </Panel>

      <Panel title="Schedule" description="Events and reminders synced from Victor tasks.">
        {schedule.length === 0 ? (
          <EmptyState>No schedule items.</EmptyState>
        ) : (
          <ol className="relative space-y-4 border-l border-border pl-5">
            {schedule.map((item) => (
              <li key={item.id} className="relative">
                <span aria-hidden="true" className="absolute -left-[1.6rem] top-1.5 size-2.5 rounded-full bg-primary" />
                <p className="font-mono text-xs text-primary">
                  {item.time} · {item.durationMinutes} min
                </p>
                <p className="mt-0.5 text-sm leading-relaxed text-pretty">{item.title}</p>
              </li>
            ))}
          </ol>
        )}
      </Panel>
    </div>
  )
}
