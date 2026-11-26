'use client'

import { useMemo, useState } from 'react'
import { ArrowUpRight, Cable, Check, Cloud, Code2, Globe2, Search, ShieldCheck, Smartphone, Wrench } from 'lucide-react'
import { PageFrame, Panel, StatusPill } from '@/components/workspace-ui'

type Capability = { id: string; name: string; category: string; target: string; description: string; icon: typeof Globe2; status: 'Available' | 'Not connected' }
const capabilities: Capability[] = [
  { id: 'web-search', name: 'Web search', category: 'Knowledge', target: 'Connected service', description: 'Find current information across public sources.', icon: Globe2, status: 'Not connected' },
  { id: 'file-reader', name: 'File reader', category: 'Knowledge', target: 'Local preview', description: 'Extract context from documents you choose to share.', icon: Code2, status: 'Available' },
  { id: 'task-planner', name: 'Task planner', category: 'Productivity', target: 'Victor core', description: 'Break a goal into clear, trackable steps.', icon: Check, status: 'Available' },
  { id: 'device-control', name: 'Device control', category: 'Devices', target: 'Local device', description: 'Use authorized device capabilities when available.', icon: Smartphone, status: 'Not connected' },
  { id: 'cloud-storage', name: 'Cloud storage', category: 'Integrations', target: 'Connected service', description: 'Access files from an approved storage provider.', icon: Cloud, status: 'Not connected' },
  { id: 'policy-check', name: 'Permission checks', category: 'Security', target: 'Victor core', description: 'Review the approval level before an action proceeds.', icon: ShieldCheck, status: 'Available' },
]
const filters = ['All tools', 'Knowledge', 'Productivity', 'Devices', 'Integrations', 'Security']

export function ToolsPage() {
  const [filter, setFilter] = useState('All tools')
  const [query, setQuery] = useState('')
  const visible = useMemo(() => capabilities.filter((tool) => (filter === 'All tools' || tool.category === filter) && `${tool.name} ${tool.description}`.toLowerCase().includes(query.toLowerCase().trim())), [filter, query])

  return (
    <PageFrame eyebrow="CAPABILITY FABRIC" title="Tools" description="See what Victor can use, where it runs, and what still needs a connection." actions={<StatusPill tone="warn">3 NOT CONNECTED</StatusPill>}>
      <div className="tools-overview"><div><span className="tools-overview-icon"><Wrench size={17} /></span><div><strong>6 capabilities</strong><small>Grouped by purpose and execution target</small></div></div><button className="secondary-button" type="button"><Cable size={15} /> Manage integrations <ArrowUpRight size={13} /></button></div>
      <Panel className="tools-panel" eyebrow="REGISTERED CAPABILITIES" title="Tool catalog" action={<label className="tool-search"><Search size={14} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a tool" aria-label="Find a tool" /></label>}>
        <div className="tool-filter-row" role="group" aria-label="Filter tools">{filters.map((item) => <button key={item} type="button" aria-pressed={filter === item} className={filter === item ? 'selected' : ''} onClick={() => setFilter(item)}>{item}</button>)}</div>
        <div className="capability-grid">{visible.map(({ id, name, category, target, description, icon: Icon, status }) => <article className="capability-card" key={id}><div className="capability-card-top"><span className="capability-icon"><Icon size={17} /></span><StatusPill tone={status === 'Available' ? 'good' : 'neutral'}>{status.toUpperCase()}</StatusPill></div><h3>{name}</h3><p>{description}</p><div className="capability-card-foot"><span>{category}</span><span>{target}</span></div></article>)}</div>
        {visible.length === 0 && <div className="tool-empty">No capabilities match this filter.</div>}
      </Panel>
      <div className="preview-footnote">Catalog entries describe the product direction; live tools and integrations are not connected.</div>
    </PageFrame>
  )
}
