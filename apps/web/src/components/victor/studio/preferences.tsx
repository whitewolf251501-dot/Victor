'use client'

import { ALL_MODULES, COMMAND_MODULES, DEFAULT_MODULE, STUDIO_MODULES, WORKSPACES } from '@/lib/victor/modules'
import { useSettings, useSettingsDraft } from '@/lib/victor/use-victor-data'
import type { ModuleId, VictorSettings, WorkspaceId } from '@/lib/victor/types'
import { Field, LoadingText, Panel, SELECT_CLASS, Segmented, SettingsFooter, StatusMessage, Toggle } from '../ui/primitives'
import { ConfigurationEditor } from './configuration-editor'

type PreferenceSettings = VictorSettings['preferences']

export function StudioPreferences() {
  const { data, error } = useSettings()
  if (error) return <StatusMessage tone="danger">Settings could not be loaded.</StatusMessage>
  if (!data) return <LoadingText>Loading preferences…</LoadingText>
  return <PreferencesForm saved={data.preferences} />
}

function PreferencesForm({ saved }: { saved: PreferenceSettings }) {
  const form = useSettingsDraft('preferences', saved)
  const { draft } = form

  function chooseWorkspace(workspace: WorkspaceId) {
    form.patch({ defaultWorkspace: workspace, defaultModule: DEFAULT_MODULE[workspace] })
  }

  return (
    <div className="space-y-6">
      <Panel title="Display" description="Applied to the interface after you save.">
        <div className="grid gap-6 md:grid-cols-2">
          <div className="space-y-2">
            <p className="text-sm font-medium">Density</p>
            <Segmented
              label="Density"
              options={[
                { value: 'comfortable', label: 'Comfortable' },
                { value: 'compact', label: 'Compact' },
              ]}
              value={draft.density}
              onChange={(value) => form.patch({ density: value })}
            />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">Mode</p>
            <Segmented
              label="Mode"
              options={[
                { value: 'simple', label: 'Simple' },
                { value: 'advanced', label: 'Advanced' },
              ]}
              value={draft.mode}
              onChange={(value) => form.patch({ mode: value })}
            />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">Motion</p>
            <Segmented
              label="Motion"
              options={[
                { value: 'system', label: 'Follow system' },
                { value: 'reduced', label: 'Reduced' },
                { value: 'full', label: 'Full' },
              ]}
              value={draft.motion}
              onChange={(value) => form.patch({ motion: value })}
            />
          </div>
        </div>
        <div className="mt-6 divide-y divide-border">
          <Toggle
            label="Larger text"
            description="Increases the base text size across the interface."
            checked={draft.largeText}
            onChange={(checked) => form.patch({ largeText: checked })}
          />
        </div>
      </Panel>

      <Panel title="Notifications" description="Which kinds of alerts Victor may send to this device.">
        <div className="divide-y divide-border">
          <Toggle
            label="Approvals"
            description="When something is waiting for your decision."
            checked={draft.notifications.approvals}
            onChange={(checked) => form.patch({ notifications: { ...draft.notifications, approvals: checked } })}
          />
          <Toggle
            label="Reminders"
            description="Scheduled reminders from your day."
            checked={draft.notifications.reminders}
            onChange={(checked) => form.patch({ notifications: { ...draft.notifications, reminders: checked } })}
          />
          <Toggle
            label="Delegation updates"
            description="When another agent reports back."
            checked={draft.notifications.delegation}
            onChange={(checked) => form.patch({ notifications: { ...draft.notifications, delegation: checked } })}
          />
        </div>
      </Panel>

      <Panel title="Start-up view" description="Where Victor opens when you unlock it.">
        <div className="grid gap-6 md:grid-cols-2">
          <div className="space-y-2">
            <p className="text-sm font-medium">Workspace</p>
            <Segmented
              label="Start-up workspace"
              options={[
                { value: 'command', label: WORKSPACES.command.label },
                { value: 'studio', label: WORKSPACES.studio.label },
              ]}
              value={draft.defaultWorkspace}
              onChange={chooseWorkspace}
            />
          </div>
          <Field label="Start-up module">
            {(id, describedBy) => (
              <select
                id={id}
                aria-describedby={describedBy}
                value={draft.defaultModule}
                onChange={(event) => form.patch({ defaultModule: event.target.value as ModuleId })}
                className={SELECT_CLASS}
              >
                <optgroup label={WORKSPACES.command.label}>
                  {COMMAND_MODULES.map((module) => (
                    <option key={module.id} value={module.id}>
                      {module.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label={WORKSPACES.studio.label}>
                  {STUDIO_MODULES.map((module) => (
                    <option key={module.id} value={module.id}>
                      {module.label}
                    </option>
                  ))}
                </optgroup>
              </select>
            )}
          </Field>
        </div>
        {ALL_MODULES.length === 0 && <StatusMessage>No modules available.</StatusMessage>}
        <SettingsFooter dirty={form.dirty} status={form.status} onSave={form.save} onCancel={form.cancel} onReset={form.resetToDefaults} />
      </Panel>

      <ConfigurationEditor />
    </div>
  )
}
