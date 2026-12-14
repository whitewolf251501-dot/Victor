'use client'

import { useState } from 'react'
import type { FormEvent } from 'react'
import { victorAuth } from '@/lib/victor/services'
import { formatDisplayStamp } from '@/lib/victor/dates'
import { useAccessStatus, useSecurityEvents, useSettings, useSettingsDraft } from '@/lib/victor/use-victor-data'
import type { VictorSettings } from '@/lib/victor/types'
import { Badge, Button, EmptyState, Field, INPUT_CLASS, LoadingText, Panel, Segmented, SettingsFooter, StatusMessage, Toggle, Tone } from '../ui/primitives'
import { hasErrors, PIN_LENGTH, validateSetup } from '../access/access-rules'
import { KEYS, refresh } from '@/lib/victor/use-victor-data'

type SecuritySettings = VictorSettings['security']

export function StudioSecurity() {
  return (
    <div className="space-y-6">
      <AccessMethods />
      <ChangeCredentialsPanel />
      <SessionPolicy />
      <SecurityEvents />
    </div>
  )
}

function AccessMethods() {
  const { data: access, error } = useAccessStatus()
  const [newKey, setNewKey] = useState<string | null>(null)
  const [regenerating, setRegenerating] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  if (error) return <StatusMessage tone="danger">Access status could not be loaded.</StatusMessage>
  if (!access) return <LoadingText>Checking access…</LoadingText>

  const methods: { label: string; set: boolean; tone: Tone }[] = [
    { label: 'Password', set: access.passwordSet, tone: 'success' },
    { label: 'Everyday PIN', set: access.pinSet, tone: 'success' },
    { label: 'Recovery key', set: access.recoveryKeySet, tone: 'success' },
  ]

  async function regenerate() {
    setRegenerating(true)
    setMessage(null)
    try {
      const result = await victorAuth.regenerateRecoveryKey()
      setNewKey(result.recoveryKey)
      setConfirming(false)
      await refresh(KEYS.access)
    } catch {
      setMessage('The recovery key could not be regenerated. Try again.')
    } finally {
      setRegenerating(false)
    }
  }

  return (
    <Panel title="Access methods" description="How you can unlock Victor. Secrets are never shown here.">
      <ul className="grid gap-3 sm:grid-cols-3">
        {methods.map((method) => (
          <li key={method.label} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-2/60 p-4">
            <span className="text-sm font-medium">{method.label}</span>
            <Badge tone={method.set ? method.tone : 'warning'}>{method.set ? 'Set' : 'Not set'}</Badge>
          </li>
        ))}
      </ul>

      <div className="mt-5 space-y-3">
        {message && <StatusMessage tone="danger">{message}</StatusMessage>}
        {newKey ? (
          <div className="space-y-3 rounded-xl border border-warning/30 bg-warning/10 p-4">
            <p className="text-sm text-warning text-pretty">Your new recovery key. It replaces the previous one and is shown once.</p>
            <code className="block break-all select-all rounded-lg border border-border bg-background p-3 font-mono text-sm text-primary">{newKey}</code>
            <Button variant="secondary" onClick={() => setNewKey(null)}>
              I have saved it
            </Button>
          </div>
        ) : confirming ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-muted-foreground text-pretty">The current recovery key stops working once a new one is created.</p>
            <Button variant="danger" onClick={regenerate} disabled={regenerating}>
              {regenerating ? 'Creating…' : 'Create new key'}
            </Button>
            <Button variant="ghost" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button variant="secondary" onClick={() => setConfirming(true)}>
            Regenerate recovery key
          </Button>
        )}
      </div>
    </Panel>
  )
}

function ChangeCredentialsPanel() {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [newPin, setNewPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [rotatedKey, setRotatedKey] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    if (!currentPassword) {
      setError('Enter your current Master Password.')
      return
    }
    const validation = validateSetup({
      password: newPassword,
      confirmPassword,
      pin: newPin,
      confirmPin,
    })
    if (hasErrors(validation)) {
      setError(Object.values(validation)[0] || 'Check the new password and PIN fields.')
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/auth/owner/change', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword, newPin }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || 'Could not update credentials.')
        return
      }
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setNewPin('')
      setConfirmPin('')
      setRotatedKey(data.recoveryKey ?? null)
    } catch {
      setError('Failed to reach authentication service.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Panel
      title="Change Master Password & PIN"
      description="Updates your server-side credentials and invalidates previous trusted-device tokens."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Current Master Password">
          {(id) => (
            <input
              id={id}
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className={INPUT_CLASS}
            />
          )}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="New Master Password">
            {(id) => (
              <input
                id={id}
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className={INPUT_CLASS}
              />
            )}
          </Field>
          <Field label="Confirm Master Password">
            {(id) => (
              <input
                id={id}
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className={INPUT_CLASS}
              />
            )}
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="New 6-digit PIN">
            {(id) => (
              <input
                id={id}
                type="password"
                inputMode="numeric"
                maxLength={PIN_LENGTH}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, PIN_LENGTH))}
                className={`${INPUT_CLASS} text-center font-mono tracking-[0.5em]`}
              />
            )}
          </Field>
          <Field label="Confirm PIN">
            {(id) => (
              <input
                id={id}
                type="password"
                inputMode="numeric"
                maxLength={PIN_LENGTH}
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, PIN_LENGTH))}
                className={`${INPUT_CLASS} text-center font-mono tracking-[0.5em]`}
              />
            )}
          </Field>
        </div>
        {error && <StatusMessage tone="danger">{error}</StatusMessage>}
        {rotatedKey && (
          <div className="space-y-2 rounded-xl border border-success/30 bg-success/10 p-4">
            <p className="text-sm text-success">Credentials updated. Save your new recovery key:</p>
            <code className="block break-all select-all rounded-lg border border-border bg-background p-3 font-mono text-sm text-primary">
              {rotatedKey}
            </code>
          </div>
        )}
        <div className="flex justify-end">
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? 'Updating…' : 'Update password & PIN'}
          </Button>
        </div>
      </form>
    </Panel>
  )
}

function SessionPolicy() {
  const { data, error } = useSettings()
  if (error) return <StatusMessage tone="danger">Settings could not be loaded.</StatusMessage>
  if (!data) return <LoadingText>Loading security settings…</LoadingText>
  return <SessionForm saved={data.security} />
}

const AUTO_LOCK_OPTIONS = [
  { value: '5', label: '5 min' },
  { value: '15', label: '15 min' },
  { value: '30', label: '30 min' },
  { value: '60', label: '60 min' },
]

function SessionForm({ saved }: { saved: SecuritySettings }) {
  const form = useSettingsDraft('security', saved)
  const { draft } = form

  return (
    <Panel title="Session and approvals" description="Local screen-lock settings are stored in this browser; backend VTE L0–L4 rules are enforced by Victor Core.">
      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-2">
          <p className="text-sm font-medium">Auto-lock after inactivity</p>
          <Segmented
            label="Auto-lock after inactivity"
            options={AUTO_LOCK_OPTIONS}
            value={String(draft.autoLockMinutes)}
            onChange={(value) => form.patch({ autoLockMinutes: Number(value) as SecuritySettings['autoLockMinutes'] })}
          />
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium">Low-risk approvals</p>
          <Segmented
            label="Low-risk approvals"
            options={[
              { value: 'confirm', label: 'Always confirm' },
              { value: 'auto', label: 'Proceed automatically' },
            ]}
            value={draft.lowRiskApprovals}
            onChange={(value) => form.patch({ lowRiskApprovals: value })}
          />
        </div>
      </div>
      <div className="mt-6 divide-y divide-border">
        <Toggle
          label="Confirm external actions"
          description="Sending, posting or changing anything outside Victor asks you first."
          checked={draft.confirmExternalActions}
          onChange={(checked) => form.patch({ confirmExternalActions: checked })}
        />
        <Toggle
          label="Require approval for agents"
          description="Work handed to another agent waits for your approval."
          checked={draft.requireApprovalForAgents}
          onChange={(checked) => form.patch({ requireApprovalForAgents: checked })}
        />
      </div>
      <SettingsFooter dirty={form.dirty} status={form.status} onSave={form.save} onCancel={form.cancel} onReset={form.resetToDefaults} />
    </Panel>
  )
}

function SecurityEvents() {
  const { data: events, error } = useSecurityEvents()
  if (error) return <StatusMessage tone="danger">Security events could not be loaded.</StatusMessage>
  if (!events) return <LoadingText>Loading security events…</LoadingText>

  return (
    <Panel title="Recent security events" description="Live VTE audit and execution records from /api/victor/tools.">
      {events.length === 0 ? (
        <EmptyState>No security events recorded.</EmptyState>
      ) : (
        <ol className="divide-y divide-border">
          {events.map((event) => (
            <li key={event.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
              <div className="min-w-0">
                <p className="text-sm font-medium">{event.event}</p>
                <p className="text-xs leading-relaxed text-muted-foreground text-pretty">{event.detail}</p>
              </div>
              <time className="shrink-0 text-xs text-subtle">{formatDisplayStamp(event.time)}</time>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  )
}
