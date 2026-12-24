'use client'

import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { AVAILABILITY_LABELS } from '@/lib/victor/category-labels'
import type { Capability } from '@/lib/victor/types'
import { useCapabilities } from '@/lib/victor/use-victor-data'
import { FileImportCard } from '../ui/file-import-card'
import { PowerPacksPanel } from './power-packs-panel'
import { Badge, Button, EmptyState, Field, FilterChip, INPUT_CLASS, LoadingText, Panel, StatusMessage, TEXTAREA_CLASS } from '../ui/primitives'

interface CustomSkill {
  id: string
  name: string
  description: string
  instructions: string
  source?: string
  enabled?: boolean
  addedAt?: string
}

interface CustomTool {
  id: string
  name: string
  description: string
  definition: string
  source?: string
  enabled?: boolean
  addedAt?: string
}

export function StudioToolsSkills() {
  const { data: capabilities } = useCapabilities()
  const [kind, setKind] = useState<Capability['kind'] | 'all'>('all')
  const [customSkills, setCustomSkills] = useState<CustomSkill[]>([])
  const [customTools, setCustomTools] = useState<CustomTool[]>([])
  const [skillName, setSkillName] = useState('')
  const [skillDesc, setSkillDesc] = useState('')
  const [skillInstructions, setSkillInstructions] = useState('')
  const [savingSkill, setSavingSkill] = useState(false)
  const [skillFeedback, setSkillFeedback] = useState<string | null>(null)

  const loadCustom = useCallback(async () => {
    try {
      const res = await fetch('/api/victor/studio', { cache: 'no-store' })
      if (!res.ok) return
      const data = await res.json()
      const ui = data?.studio?.uiSettings ?? {}
      setCustomSkills(Array.isArray(ui.customSkills) ? ui.customSkills : [])
      setCustomTools(Array.isArray(ui.customTools) ? ui.customTools : [])
    } catch {
      // ignore
    }
  }, [])

  useEffect(() => {
    void loadCustom()
  }, [loadCustom])

  async function saveCustomLists(nextSkills: CustomSkill[], nextTools: CustomTool[]) {
    const res = await fetch('/api/victor/studio', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        uiSettings: {
          customSkills: nextSkills,
          customTools: nextTools,
        },
      }),
    })
    if (!res.ok) throw new Error('Could not save custom skills/tools.')
    setCustomSkills(nextSkills)
    setCustomTools(nextTools)
  }

  async function handleCreateSkill(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!skillName.trim() || !skillInstructions.trim()) {
      setSkillFeedback('Enter a skill name and instructions.')
      return
    }
    setSavingSkill(true)
    setSkillFeedback(null)
    try {
      const newSkill: CustomSkill = {
        id: `skill-${Date.now()}`,
        name: skillName.trim(),
        description: skillDesc.trim() || 'Custom user skill',
        instructions: skillInstructions.trim(),
        source: 'manual',
        enabled: true,
        addedAt: new Date().toISOString(),
      }
      await saveCustomLists([...customSkills, newSkill], customTools)
      setSkillName('')
      setSkillDesc('')
      setSkillInstructions('')
      setSkillFeedback('Skill saved.')
    } catch (err: unknown) {
      setSkillFeedback(err instanceof Error ? err.message : 'Failed to save skill.')
    } finally {
      setSavingSkill(false)
    }
  }

  async function deleteSkill(id: string) {
    await saveCustomLists(customSkills.filter((s) => s.id !== id), customTools)
  }

  async function deleteTool(id: string) {
    await saveCustomLists(customSkills, customTools.filter((t) => t.id !== id))
  }

  if (!capabilities) return <LoadingText>Loading tools and skills…</LoadingText>

  const visible = capabilities.filter((capability) => kind === 'all' || capability.kind === kind)

  return (
    <div className="space-y-6">
      <PowerPacksPanel />
      <FileImportCard
        title="Import Skills, Tools, or .zip Bundle"
        description="Upload SKILL.md, tool JSONs, or a .zip package. Victor auto-routes skills, tools, workflows, and RAG docs to their proper places."
        defaultTarget="skill"
        onImported={loadCustom}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <Panel
          title="Custom Skills & Tools"
          description="Your imported and manually created skills (Claude Skill Engine format) and tools."
        >
          {customSkills.length === 0 && customTools.length === 0 ? (
            <EmptyState>No custom skills or tools yet. Upload a SKILL.md / .zip above or create one on the right.</EmptyState>
          ) : (
            <ul className="divide-y divide-border">
              {customSkills.map((skill) => (
                <li key={skill.id} className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{skill.name}</p>
                      <Badge tone="cyan">Skill</Badge>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground text-pretty">{skill.description}</p>
                    {skill.source && <p className="mt-1 font-mono text-xs text-subtle">Source: {skill.source}</p>}
                  </div>
                  <Button variant="danger" onClick={() => void deleteSkill(skill.id)} aria-label={`Delete skill ${skill.name}`}>
                    <Trash2 className="size-4" />
                  </Button>
                </li>
              ))}
              {customTools.map((tool) => (
                <li key={tool.id} className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{tool.name}</p>
                      <Badge tone="violet">Tool</Badge>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground text-pretty">{tool.description}</p>
                    {tool.source && <p className="mt-1 font-mono text-xs text-subtle">Source: {tool.source}</p>}
                  </div>
                  <Button variant="danger" onClick={() => void deleteTool(tool.id)} aria-label={`Delete tool ${tool.name}`}>
                    <Trash2 className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Create Custom Skill" description="Define a reusable skill procedure in Markdown.">
          <form onSubmit={handleCreateSkill} className="space-y-4">
            <Field label="Skill Name">
              {(id, describedBy) => (
                <input
                  id={id}
                  value={skillName}
                  aria-describedby={describedBy}
                  onChange={(e) => setSkillName(e.target.value)}
                  placeholder="e.g. Morning Executive Brief"
                  className={INPUT_CLASS}
                />
              )}
            </Field>
            <Field label="Description">
              {(id, describedBy) => (
                <input
                  id={id}
                  value={skillDesc}
                  aria-describedby={describedBy}
                  onChange={(e) => setSkillDesc(e.target.value)}
                  placeholder="When Victor should use this skill"
                  className={INPUT_CLASS}
                />
              )}
            </Field>
            <Field label="Instructions (Markdown)">
              {(id, describedBy) => (
                <textarea
                  id={id}
                  rows={5}
                  value={skillInstructions}
                  aria-describedby={describedBy}
                  onChange={(e) => setSkillInstructions(e.target.value)}
                  placeholder="# Steps&#10;1. Check overdue tasks..."
                  className={`${TEXTAREA_CLASS} font-mono text-xs`}
                />
              )}
            </Field>
            {skillFeedback && <StatusMessage tone={skillFeedback === 'Skill saved.' ? 'success' : 'danger'}>{skillFeedback}</StatusMessage>}
            <Button type="submit" variant="primary" disabled={savingSkill}>
              {savingSkill ? 'Saving…' : 'Save Skill'}
            </Button>
          </form>
        </Panel>
      </div>

      <Panel
        title="Core VTE Capabilities"
        description="Built-in Victor tools. Authority levels (L0–L4) and approval gates are enforced server-side by Victor Trust Engine."
      >
        <div role="group" aria-label="Filter by kind" className="mb-5 flex flex-wrap gap-2">
          <FilterChip pressed={kind === 'all'} onClick={() => setKind('all')}>
            All
          </FilterChip>
          <FilterChip pressed={kind === 'tool'} onClick={() => setKind('tool')}>
            Tools
          </FilterChip>
          <FilterChip pressed={kind === 'skill'} onClick={() => setKind('skill')}>
            Skills
          </FilterChip>
        </div>
        {visible.length === 0 ? (
          <EmptyState>Nothing registered in this category.</EmptyState>
        ) : (
          <ul className="divide-y divide-border">
            {visible.map((capability) => (
              <li key={capability.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="font-medium">{capability.name}</p>
                  <p className="mt-1 text-sm text-muted-foreground text-pretty">{capability.description}</p>
                  <p className="mt-1 text-xs text-subtle">
                    {capability.category} · Permission: {capability.permission}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Badge>{capability.kind === 'tool' ? 'Tool' : 'Skill'}</Badge>
                  <Badge tone={capability.availability === 'available' ? 'success' : capability.availability === 'planned' ? 'violet' : 'warning'}>
                    {AVAILABILITY_LABELS[capability.availability]}
                  </Badge>
                  {capability.approvalRequired && <Badge tone="cyan">Approval Required</Badge>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  )
}
