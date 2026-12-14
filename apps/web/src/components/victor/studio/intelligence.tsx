'use client'

import { useSettings, useSettingsDraft } from '@/lib/victor/use-victor-data'
import type { VictorSettings } from '@/lib/victor/types'
import { Field, LoadingText, Panel, SELECT_CLASS, Segmented, SettingsFooter, StatusMessage, Toggle } from '../ui/primitives'

type IntelligenceSettings = VictorSettings['intelligence']

export function StudioIntelligence() {
  const { data, error } = useSettings()
  if (error) return <StatusMessage tone="danger">Settings could not be loaded.</StatusMessage>
  if (!data) return <LoadingText>Loading intelligence settings…</LoadingText>
  return <IntelligenceForm saved={data.intelligence} />
}

function IntelligenceForm({ saved }: { saved: IntelligenceSettings }) {
  const form = useSettingsDraft('intelligence', saved)
  const { draft } = form

  return (
    <Panel
      title="Model and reasoning"
      description="Preferences for how Victor chooses and uses models. Model names are managed in Victor Core and are not shown here."
    >
      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-2">
          <p className="text-sm font-medium">Model preference</p>
          <Segmented
            label="Model preference"
            options={[
              { value: 'fast', label: 'Fast' },
              { value: 'balanced', label: 'Balanced' },
              { value: 'deep', label: 'Deep' },
            ]}
            value={draft.modelPreference}
            onChange={(value) => form.patch({ modelPreference: value })}
          />
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium">Quality versus speed</p>
          <Segmented
            label="Quality versus speed"
            options={[
              { value: 'speed', label: 'Speed' },
              { value: 'balanced', label: 'Balanced' },
              { value: 'quality', label: 'Quality' },
            ]}
            value={draft.quality}
            onChange={(value) => form.patch({ quality: value })}
          />
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium">Reasoning</p>
          <Segmented
            label="Reasoning"
            options={[
              { value: 'minimal', label: 'Minimal' },
              { value: 'standard', label: 'Standard' },
              { value: 'extended', label: 'Extended' },
            ]}
            value={draft.reasoningMode}
            onChange={(value) => form.patch({ reasoningMode: value })}
          />
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium">Context management</p>
          <Segmented
            label="Context management"
            options={[
              { value: 'compact', label: 'Compact' },
              { value: 'standard', label: 'Standard' },
              { value: 'extended', label: 'Extended' },
            ]}
            value={draft.contextManagement}
            onChange={(value) => form.patch({ contextManagement: value })}
          />
        </div>
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <Field label="Fallback when the preferred model is unavailable">
          {(id, describedBy) => (
            <select
              id={id}
              aria-describedby={describedBy}
              value={draft.fallback}
              onChange={(event) => form.patch({ fallback: event.target.value as IntelligenceSettings['fallback'] })}
              className={SELECT_CLASS}
            >
              <option value="same_family">Same model family</option>
              <option value="cross_provider">Any provider</option>
              <option value="none">No fallback</option>
            </select>
          )}
        </Field>
      </div>

      <div className="mt-6 divide-y divide-border">
        <Toggle
          label="Automatic routing"
          description="Victor picks a model per request. Turn this off to always use the preference above."
          checked={draft.automaticRouting}
          onChange={(checked) => form.patch({ automaticRouting: checked })}
        />
      </div>

      <SettingsFooter dirty={form.dirty} status={form.status} onSave={form.save} onCancel={form.cancel} onReset={form.resetToDefaults} />
    </Panel>
  )
}
