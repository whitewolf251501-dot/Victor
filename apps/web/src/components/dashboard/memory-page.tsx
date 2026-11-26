'use client'

import { FormEvent, useMemo, useState } from 'react'
import { Brain, BriefcaseBusiness, Heart, Lightbulb, Plus, Search, Sparkles, UserRound } from 'lucide-react'
import { EmptyState, PageFrame, Panel, StatusPill } from '@/components/workspace-ui'

type Memory = { id: number; category: string; text: string; updated: string }
const initialMemories: Memory[] = [
  { id: 1, category: 'Preferences', text: 'Prefers thoughtful answers that get straight to the point.', updated: 'Updated recently' },
  { id: 2, category: 'Preferences', text: 'Likes a dark, calm workspace with clear visual hierarchy.', updated: 'Added yesterday' },
  { id: 3, category: 'Work', text: 'Building Victor as one personal intelligence across devices.', updated: 'Added this week' },
  { id: 4, category: 'Projects', text: 'The dashboard is the main web control center for Victor.', updated: 'Added this week' },
]
const categories = ['All memories', 'Preferences', 'Work', 'Projects']
const categoryIcon = (category: string) => category === 'Preferences' ? Heart : category === 'Work' ? BriefcaseBusiness : category === 'Projects' ? Lightbulb : Brain

export function MemoryPage() {
  const [memories, setMemories] = useState(initialMemories)
  const [category, setCategory] = useState('All memories')
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState('')
  const filtered = useMemo(() => memories.filter((memory) => (category === 'All memories' || memory.category === category) && memory.text.toLowerCase().includes(query.toLowerCase().trim())), [category, memories, query])

  function addMemory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = draft.trim()
    if (!text) return
    setMemories((current) => [{ id: Date.now(), category: 'Preferences', text, updated: 'Just added' }, ...current])
    setDraft('')
    setCategory('All memories')
  }

  return (
    <PageFrame eyebrow="CONTINUITY" title="Memory" description="A transparent view of the context that helps Victor stay consistent." actions={<StatusPill tone="blue">PREVIEW DATA</StatusPill>}>
      <div className="memory-overview"><div><span className="memory-overview-icon"><Brain size={19} /></span><div><strong>{memories.length} memories</strong><small>Organized by type · editable in this preview</small></div></div><div className="memory-privacy"><Sparkles size={14} /> Your memory should stay yours.</div></div>
      <form className="memory-add-form" onSubmit={addMemory}><label><Plus size={16} /><input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Add something for Victor to remember..." aria-label="New memory" /></label><button className="primary-button" type="submit">Save memory</button></form>
      <div className="memory-layout">
        <aside className="memory-categories" aria-label="Memory categories">{categories.map((item) => { const Icon = item === 'All memories' ? Brain : categoryIcon(item); const count = item === 'All memories' ? memories.length : memories.filter((memory) => memory.category === item).length; return <button key={item} type="button" aria-pressed={category === item} className={category === item ? 'selected' : ''} onClick={() => setCategory(item)}><Icon size={15} /><span>{item}</span><small>{count}</small></button> })}</aside>
        <Panel className="memory-list-panel" eyebrow="SAVED CONTEXT" title="Your memories" action={<label className="memory-search"><Search size={14} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter memories" aria-label="Filter memories" /></label>}>
          <div className="memory-list">{filtered.map((memory) => { const Icon = categoryIcon(memory.category); return <article className="memory-item" key={memory.id}><span className="memory-item-icon"><Icon size={16} /></span><div><span className="memory-category-label">{memory.category.toUpperCase()}</span><p>{memory.text}</p><small>{memory.updated}</small></div><button className="quiet-button" type="button" onClick={() => setMemories((current) => current.filter((item) => item.id !== memory.id))} aria-label={`Remove memory: ${memory.text}`}>Remove</button></article> })}{filtered.length === 0 && <EmptyState icon={UserRound} title="No matching memories" description="Try another search or add a new note." />}</div>
        </Panel>
      </div>
      <div className="preview-footnote">Memory edits are temporary and reset when you leave this page. Persistent memory is not connected.</div>
    </PageFrame>
  )
}
