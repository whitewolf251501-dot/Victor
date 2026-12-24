'use client'

import { useState } from 'react'
import type { FormEvent } from 'react'
import { victorData } from '@/lib/victor/services'
import { formatDisplayDate } from '@/lib/victor/dates'
import { KNOWLEDGE_CATEGORY_LABELS } from '@/lib/victor/category-labels'
import type { KnowledgeCategory } from '@/lib/victor/types'
import { KEYS, refresh, useKnowledge } from '@/lib/victor/use-victor-data'
import { Badge, Button, EmptyState, Field, FilterChip, INPUT_CLASS, LoadingText, Panel, SearchField, SELECT_CLASS, StatusMessage, TEXTAREA_CLASS } from '../ui/primitives'
import { FileImportCard } from '../ui/file-import-card'

const CATEGORIES = Object.keys(KNOWLEDGE_CATEGORY_LABELS) as KnowledgeCategory[]

export function CommandKnowledge() {
  const { data: documents } = useKnowledge()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<KnowledgeCategory | 'all'>('all')

  if (!documents) return <LoadingText>Loading library…</LoadingText>

  const normalisedQuery = query.trim().toLowerCase()
  const visible = documents
    .filter((doc) => category === 'all' || doc.category === category)
    .filter((doc) => !normalisedQuery || `${doc.title} ${doc.summary} ${doc.source}`.toLowerCase().includes(normalisedQuery))

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
      <Panel title="Library" description="Documents indexed in Victor HybridRetriever (/api/victor/knowledge).">
        <div className="mb-4 space-y-3">
          <SearchField label="Search library" placeholder="Search titles, summaries or sources" value={query} onChange={setQuery} />
          <div role="group" aria-label="Filter by category" className="flex flex-wrap gap-2">
            <FilterChip pressed={category === 'all'} onClick={() => setCategory('all')}>
              All
            </FilterChip>
            {CATEGORIES.map((value) => (
              <FilterChip key={value} pressed={category === value} onClick={() => setCategory(value)}>
                {KNOWLEDGE_CATEGORY_LABELS[value]}
              </FilterChip>
            ))}
          </div>
        </div>
        {visible.length === 0 ? (
          <EmptyState>No documents match this search.</EmptyState>
        ) : (
          <ul className="space-y-3">
            {visible.map((doc) => (
              <li key={doc.id} className="rounded-xl border border-border bg-surface-2/60 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-medium text-pretty">{doc.title}</p>
                  <Badge tone={doc.status === 'sample_indexed' ? 'cyan' : 'neutral'}>
                    {doc.status === 'sample_indexed' ? 'Indexed' : 'Not processed'}
                  </Badge>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground text-pretty">{doc.summary}</p>
                <p className="mt-2 text-xs text-subtle">
                  {KNOWLEDGE_CATEGORY_LABELS[doc.category]} · {doc.source} · Added {formatDisplayDate(doc.addedAt)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <div className="space-y-6">
        <FileImportCard
          title="Upload File or .zip"
          description="Drop in .md, .txt, .docx, .xlsx, .csv, or a .zip bundle to index into RAG."
          defaultTarget="knowledge"
        />
        <AddDocumentPanel />
      </div>
    </div>
  )
}

function AddDocumentPanel() {
  const [title, setTitle] = useState('')
  const [source, setSource] = useState('')
  const [summary, setSummary] = useState('')
  const [category, setCategory] = useState<KnowledgeCategory>('notes')
  const [attempted, setAttempted] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const titleError = attempted && !title.trim() ? 'Give the document a title.' : undefined

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAttempted(true)
    if (!title.trim()) return
    setError(null)
    try {
      await victorData.addKnowledge({ title: title.trim(), category, source: source.trim() || 'Entered manually', summary: summary.trim() })
      setTitle('')
      setSource('')
      setSummary('')
      setAttempted(false)
      await refresh(KEYS.knowledge)
    } catch {
      setError('The document could not be added. Try again.')
    }
  }

  return (
    <Panel title="Add to library" description="Ingests text into Supabase HybridRetriever for RAG search.">
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <Field label="Title" error={titleError}>
          {(id, describedBy, invalid) => (
            <input id={id} value={title} maxLength={120} aria-describedby={describedBy} aria-invalid={invalid || undefined} onChange={(event) => setTitle(event.target.value)} className={INPUT_CLASS} />
          )}
        </Field>
        <Field label="Category">
          {(id, describedBy) => (
            <select id={id} value={category} aria-describedby={describedBy} onChange={(event) => setCategory(event.target.value as KnowledgeCategory)} className={SELECT_CLASS}>
              {CATEGORIES.map((value) => (
                <option key={value} value={value}>
                  {KNOWLEDGE_CATEGORY_LABELS[value]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Source" hint="Where this came from, for example a file name or a link.">
          {(id, describedBy) => (
            <input id={id} value={source} maxLength={120} aria-describedby={describedBy} onChange={(event) => setSource(event.target.value)} className={INPUT_CLASS} />
          )}
        </Field>
        <Field label="Summary">
          {(id, describedBy) => (
            <textarea id={id} value={summary} rows={3} maxLength={400} aria-describedby={describedBy} onChange={(event) => setSummary(event.target.value)} className={TEXTAREA_CLASS} />
          )}
        </Field>
        {error && <StatusMessage tone="danger">{error}</StatusMessage>}
        <div className="flex justify-end">
          <Button type="submit" variant="primary">
            Add document
          </Button>
        </div>
      </form>
    </Panel>
  )
}
