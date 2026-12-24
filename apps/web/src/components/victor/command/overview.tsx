'use client'

import { useEffect, useState } from 'react'
import { victorData } from '@/lib/victor/services'
import { dueStatus, formatDisplayStamp, todayIso } from '@/lib/victor/dates'
import {
  KEYS,
  refresh,
  useApprovals,
  useConversations,
  useDelegationEvents,
  useSchedule,
  useTasks,
} from '@/lib/victor/use-victor-data'
import { useOpenModule } from '../shell/navigation'
import { Badge, Button, EmptyState, LoadingText, Panel, StatTile, StatusMessage } from '../ui/primitives'

interface ProactiveSuggestion {
  id: string
  title: string
  detail: string
  priority?: 'low' | 'medium' | 'high'
  category?: string
}

const RISK_TONE = { low: 'success', medium: 'warning', high: 'danger' } as const

export function CommandOverview() {
  const openModule = useOpenModule()
  const { data: tasks } = useTasks()
  const { data: schedule } = useSchedule()
  const { data: approvals } = useApprovals()
  const { data: conversations } = useConversations()
  const { data: delegation } = useDelegationEvents()
  const [actionError, setActionError] = useState<string | null>(null)
  const [suggestions, setSuggestions] = useState<ProactiveSuggestion[]>([])
  const [providerReady, setProviderReady] = useState<boolean | null>(null)
  const [providerLabel, setProviderLabel] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    Promise.all([
      fetch('/api/victor/proactive', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch('/api/settings/active-provider', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([proactiveData, providerData]) => {
      if (!active) return
      if (Array.isArray(proactiveData?.suggestions)) {
        setSuggestions(proactiveData.suggestions)
      }
      if (providerData) {
        setProviderReady(Boolean(providerData.hasKey))
        setProviderLabel(providerData.provider ? `${providerData.provider} · ${providerData.model ?? ''}` : null)
      }
    })
    return () => {
      active = false
    }
  }, [])

  if (!tasks || !schedule || !approvals || !conversations || !delegation) {
    return <LoadingText>Gathering your overview…</LoadingText>
  }

  const today = todayIso()
  const openTasks = tasks.filter((task) => task.status !== 'done')
  const dueToday = openTasks.filter((task) => {
    const { tone } = dueStatus(task.dueDate, today)
    return tone === 'today' || tone === 'overdue'
  })
  const pending = approvals.filter((approval) => approval.status === 'pending')
  const latestConversation = conversations[0]
  const recentDelegation = delegation.slice(-2).reverse()

  async function decide(id: string, decision: 'approved' | 'declined') {
    setActionError(null)
    try {
      await victorData.resolveApproval(id, decision)
      await refresh(KEYS.approvals)
    } catch {
      setActionError('That decision could not be recorded. Try again.')
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Due today" value={dueToday.length} hint="Includes overdue" tone={dueToday.length ? 'warning' : 'neutral'} />
        <StatTile label="Awaiting you" value={pending.length} hint="Approvals" tone={pending.length ? 'cyan' : 'neutral'} />
        <StatTile label="On schedule" value={schedule.length} hint="Items today" />
        <StatTile label="Open tasks" value={openTasks.length} hint={`${tasks.length - openTasks.length} completed`} />
      </div>

      <Panel
        title="Victor Proactive Briefing"
        description={providerReady ? `Live intelligence active (${providerLabel})` : 'Proactive suggestions from your tasks, schedule, and system state.'}
        action={
          <div className="flex flex-wrap gap-2">
            {providerReady === false && (
              <Button variant="primary" onClick={() => openModule('integrations')}>
                Connect AI Key
              </Button>
            )}
            <Button variant="secondary" onClick={() => openModule('chat')}>
              Ask Victor
            </Button>
          </div>
        }
      >
        {providerReady === false && (
          <div className="mb-4">
            <StatusMessage tone="warning">
              No active AI provider key is configured yet. Open Integrations to connect Groq, Gemini, or OpenAI.
            </StatusMessage>
          </div>
        )}
        {suggestions.length === 0 ? (
          <EmptyState>All clear right now. Victor will surface overdue items, focus nudges, and daily digests here.</EmptyState>
        ) : (
          <ul className="divide-y divide-border">
            {suggestions.slice(0, 4).map((item) => (
              <li key={item.id} className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-pretty">{item.title}</p>
                  <p className="text-xs text-muted-foreground text-pretty">{item.detail}</p>
                </div>
                {item.priority && (
                  <Badge tone={item.priority === 'high' ? 'danger' : item.priority === 'medium' ? 'warning' : 'cyan'}>
                    {item.priority}
                  </Badge>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel title="Needs your attention" description="Victor does not act on these until you decide.">
          {actionError && <StatusMessage tone="danger">{actionError}</StatusMessage>}
          {pending.length === 0 ? (
            <EmptyState>Nothing is waiting for your approval.</EmptyState>
          ) : (
            <ul className="space-y-3">
              {pending.map((approval) => (
                <li key={approval.id} className="rounded-xl border border-border bg-surface-2/60 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-pretty">{approval.title}</p>
                      <p className="mt-1 text-xs text-muted-foreground">Requested by {approval.requestedBy}</p>
                    </div>
                    <Badge tone={RISK_TONE[approval.risk]}>{approval.risk} risk</Badge>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground text-pretty">{approval.detail}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button variant="primary" aria-label={`Approve: ${approval.title}`} onClick={() => decide(approval.id, 'approved')}>
                      Approve
                    </Button>
                    <Button aria-label={`Decline: ${approval.title}`} onClick={() => decide(approval.id, 'declined')}>
                      Decline
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Due today"
          action={
            <Button variant="ghost" onClick={() => openModule('tasks')}>
              All tasks
            </Button>
          }
        >
          {dueToday.length === 0 ? (
            <EmptyState>No tasks are due today.</EmptyState>
          ) : (
            <ul className="divide-y divide-border">
              {dueToday.slice(0, 5).map((task) => {
                const status = dueStatus(task.dueDate, today)
                return (
                  <li key={task.id} className="flex items-center justify-between gap-3 py-3">
                    <span className="min-w-0 text-sm text-pretty">{task.title}</span>
                    <Badge tone={status.tone === 'overdue' ? 'danger' : 'cyan'}>{status.label}</Badge>
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Next on your schedule">
          {schedule.length === 0 ? (
            <EmptyState>Nothing scheduled today.</EmptyState>
          ) : (
            <ol className="space-y-3">
              {schedule.slice(0, 4).map((item) => (
                <li key={item.id} className="flex gap-3">
                  <time className="w-12 shrink-0 font-mono text-sm text-primary">{item.time}</time>
                  <span className="min-w-0 text-sm leading-relaxed text-pretty">{item.title}</span>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <Panel
          title="Recent conversation"
          action={
            <Button variant="ghost" onClick={() => openModule('chat')}>
              Open chat
            </Button>
          }
        >
          {latestConversation ? (
            <div className="space-y-1">
              <p className="font-medium text-pretty">{latestConversation.title}</p>
              <p className="text-sm text-muted-foreground text-pretty">{latestConversation.preview}</p>
              <p className="pt-1 text-xs text-muted-foreground">{formatDisplayStamp(latestConversation.updatedAt)}</p>
            </div>
          ) : (
            <EmptyState>No conversations yet.</EmptyState>
          )}
        </Panel>

        <Panel title="Delegation activity">
          {recentDelegation.length === 0 ? (
            <EmptyState>No delegation activity.</EmptyState>
          ) : (
            <ul className="space-y-3">
              {recentDelegation.map((event) => (
                <li key={event.id} className="text-sm leading-relaxed text-muted-foreground text-pretty">
                  {event.summary}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  )
}
