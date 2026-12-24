'use client'

import { KNOWLEDGE_CATEGORY_LABELS } from '@/lib/victor/category-labels'
import { useSettings, useSettingsDraft } from '@/lib/victor/use-victor-data'
import type { KnowledgeCategory, VictorSettings } from '@/lib/victor/types'
import { LoadingText, Panel, Segmented, SettingsFooter, StatusMessage, Toggle } from '../ui/primitives'
import { FileImportCard } from '../ui/file-import-card'

type KnowledgeSettings = VictorSettings['knowledge']

const SOURCE_LABELS: Record<string, string> = {
  notes: 'Notes',
  documents: 'Documents',
  reference: 'Reference material',
  archive: 'Archive',
}

export function StudioKnowledge() {
  const { data, error } = useSettings()
  if (error) return <StatusMessage tone="danger">Settings could not be loaded.</StatusMessage>
  if (!data) return <LoadingText>Loading knowledge settings…</LoadingText>
  return <KnowledgeForm saved={data.knowledge} />
}

function KnowledgeForm({ saved }: { saved: KnowledgeSettings }) {
  const form = useSettingsDraft('knowledge', saved)
  const { draft } = form
  const enabledCount = Object.values(draft.sourceEnabled).filter(Boolean).length

  return (
    <div className="space-y-6">
      <FileImportCard
        title="Ingest Documents & .zip into RAG"
        description="Upload .docx, .xlsx, .md, .txt, .csv, or a .zip bundle directly into Victor's HybridRetriever."
        defaultTarget="knowledge"
      />
      <Panel title="Sources" description={`${enabledCount} of ${Object.keys(draft.sourceEnabled).length} sources are available to retrieval.`}>
        <div className="divide-y divide-border">
          {Object.keys(SOURCE_LABELS).map((source) => (
            <Toggle
              key={source}
              label={SOURCE_LABELS[source]}
              checked={draft.sourceEnabled[source] ?? false}
              onChange={(checked) => form.patch({ sourceEnabled: { ...draft.sourceEnabled, [source]: checked } })}
            />
          ))}
        </div>
        <div className="mt-6 divide-y divide-border">
          <Toggle
            label="Include archived items"
            description="Archived items are excluded unless this is on."
            checked={draft.includeArchived}
            onChange={(checked) => form.patch({ includeArchived: checked })}
          />
          <Toggle
            label="Automatic ingestion"
            description="Process new library items without asking. Off keeps imports as unprocessed."
            checked={draft.automaticIngestion}
            onChange={(checked) => form.patch({ automaticIngestion: checked })}
          />
        </div>
      </Panel>

      <Panel title="Retrieval" description="How many passages Victor reads for each answer, and which source it prefers when they disagree.">
        <div className="grid gap-6 md:grid-cols-2">
          <div className="space-y-2">
            <p className="text-sm font-medium">Passages per answer</p>
            <Segmented
              label="Passages per answer"
              options={[
                { value: '3', label: '3' },
                { value: '5', label: '5' },
                { value: '8', label: '8' },
              ]}
              value={String(draft.retrievalDepth)}
              onChange={(value) => form.patch({ retrievalDepth: Number(value) as KnowledgeSettings['retrievalDepth'] })}
            />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">Preferred source</p>
            <Segmented
              label="Preferred source"
              options={(Object.keys(KNOWLEDGE_CATEGORY_LABELS) as KnowledgeCategory[]).map((category) => ({
                value: category,
                label: KNOWLEDGE_CATEGORY_LABELS[category],
              }))}
              value={draft.preferredSource}
              onChange={(value) => form.patch({ preferredSource: value })}
            />
          </div>
        </div>
        <SettingsFooter dirty={form.dirty} status={form.status} onSave={form.save} onCancel={form.cancel} onReset={form.resetToDefaults} />
      </Panel>
    </div>
  )
}
