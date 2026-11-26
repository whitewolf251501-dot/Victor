'use client'

import { FormEvent, useMemo, useState } from 'react'
import { CalendarDays, Check, ChevronDown, Circle, Clock3, ListFilter, Plus, Search, Target } from 'lucide-react'
import { PageFrame, Panel, StatusPill } from '@/components/workspace-ui'

type Task = { id: number; title: string; project: string; due: string; priority: 'High' | 'Normal'; done: boolean }
const initialTasks: Task[] = [
  { id: 1, title: 'Finish workspace navigation', project: 'Victor dashboard', due: 'Today', priority: 'High', done: false },
  { id: 2, title: 'Review AI provider options', project: 'Setup', due: 'Today', priority: 'Normal', done: false },
  { id: 3, title: 'Organize project notes', project: 'Personal', due: 'Tomorrow', priority: 'Normal', done: false },
  { id: 4, title: 'Map first-run setup steps', project: 'Victor dashboard', due: 'Friday', priority: 'High', done: true },
]

export function TasksPage() {
  const [tasks, setTasks] = useState(initialTasks)
  const [filter, setFilter] = useState<'All' | 'Open' | 'Done'>('All')
  const [draft, setDraft] = useState('')
  const [highPriorityOnly, setHighPriorityOnly] = useState(false)
  const visibleTasks = useMemo(() => tasks.filter((task) => (filter === 'All' || (filter === 'Done' ? task.done : !task.done)) && (!highPriorityOnly || task.priority === 'High')), [tasks, filter, highPriorityOnly])
  const openCount = tasks.filter((task) => !task.done).length

  function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const title = draft.trim()
    if (!title) return
    setTasks((current) => [{ id: Date.now(), title, project: 'Personal', due: 'No due date', priority: 'Normal', done: false }, ...current])
    setDraft('')
  }

  function toggleTask(id: number) {
    setTasks((current) => current.map((task) => task.id === id ? { ...task, done: !task.done } : task))
  }

  return (
    <PageFrame eyebrow="EXECUTION" title="Tasks" description="Keep the next steps visible and the important work moving." actions={<StatusPill tone="blue">{openCount} OPEN</StatusPill>}>
      <div className="task-overview-grid"><article><span><Target size={16} /></span><div><small>OPEN</small><strong>{openCount}</strong></div></article><article><span><Clock3 size={16} /></span><div><small>IN PROGRESS</small><strong>1</strong></div></article><article><span><Check size={16} /></span><div><small>COMPLETED</small><strong>{tasks.filter((task) => task.done).length}</strong></div></article></div>
      <Panel className="tasks-panel" eyebrow="YOUR WORK QUEUE" title="Task list" action={<button className="select-button" type="button" aria-pressed={highPriorityOnly} onClick={() => setHighPriorityOnly((value) => !value)}><ListFilter size={14} /> {highPriorityOnly ? 'High priority' : 'All priorities'} <ChevronDown size={14} /></button>}>
        <form className="add-task-form" onSubmit={addTask}><label className="task-input-wrap"><Plus size={16} /><input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Add a task..." aria-label="New task title" /></label><button className="primary-button" type="submit">Add task</button></form>
        <div className="filter-tabs" role="group" aria-label="Filter tasks">{(['All', 'Open', 'Done'] as const).map((item) => <button key={item} type="button" aria-pressed={filter === item} className={filter === item ? 'selected' : ''} onClick={() => setFilter(item)}>{item}<span>{item === 'All' ? tasks.length : item === 'Open' ? openCount : tasks.length - openCount}</span></button>)}</div>
        <div className="task-list">{visibleTasks.map((task) => <article className={`task-row ${task.done ? 'is-done' : ''}`} key={task.id}><button className="task-check" type="button" aria-label={`${task.done ? 'Reopen' : 'Complete'} ${task.title}`} aria-pressed={task.done} onClick={() => toggleTask(task.id)}>{task.done ? <Check size={13} /> : <Circle size={15} />}</button><div className="task-row-main"><strong>{task.title}</strong><span>{task.project}</span></div><span className="task-priority"><i className={task.priority === 'High' ? 'priority-high' : 'priority-normal'} />{task.priority}</span><span className="task-due"><CalendarDays size={13} />{task.due}</span></article>)}{visibleTasks.length === 0 && <div className="task-empty"><Search size={18} /> Nothing in this view yet.</div>}</div>
      </Panel>
      <div className="preview-footnote">Changes are temporary and reset when you leave this page.</div>
    </PageFrame>
  )
}
