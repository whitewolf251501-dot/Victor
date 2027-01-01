'use client'

import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Eye, Pencil, Trash2, X } from 'lucide-react'
import { victorData } from '@/lib/victor/services'
import { formatDisplayDate } from '@/lib/victor/dates'
import { KNOWLEDGE_CATEGORY_LABELS } from '@/lib/victor/category-labels'
import type { KnowledgeCategory, KnowledgeDocument } from '@/lib/victor/types'
import { KEYS, refresh, useKnowledge } from '@/lib/victor/use-victor-data'
import { Badge, Button, EmptyState, Field, FilterChip, INPUT_CLASS, LoadingText, Panel, SearchField, SELECT_CLASS, StatusMessage, TEXTAREA_CLASS } from '../ui/primitives'
import { FileImportCard } from '../ui/file-import-card'

const CATEGORIES = Object.keys(KNOWLEDGE_CATEGORY_LABELS) as KnowledgeCategory[]

export function CommandKnowledge() {
  const { data: documents, error: loadError } = useKnowledge()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<KnowledgeCategory | 'all'>('all')
  const [selectedDoc, setSelectedDoc] = useState<KnowledgeDocument | null>(null)
  const [docContent, setDocContent] = useState('')
  const [editTitle, setEditTitle] = useState('')
  const [isEditing, setIsEditing] = useState(false)
  const [loadingDoc, setLoadingDoc] = useState(false)
  const [savingDoc, setSavingDoc] = useState(false)
  const [docError, setDocError] = useState<string | null>(null)
  const [docSuccess, setDocSuccess] = useState<string | null>(null)
  const docAbortRef = useRef<AbortController | null>(null)

  if (loadError) return <StatusMessage tone="danger">Knowledge library could not be loaded.</StatusMessage>
  if (!documents) return <LoadingText>Loading library…</LoadingText>

  const normalisedQuery = query.trim().toLowerCase()
  const visible = documents
    .filter((doc) => category === 'all' || doc.category === category)
    .filter((doc) => !normalisedQuery || `${doc.title} ${doc.summary} ${doc.source}`.toLowerCase().includes(normalisedQuery))

  async function openDocument(doc: KnowledgeDocument, editMode: boolean) {
    docAbortRef.current?.abort()
    const controller = new AbortController()
    docAbortRef.current = controller
    setSelectedDoc(doc)
    setEditTitle(doc.title)
    setIsEditing(editMode)
    setDocError(null)
    setDocSuccess(null)
    setLoadingDoc(true)
    try {
      const res = await fetch(`/api/victor/knowledge?id=${encodeURIComponent(doc.id)}`, {
        cache: 'no-store',
        signal: controller.signal,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not load document content.')
      if (!controller.signal.aborted) {
        setDocContent(String(data.content ?? ''))
      }
    } catch (err: unknown) {
      if (controller.signal.aborted) return
      setDocError(err instanceof Error ? err.message : 'Failed to load document.')
      setDocContent('')
    } finally {
      if (!controller.signal.aborted) {
        setLoadingDoc(false)
      }
    }
  }

  async function saveDocumentEdit() {
    if (!selectedDoc) return
    if (!editTitle.trim() || !docContent.trim()) {
      setDocError('Title and content cannot be empty.')
      return
    }
    setSavingDoc(true)
    setDocError(null)
    setDocSuccess(null)
    try {
      const res = await fetch('/api/victor/knowledge', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: selectedDoc.id,
          title: editTitle.trim(),
          content: docContent.trim(),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Failed to update document.')
      setIsEditing(false)
      setDocSuccess('Updated and re-indexed. Victor has adapted to the new content.')
      await refresh(KEYS.knowledge)
      if (data.document?.id) {
        setSelectedDoc((prev) => (prev ? { ...prev, id: data.document.id, title: editTitle.trim() } : null))
      }
    } catch (err: unknown) {
      setDocError(err instanceof Error ? err.message : 'Failed to save changes.')
    } finally {
      setSavingDoc(false)
    }
  }

  async function deleteDocument(doc: KnowledgeDocument) {
    setDocError(null)
    setDocSuccess(null)
    try {
      const res = await fetch(`/api/victor/knowledge?id=${encodeURIComponent(doc.id)}`, {
        method: 'DELETE',
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not delete document.')
      if (selectedDoc?.id === doc.id) {
        setSelectedDoc(null)
      }
      setDocSuccess(`Deleted "${doc.title}" from Victor's knowledge index.`)
      await refresh(KEYS.knowledge)
    } catch (err: unknown) {
      setDocError(err instanceof Error ? err.message : 'Delete failed.')
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
      <div className="space-y-6">
        <Panel title="Library" description="View, edit, re-index, or delete documents in Victor HybridRetriever (/api/victor/knowledge).">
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

          {docError && <div className="mb-3"><StatusMessage tone="danger">{docError}</StatusMessage></div>}
          {docSuccess && <div className="mb-3"><StatusMessage tone="cyan">{docSuccess}</StatusMessage></div>}

          {visible.length === 0 ? (
            <EmptyState>No documents match this search.</EmptyState>
          ) : (
            <ul className="space-y-3">
              {visible.map((doc) => (
                <li key={doc.id} className="rounded-xl border border-border bg-surface-2/60 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="font-medium text-pretty">{doc.title}</p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={doc.status === 'indexed' ? 'cyan' : 'neutral'}>
                        {doc.status === 'indexed' ? 'Indexed' : 'Not processed'}
                      </Badge>
                      <Button variant="ghost" onClick={() => void openDocument(doc, false)} aria-label={`View ${doc.title}`}>
                        <Eye className="size-3.5" />
                        View
                      </Button>
                      <Button variant="ghost" onClick={() => void openDocument(doc, true)} aria-label={`Edit ${doc.title}`}>
                        <Pencil className="size-3.5" />
                        Edit
                      </Button>
                      <Button variant="danger" onClick={() => void deleteDocument(doc)} aria-label={`Delete ${doc.title}`}>
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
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

        {selectedDoc && (
          <Panel
            title={isEditing ? `Editing: ${selectedDoc.title}` : selectedDoc.title}
            description={isEditing ? 'Saving re-chunks and re-embeds this file so Victor adapts immediately.' : `Source: ${selectedDoc.source}`}
            action={
              <Button variant="ghost" onClick={() => setSelectedDoc(null)} aria-label="Close document viewer">
                <X className="size-4" />
              </Button>
            }
          >
            {loadingDoc ? (
              <LoadingText>Loading full indexed content…</LoadingText>
            ) : isEditing ? (
              <div className="space-y-4">
                <Field label="Title">
                  {(id) => (
                    <input
                      id={id}
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  )}
                </Field>
                <Field label="Indexed Content">
                  {(id) => (
                    <textarea
                      id={id}
                      value={docContent}
                      rows={10}
                      onChange={(e) => setDocContent(e.target.value)}
                      className={TEXTAREA_CLASS}
                    />
                  )}
                </Field>
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" onClick={() => setIsEditing(false)} disabled={savingDoc}>
                    Cancel
                  </Button>
                  <Button variant="primary" onClick={() => void saveDocumentEdit()} disabled={savingDoc}>
                    {savingDoc ? 'Re-indexing…' : 'Save & Re-index'}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-xl border border-border bg-surface-2/80 p-4 text-xs leading-relaxed text-foreground">
                  {docContent || 'No text chunks stored for this document.'}
                </pre>
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" onClick={() => setIsEditing(true)}>
                    <Pencil className="mr-1 size-3.5" /> Edit & Re-index
                  </Button>
                  <Button variant="danger" onClick={() => void deleteDocument(selectedDoc)}>
                    <Trash2 className="mr-1 size-3.5" /> Delete
                  </Button>
                </div>
              </div>
            )}
          </Panel>
        )}
      </div>

      <div className="space-y-6">
        <FileImportCard
          title="Upload File or .zip"
          description="Drop in .pdf, .docx, .doc, .md, .txt, .xlsx, .csv, or a .zip bundle to index into RAG."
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
