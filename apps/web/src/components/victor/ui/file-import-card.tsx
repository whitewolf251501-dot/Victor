'use client'

import { useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { FileArchive, Upload } from 'lucide-react'
import { KEYS, refresh } from '@/lib/victor/use-victor-data'
import { Badge, Button, Panel, StatusMessage } from './primitives'

interface ImportResultRow {
  path: string
  title: string
  routedTo: string
  status: string
  detail?: string
}

export function FileImportCard({
  title = 'Upload Documents or .zip Bundle',
  description = 'Supports .pdf, .docx, .doc, .txt, .md, .xlsx, .csv, .json, code files, and .zip archives.',
  defaultTarget = 'auto',
  onImported,
}: {
  title?: string
  description?: string
  defaultTarget?: 'auto' | 'knowledge' | 'skill' | 'tool' | 'workflow'
  onImported?: () => Promise<void> | void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [target, setTarget] = useState(defaultTarget)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [results, setResults] = useState<ImportResultRow[] | null>(null)

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length === 0) return

    setUploading(true)
    setError(null)
    setResults(null)
    const collected: ImportResultRow[] = []

    try {
      for (const file of files) {
        const fd = new FormData()
        fd.append('file', file)
        fd.append('target', target)
        const res = await fetch('/api/victor/import', { method: 'POST', body: fd })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(data.error || `Failed to import ${file.name}`)
        }
        if (Array.isArray(data.results)) {
          collected.push(...data.results)
        }
      }
      setResults(collected)
      await refresh(KEYS.knowledge, KEYS.workflows, KEYS.capabilities)
      await onImported?.()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Upload failed.')
    } finally {
      setUploading(false)
    }
  }

  return (
    <Panel title={title} description={description}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".txt,.md,.markdown,.json,.csv,.doc,.docx,.xlsx,.pdf,.zip,.yaml,.yml,.ts,.tsx,.js,.py"
            onChange={handleFiles}
            className="hidden"
          />
          <Button variant="primary" onClick={() => inputRef.current?.click()} disabled={uploading}>
            <Upload className="size-4" />
            {uploading ? 'Processing & Indexing…' : 'Choose File or .zip'}
          </Button>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            Route to:
            <select
              value={target}
              onChange={(e) => setTarget(e.target.value as typeof defaultTarget)}
              className="rounded-lg border border-border bg-surface-2 px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary"
            >
              <option value="auto">Auto-detect (Smart .zip router)</option>
              <option value="knowledge">Knowledge / RAG</option>
              <option value="skill">Custom Skill</option>
              <option value="tool">Custom Tool</option>
              <option value="workflow">Workflow</option>
            </select>
          </label>
        </div>

        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <FileArchive className="size-3.5 text-primary" />
          In a .zip: files under <code className="text-foreground">skills/</code> or <code className="text-foreground">SKILL.md</code> go to Skills; <code className="text-foreground">tools/</code> to Tools; <code className="text-foreground">workflows/</code> to Workflows; everything else to Knowledge RAG.
        </p>

        {error && <StatusMessage tone="danger">{error}</StatusMessage>}

        {results && results.length > 0 && (
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface-2/40 px-3">
            {results.map((row, idx) => (
              <li key={`${row.path}-${idx}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                <span className="min-w-0 truncate font-mono text-foreground">{row.path}</span>
                <div className="flex items-center gap-2">
                  <Badge tone={row.status === 'imported' ? 'cyan' : 'danger'}>{row.routedTo}</Badge>
                  {row.detail && <span className="text-danger">{row.detail}</span>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  )
}
