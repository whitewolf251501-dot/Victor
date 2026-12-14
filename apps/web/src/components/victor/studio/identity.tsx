'use client'

import { useSettings, useSettingsDraft } from '@/lib/victor/use-victor-data'
import type { VictorSettings } from '@/lib/victor/types'
import { Field, INPUT_CLASS, LoadingText, Panel, SELECT_CLASS, SettingsFooter, Segmented, StatusMessage, TEXTAREA_CLASS, Toggle } from '../ui/primitives'

const INSTRUCTIONS_MAX = 500
const NAME_MAX = 40

const TONE_OPTIONS = [
  { value: 'warm', label: 'Warm' },
  { value: 'neutral', label: 'Neutral' },
  { value: 'formal', label: 'Formal' },
  { value: 'direct', label: 'Direct' },
] as const

const STYLE_OPTIONS = [
  { value: 'conversational', label: 'Conversational' },
  { value: 'structured', label: 'Structured' },
  { value: 'technical', label: 'Technical' },
] as const

const INITIATIVE_OPTIONS = [
  { value: 'none', label: 'Wait for me' },
  { value: 'suggest', label: 'Suggest actions' },
  { value: 'prepare_with_approval', label: 'Prepare with my approval' },
] as const

const LENGTH_OPTIONS = [
  { value: 'short', label: 'Short' },
  { value: 'medium', label: 'Medium' },
  { value: 'long', label: 'Long' },
] as const

const CONCISENESS_LABELS = ['Most detailed', 'Detailed', 'Balanced', 'Concise', 'Most concise'] as const

export function StudioIdentity() {
  const { data, error } = useSettings()
  if (error) return <StatusMessage tone="danger">Settings could not be loaded.</StatusMessage>
  if (!data) return <LoadingText>Loading identity settings…</LoadingText>
  return <IdentityForm saved={data.identity} />
}

function IdentityForm({ saved }: { saved: VictorSettings['identity'] }) {
  const form = useSettingsDraft('identity', saved)
  const { draft } = form
  const nameError = draft.assistantName.trim() ? undefined : 'Give Victor a name.'

  return (
    <Panel title="Name, tone and initiative" description="Tone, conciseness and instructions sync to your Victor profile (/api/settings/preferences).">
      <div className="grid gap-5 md:grid-cols-2">
        <Field label="Assistant name" error={nameError} hint={`Up to ${NAME_MAX} characters.`}>
          {(id, describedBy, invalid) => (
            <input
              id={id}
              value={draft.assistantName}
              maxLength={NAME_MAX}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              onChange={(event) => form.patch({ assistantName: event.target.value })}
              className={INPUT_CLASS}
            />
          )}
        </Field>
        <Field label="Tone">
          {(id, describedBy) => (
            <select id={id} aria-describedby={describedBy} value={draft.tone} onChange={(event) => form.patch({ tone: event.target.value as VictorSettings['identity']['tone'] })} className={SELECT_CLASS}>
              {TONE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Communication style">
          {(id, describedBy) => (
            <select id={id} aria-describedby={describedBy} value={draft.communicationStyle} onChange={(event) => form.patch({ communicationStyle: event.target.value as VictorSettings['identity']['communicationStyle'] })} className={SELECT_CLASS}>
              {STYLE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label={`Conciseness: ${CONCISENESS_LABELS[draft.conciseness - 1]}`}>
          {(id, describedBy) => (
            <input
              id={id}
              type="range"
              min={1}
              max={5}
              step={1}
              value={draft.conciseness}
              aria-describedby={describedBy}
              aria-valuetext={CONCISENESS_LABELS[draft.conciseness - 1]}
              onChange={(event) => form.patch({ conciseness: Number(event.target.value) as VictorSettings['identity']['conciseness'] })}
              className="mt-3 w-full accent-primary"
            />
          )}
        </Field>
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <div className="space-y-2">
          <p className="text-sm font-medium">Initiative</p>
          <Segmented label="Initiative" options={[...INITIATIVE_OPTIONS]} value={draft.initiative} onChange={(value) => form.patch({ initiative: value })} />
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium">Response length</p>
          <Segmented label="Response length" options={[...LENGTH_OPTIONS]} value={draft.responseLength} onChange={(value) => form.patch({ responseLength: value })} />
        </div>
      </div>

      <div className="mt-6 divide-y divide-border">
        <Toggle
          label="Ask clarifying questions"
          description="Victor asks before acting when a request is ambiguous."
          checked={draft.askClarifyingQuestions}
          onChange={(checked) => form.patch({ askClarifyingQuestions: checked })}
        />
      </div>

      <Field label="Standing instructions" hint={`${INSTRUCTIONS_MAX - draft.instructions.length} characters left.`}>
        {(id, describedBy) => (
          <textarea
            id={id}
            value={draft.instructions}
            maxLength={INSTRUCTIONS_MAX}
            rows={4}
            aria-describedby={describedBy}
            onChange={(event) => form.patch({ instructions: event.target.value })}
            className={`${TEXTAREA_CLASS} mt-6`}
          />
        )}
      </Field>

      {nameError && <p className="mt-4 text-sm text-danger">Save is blocked until the assistant has a name.</p>}
      <SettingsFooter
        dirty={form.dirty}
        status={form.status}
        onSave={() => {
          if (!nameError) void form.save()
        }}
        onCancel={form.cancel}
        onReset={form.resetToDefaults}
      />
    </Panel>
  )
}
