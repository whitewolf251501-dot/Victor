'use client'

import { MEMORY_CATEGORY_LABELS } from '@/lib/victor/category-labels'
import { useSettings, useSettingsDraft } from '@/lib/victor/use-victor-data'
import type { MemoryCategory, VictorSettings } from '@/lib/victor/types'
import { LoadingText, Panel, Segmented, SettingsFooter, StatusMessage, Toggle } from '../ui/primitives'

type MemorySettings = VictorSettings['memory']

const CATEGORIES = Object.keys(MEMORY_CATEGORY_LABELS) as MemoryCategory[]

export function StudioMemoryEngine() {
  const { data, error } = useSettings()
  if (error) return <StatusMessage tone="danger">Settings could not be loaded.</StatusMessage>
  if (!data) return <LoadingText>Loading memory settings…</LoadingText>
  return <MemoryForm saved={data.memory} />
}

function MemoryForm({ saved }: { saved: MemorySettings }) {
  const form = useSettingsDraft('memory', saved)
  const { draft } = form

  return (
    <div className="space-y-6">
      <Panel title="What Victor remembers" description="Choose the kinds of information Victor may keep.">
        <div className="divide-y divide-border">
          {CATEGORIES.map((category) => (
            <Toggle
              key={category}
              label={MEMORY_CATEGORY_LABELS[category]}
              checked={draft.categories[category]}
              onChange={(checked) => form.patch({ categories: { ...draft.categories, [category]: checked } })}
            />
          ))}
        </div>
      </Panel>

      <Panel title="How memories are created" description="Controls extraction from conversations and how much confirmation you need.">
        <div className="grid gap-6 md:grid-cols-2">
          <div className="space-y-2">
            <p className="text-sm font-medium">Extraction</p>
            <Segmented
              label="Extraction"
              options={[
                { value: 'off', label: 'Off' },
                { value: 'suggest', label: 'Suggest' },
                { value: 'auto_low_risk', label: 'Auto (low risk)' },
              ]}
              value={draft.extraction}
              onChange={(value) => form.patch({ extraction: value })}
            />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">Confirmation</p>
            <Segmented
              label="Confirmation"
              options={[
                { value: 'always', label: 'Always' },
                { value: 'sensitive_only', label: 'Sensitive only' },
              ]}
              value={draft.confirmation}
              onChange={(value) => form.patch({ confirmation: value })}
            />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">Retention</p>
            <Segmented
              label="Retention"
              options={[
                { value: '90', label: '90 days' },
                { value: '365', label: '1 year' },
                { value: 'indefinite', label: 'Indefinite' },
              ]}
              value={draft.retention}
              onChange={(value) => form.patch({ retention: value })}
            />
          </div>
        </div>
        <div className="mt-6 divide-y divide-border">
          <Toggle
            label="Redact secrets"
            description="Passwords, keys and account numbers are never stored as memories."
            checked={draft.redactSecrets}
            onChange={(checked) => form.patch({ redactSecrets: checked })}
          />
        </div>
        <SettingsFooter dirty={form.dirty} status={form.status} onSave={form.save} onCancel={form.cancel} onReset={form.resetToDefaults} />
      </Panel>
    </div>
  )
}
