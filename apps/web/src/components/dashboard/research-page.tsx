'use client'

import { FormEvent, useState } from 'react'
import { ArrowUpRight, BookOpen, Clock3, Globe2, Search, Sparkles } from 'lucide-react'
import { PageFrame, Panel, StatusPill } from '@/components/workspace-ui'

const sampleResults = [
  { title: 'A practical guide to building personal AI systems', source: 'FIELD NOTES · 8 MIN READ', summary: 'A product-oriented overview of persistent context, reliable tool use, and interfaces that adapt to their devices.' },
  { title: 'Designing memory with transparency and control', source: 'RESEARCH BRIEF · 6 MIN READ', summary: 'Useful patterns for reviewing, correcting, and removing the information an assistant keeps over time.' },
  { title: 'From assistant UI to ambient computing', source: 'PRODUCT REVIEW · 11 MIN READ', summary: 'How device-aware experiences can support a continuous assistant without making every interaction feel like an app.' },
]

export function ResearchPage() {
  const [query, setQuery] = useState('')
  const [searched, setSearched] = useState(false)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (query.trim()) setSearched(true)
  }

  return (
    <PageFrame eyebrow="KNOWLEDGE SYSTEM" title="Research" description="Turn a question into a clear, organized reading trail." actions={<StatusPill>SEARCH PREVIEW</StatusPill>}>
      <section className="research-hero"><span className="research-hero-icon"><Search size={20} /></span><h2>What are you looking into?</h2><p>Search the web, notes, and connected knowledge sources.</p><form className="research-search" onSubmit={submit}><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Ask a question or enter a topic..." aria-label="Research query" /><button className="primary-button" type="submit">Search</button></form><div className="research-source-row"><span><Globe2 size={13} /> Web</span><span><BookOpen size={13} /> Your files</span><span><Sparkles size={13} /> Saved knowledge</span></div></section>
      <div className="research-grid">
        <Panel className="research-results-panel" eyebrow={searched ? 'PREVIEW RESULTS' : 'SUGGESTED READING'} title={searched ? `Results for “${query.trim()}”` : 'Explore a topic'} action={searched && <StatusPill tone="warn">SAMPLE RESULTS</StatusPill>}>
          <div className="research-result-list">{sampleResults.map((result, index) => <article className="research-result" key={result.title}><span className="result-index">0{index + 1}</span><div><small>{result.source}</small><h3>{result.title}</h3><p>{result.summary}</p><span className="text-button research-source-label">Source unavailable in preview <ArrowUpRight size={13} /></span></div></article>)}</div>
        </Panel>
        <Panel eyebrow="YOUR HISTORY" title="Recent research"><div className="research-history"><button onClick={() => { setQuery('Personal AI interfaces'); setSearched(true) }}><Clock3 size={14} /><span>Personal AI interfaces</span><small>Yesterday</small></button><button onClick={() => { setQuery('Memory design patterns'); setSearched(true) }}><Clock3 size={14} /><span>Memory design patterns</span><small>Nov 21</small></button><button onClick={() => { setQuery('Ambient computing'); setSearched(true) }}><Clock3 size={14} /><span>Ambient computing</span><small>Nov 19</small></button></div><div className="research-note">Search is a visual prototype. No web or file search is connected.</div></Panel>
      </div>
    </PageFrame>
  )
}
