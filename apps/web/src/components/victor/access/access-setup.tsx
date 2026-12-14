'use client'

import { useState } from 'react'
import type { FormEvent } from 'react'
import { victorAuth } from '@/lib/victor/services'
import { cn } from '@/lib/utils'
import { Button, Field, INPUT_CLASS, Panel, StatusMessage } from '../ui/primitives'
import { AccessFrame } from './access-frame'
import { PinDots } from './pin-dots'
import { PASSWORD_MIN_LENGTH, PIN_LENGTH, hasErrors, passwordStrength, validateSetup } from './access-rules'
import type { SetupValues } from './access-rules'
import { RecoveryKeyStep } from './recovery-key-step'

const EMPTY_VALUES: SetupValues = { password: '', confirmPassword: '', pin: '', confirmPin: '' }
const STRENGTH_BAR = ['bg-danger', 'bg-warning', 'bg-warning', 'bg-success', 'bg-success']

export function AccessSetup({ onComplete }: { onComplete: () => void }) {
  const [values, setValues] = useState<SetupValues>(EMPTY_VALUES)
  const [attempted, setAttempted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const [recoveryKey, setRecoveryKey] = useState<string | null>(null)

  const errors = validateSetup(values)
  const visibleErrors = attempted ? errors : {}
  const strength = passwordStrength(values.password)

  function update(field: keyof SetupValues, raw: string) {
    const isPin = field === 'pin' || field === 'confirmPin'
    const next = isPin ? raw.replace(/\D/g, '').slice(0, PIN_LENGTH) : raw
    setValues((current) => ({ ...current, [field]: next }))
    setServerError(null)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAttempted(true)
    if (hasErrors(errors)) return
    setSubmitting(true)
    setServerError(null)
    try {
      const result = await victorAuth.setupAccess({ password: values.password, pin: values.pin })
      setRecoveryKey(result.recoveryKey)
    } catch (caught) {
      setServerError(caught instanceof Error ? caught.message : 'Setup could not be completed.')
    } finally {
      setSubmitting(false)
    }
  }

  if (recoveryKey) {
    return <RecoveryKeyStep recoveryKey={recoveryKey} onComplete={onComplete} />
  }

  return (
    <AccessFrame
      title="Set up Victor access"
      description="Choose a password and a six-digit PIN. You will get a recovery key on the next step."
    >
      <Panel>
        <form onSubmit={handleSubmit} className="space-y-6" noValidate>
          <fieldset className="space-y-4">
            <legend className="mb-1 text-sm font-semibold">Password</legend>
            <Field
              label="New password"
              hint={`At least ${PASSWORD_MIN_LENGTH} characters. Mix letters, numbers or symbols for more strength.`}
              error={visibleErrors.password}
            >
              {(id, describedBy, invalid) => (
                <input
                  id={id}
                  type="password"
                  autoComplete="new-password"
                  value={values.password}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                  onChange={(event) => update('password', event.target.value)}
                  className={INPUT_CLASS}
                />
              )}
            </Field>
            <div aria-hidden="true" className="-mt-2 flex items-center gap-3">
              <div className="grid h-1.5 flex-1 grid-cols-4 gap-1">
                {[1, 2, 3, 4].map((segment) => (
                  <span
                    key={segment}
                    className={cn(
                      'rounded-full bg-surface-2 transition-colors duration-300',
                      strength.score >= segment && STRENGTH_BAR[strength.score],
                    )}
                  />
                ))}
              </div>
              <span className="min-w-20 text-right text-xs text-muted-foreground">{strength.label}</span>
            </div>
            <Field label="Confirm password" error={visibleErrors.confirmPassword}>
              {(id, describedBy, invalid) => (
                <input
                  id={id}
                  type="password"
                  autoComplete="new-password"
                  value={values.confirmPassword}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                  onChange={(event) => update('confirmPassword', event.target.value)}
                  className={INPUT_CLASS}
                />
              )}
            </Field>
          </fieldset>

          <fieldset className="space-y-4">
            <legend className="mb-1 text-sm font-semibold">Everyday PIN</legend>
            <Field label="New PIN" hint="Six digits for quick unlocking on this device." error={visibleErrors.pin}>
              {(id, describedBy, invalid) => (
                <>
                  <input
                    id={id}
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={PIN_LENGTH}
                    value={values.pin}
                    aria-describedby={describedBy}
                    aria-invalid={invalid || undefined}
                    onChange={(event) => update('pin', event.target.value)}
                    className={cn(INPUT_CLASS, 'text-center font-mono tracking-[0.5em]')}
                  />
                  <PinDots length={PIN_LENGTH} filled={values.pin.length} />
                </>
              )}
            </Field>
            <Field label="Confirm PIN" error={visibleErrors.confirmPin}>
              {(id, describedBy, invalid) => (
                <input
                  id={id}
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={PIN_LENGTH}
                  value={values.confirmPin}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                  onChange={(event) => update('confirmPin', event.target.value)}
                  className={cn(INPUT_CLASS, 'text-center font-mono tracking-[0.5em]')}
                />
              )}
            </Field>
          </fieldset>

          {serverError && <StatusMessage tone="danger">{serverError}</StatusMessage>}
          {attempted && hasErrors(errors) && (
            <StatusMessage tone="danger">Fix the highlighted fields to continue.</StatusMessage>
          )}
          <div className="flex justify-end">
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? 'Setting up…' : 'Set up access'}
            </Button>
          </div>
        </form>
      </Panel>
    </AccessFrame>
  )
}
