'use client'
/* eslint-disable @next/next/no-img-element, jsx-a11y/alt-text */

import { ChangeEvent, useMemo, useState } from 'react'
import { FileText, FileUp, Folder, Image, MoreHorizontal, Search } from 'lucide-react'
import { EmptyState, PageFrame, Panel, StatusPill } from '@/components/workspace-ui'

type LocalFile = { id: number; name: string; size: string; kind: string; modified: string }
const starterFiles: LocalFile[] = [
  { id: 1, name: 'Victor master plan', size: '24 KB', kind: 'Document', modified: 'Today' },
  { id: 2, name: 'Product direction notes', size: '12 KB', kind: 'Document', modified: 'Yesterday' },
  { id: 3, name: 'Architecture overview', size: '2.4 MB', kind: 'Image', modified: 'Nov 21' },
  { id: 4, name: 'First-run checklist', size: '8 KB', kind: 'Document', modified: 'Nov 19' },
]

function formatBytes(size: number) {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

export function FilesPage() {
  const [files, setFiles] = useState(starterFiles)
  const [query, setQuery] = useState('')
  const [kindFilter, setKindFilter] = useState<'All' | 'Document' | 'Image'>('All')
  const filtered = useMemo(() => files.filter((file) => (kindFilter === 'All' || file.kind === kindFilter) && file.name.toLowerCase().includes(query.toLowerCase().trim())), [files, kindFilter, query])

  function selectFiles(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? [])
    if (!selected.length) return
    setFiles((current) => [...selected.map((file, index) => ({ id: Date.now() + index, name: file.name, size: formatBytes(file.size), kind: file.type.startsWith('image/') ? 'Image' : 'Document', modified: 'Selected now' })), ...current])
    event.target.value = ''
  }

  return (
    <PageFrame eyebrow="KNOWLEDGE" title="Files" description="Keep project material easy to find and close to the work." actions={<StatusPill>LOCAL PREVIEW</StatusPill>}>
      <div className="file-toolbar"><label className="file-search"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search files..." aria-label="Search files" /></label><label className="primary-button file-upload"><FileUp size={15} /> Add files<input type="file" multiple onChange={selectFiles} aria-label="Select files" /></label></div>
      <div className="file-categories" role="group" aria-label="Filter files"><button type="button" aria-pressed={kindFilter === 'All'} className={kindFilter === 'All' ? 'selected' : ''} onClick={() => setKindFilter('All')}><Folder size={15} /> All files <span>{files.length}</span></button><button type="button" aria-pressed={kindFilter === 'Document'} className={kindFilter === 'Document' ? 'selected' : ''} onClick={() => setKindFilter('Document')}><FileText size={15} /> Documents</button><button type="button" aria-pressed={kindFilter === 'Image'} className={kindFilter === 'Image' ? 'selected' : ''} onClick={() => setKindFilter('Image')}><Image size={15} /> Images</button></div>
      <Panel className="files-panel" eyebrow="YOUR LIBRARY" title="Recent files" action={<button className="quiet-button" type="button"><MoreHorizontal size={17} /> Options</button>}>
        <div className="files-table-wrap"><table className="files-table"><thead><tr><th>Name</th><th>Type</th><th>Size</th><th>Modified</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{filtered.map((file) => <tr key={file.id}><td><span className="file-name-cell"><span className={`file-type-icon ${file.kind === 'Image' ? 'image' : ''}`}>{file.kind === 'Image' ? <Image size={16} /> : <FileText size={16} />}</span><strong>{file.name}</strong></span></td><td>{file.kind}</td><td>{file.size}</td><td>{file.modified}</td><td><button className="icon-button" aria-label={`Options for ${file.name}`}><MoreHorizontal size={16} /></button></td></tr>)}</tbody></table>{filtered.length === 0 && <EmptyState icon={Search} title="No files found" description="Try changing your search." />}</div>
      </Panel>
      <div className="preview-footnote">Adding files here only lists their names and sizes in this session. Nothing is uploaded or stored.</div>
    </PageFrame>
  )
}
