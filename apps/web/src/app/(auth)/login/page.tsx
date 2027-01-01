'use client'

import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'
import { AccessFrame } from '@/components/victor/access/access-frame'
import {
  LOCKOUT_SECONDS,
  PASSWORD_MIN_LENGTH,
  PIN_LENGTH,
  hasErrors,
  passwordStrength,
  remainingSeconds,
  validateSetup,
  type SetupValues,
} from '@/components/victor/access/access-rules'
import { PinDots } from '@/components/victor/access/pin-dots'
import { RecoveryKeyStep } from '@/components/victor/access/recovery-key-step'
import { Button, Field, INPUT_CLASS, Panel, Segmented, StatusMessage } from '@/components/victor/ui/primitives'

interface OwnerAuthStatus {
  configured: boolean
  authenticated: boolean
  trustedDevice: boolean
  screenLocked: boolean
  bootstrapEnvConfigured: boolean
  passwordLockedUntil: number | null
  pinLockedUntil: number | null
}

type LoginMethod = 'password' | 'pin' | 'recovery'

const METHOD_OPTIONS: { value: LoginMethod; label: string }[] = [
  { value: 'password', label: 'Master Password' },
  { value: 'pin', label: 'PIN Unlock' },
  { value: 'recovery', label: 'Recovery' },
]

const EMPTY_SETUP: SetupValues = { password: '', confirmPassword: '', pin: '', confirmPin: '' }
const STRENGTH_BAR = ['bg-danger', 'bg-warning', 'bg-warning', 'bg-success', 'bg-success']

export default function LoginPage() {
  const router = useRouter()
  const [status, setStatus] = useState<OwnerAuthStatus | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/owner/status', { cache: 'no-store' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setLoadError(data.error || 'Unable to reach Victor authentication service.')
        return
      }
      setStatus(data as OwnerAuthStatus)
      setLoadError(null)
    } catch {
      setLoadError('Unable to reach Victor authentication service.')
    }
  }, [])

  useEffect(() => {
    void loadStatus()
  }, [loadStatus])

  if (loadError) {
    return (
      <AccessFrame title="Victor Authentication" description="Server connection issue.">
        <Panel>
          <StatusMessage tone="danger">{loadError}</StatusMessage>
          <div className="mt-4 flex justify-end">
            <Button type="button" onClick={() => void loadStatus()}>
              Retry
            </Button>
          </div>
        </Panel>
      </AccessFrame>
    )
  }

  if (!status) {
    return (
      <AccessFrame title="Victor" description="Checking owner authentication status…">
        <Panel>
          <p role="status" className="text-sm text-muted-foreground">
            Connecting to Victor Core…
          </p>
        </Panel>
      </AccessFrame>
    )
  }

  if (!status.configured) {
    return (
      <FirstTimeSetupView
        status={status}
        onComplete={() => {
          router.replace('/command')
          router.refresh()
        }}
      />
    )
  }

  return (
    <OwnerSignInView
      status={status}
      onSuccess={() => {
        router.replace('/command')
        router.refresh()
      }}
    />
  )
}

function FirstTimeSetupView({
  status,
  onComplete,
}: {
  status: OwnerAuthStatus
  onComplete: () => void
}) {
  const [bootstrapToken, setBootstrapToken] = useState('')
  const [values, setValues] = useState<SetupValues>(EMPTY_SETUP)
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
    if (!status.authenticated && !bootstrapToken.trim()) {
      setServerError('Enter the owner bootstrap authorization code.')
      return
    }

    setSubmitting(true)
    setServerError(null)
    try {
      const res = await fetch('/api/auth/owner/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: values.password,
          pin: values.pin,
          bootstrapToken: bootstrapToken.trim() || undefined,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setServerError(data.error || 'First-time setup failed.')
        return
      }
      setRecoveryKey(data.recoveryKey)
    } catch {
      setServerError('Failed to reach Victor setup service.')
    } finally {
      setSubmitting(false)
    }
  }

  if (recoveryKey) {
    return <RecoveryKeyStep recoveryKey={recoveryKey} onComplete={onComplete} />
  }

  return (
    <AccessFrame
      title="Initialize Victor Owner Access"
      description="Create your Master Password and 6-digit quick-unlock PIN. This runs once and preserves all existing Victor data."
    >
      <Panel>
        <form onSubmit={handleSubmit} className="space-y-6" noValidate>
          {!status.authenticated && (
            <Field
              label="Owner Bootstrap Code"
              hint={
                status.bootstrapEnvConfigured
                  ? 'Enter VICTOR_BOOTSTRAP_TOKEN from your server environment.'
                  : 'Enter the one-time bootstrap code printed in your Victor server console.'
              }
            >
              {(id, describedBy) => (
                <input
                  id={id}
                  type="password"
                  autoComplete="off"
                  value={bootstrapToken}
                  aria-describedby={describedBy}
                  onChange={(e) => {
                    setBootstrapToken(e.target.value)
                    setServerError(null)
                  }}
                  placeholder="Required to claim this installation"
                  className={cn(INPUT_CLASS, 'font-mono tracking-wider')}
                />
              )}
            </Field>
          )}

          <fieldset className="space-y-4">
            <legend className="mb-1 text-sm font-semibold">Master Password</legend>
            <Field
              label="New Master Password"
              hint={`At least ${PASSWORD_MIN_LENGTH} characters. Used on new devices and signed-out sessions.`}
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
                  onChange={(e) => update('password', e.target.value)}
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
            <Field label="Confirm Master Password" error={visibleErrors.confirmPassword}>
              {(id, describedBy, invalid) => (
                <input
                  id={id}
                  type="password"
                  autoComplete="new-password"
                  value={values.confirmPassword}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                  onChange={(e) => update('confirmPassword', e.target.value)}
                  className={INPUT_CLASS}
                />
              )}
            </Field>
          </fieldset>

          <fieldset className="space-y-4">
            <legend className="mb-1 text-sm font-semibold">Quick-Unlock PIN</legend>
            <Field
              label="New 6-digit PIN"
              hint="Used for quick unlock only on trusted devices where you have already signed in."
              error={visibleErrors.pin}
            >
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
                    onChange={(e) => update('pin', e.target.value)}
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
                  onChange={(e) => update('confirmPin', e.target.value)}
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
              {submitting ? 'Initializing…' : 'Complete owner setup'}
            </Button>
          </div>
        </form>
      </Panel>
    </AccessFrame>
  )
}

function OwnerSignInView({
  status,
  onSuccess,
}: {
  status: OwnerAuthStatus
  onSuccess: () => void
}) {
  const [method, setMethod] = useState<LoginMethod>(status.trustedDevice ? 'pin' : 'password')
  const [password, setPassword] = useState('')
  const [pin, setPin] = useState('')
  const [recoveryKey, setRecoveryKey] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [newPin, setNewPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [rotatedKey, setRotatedKey] = useState<string | null>(null)

  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [lockEnd, setLockEnd] = useState<number | null>(
    method === 'pin' ? status.pinLockedUntil : status.passwordLockedUntil,
  )
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (lockEnd === null) return
    const timer = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(timer)
  }, [lockEnd])

  const remainingMs = lockEnd === null ? 0 : Math.max(0, lockEnd - now)
  const isLocked = remainingMs > 0
  const seconds = lockEnd === null ? 0 : remainingSeconds(lockEnd, now)

  useEffect(() => {
    if (lockEnd !== null && !isLocked) setLockEnd(null)
  }, [lockEnd, isLocked])

  function selectMethod(next: LoginMethod) {
    setMethod(next)
    setMessage(null)
    setPassword('')
    setPin('')
    setLockEnd(next === 'pin' ? status.pinLockedUntil : status.passwordLockedUntil)
  }

  async function handleLoginSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isLocked || submitting) return
    setSubmitting(true)
    setMessage(null)
    try {
      const payload = method === 'pin' ? { method: 'pin', pin } : { method: 'password', password }
      const res = await fetch('/api/auth/owner/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.ok) {
        onSuccess()
        return
      }
      setPassword('')
      setPin('')
      if (data.reason === 'locked' && typeof data.lockedUntil === 'number') {
        setNow(Date.now())
        setLockEnd(data.lockedUntil)
      } else if (typeof data.remainingAttempts === 'number') {
        setMessage(`${data.error || 'Invalid credentials.'} ${data.remainingAttempts} attempt(s) left.`)
      } else {
        setMessage(data.error || 'Authentication failed.')
      }
    } catch {
      setMessage('Network error: could not reach Victor auth server. Check your connection and try again.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleRecoverSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    const errors = validateSetup({
      password: newPassword,
      confirmPassword,
      pin: newPin,
      confirmPin,
    })
    if (!recoveryKey.trim()) {
      setMessage('Enter your one-time recovery key.')
      return
    }
    if (hasErrors(errors)) {
      setMessage(Object.values(errors)[0] || 'Check the new password and PIN fields.')
      return
    }

    setSubmitting(true)
    setMessage(null)
    try {
      const res = await fetch('/api/auth/owner/recover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recoveryKey, newPassword, newPin }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.recoveryKey) {
        setRotatedKey(data.recoveryKey)
        return
      }
      if (data.reason === 'locked' && typeof data.lockedUntil === 'number') {
        setNow(Date.now())
        setLockEnd(data.lockedUntil)
      } else {
        setMessage(data.error || 'Recovery failed.')
      }
    } catch {
      setMessage('Network error: could not reach Victor recovery server. Check your connection and try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (rotatedKey) {
    return <RecoveryKeyStep recoveryKey={rotatedKey} onComplete={onSuccess} />
  }

  return (
    <AccessFrame
      title={status.screenLocked ? 'Victor Locked' : 'Unlock Victor'}
      description={
        status.trustedDevice
          ? 'This device is trusted for 6-digit PIN quick unlock or Master Password.'
          : 'Enter your Master Password to authenticate this device.'
      }
    >
      <Panel>
        <div className="mb-5 flex justify-center">
          <Segmented label="Authentication method" options={METHOD_OPTIONS} value={method} onChange={selectMethod} />
        </div>

        {isLocked && (
          <div className="mb-4 space-y-2 rounded-xl border border-danger/30 bg-danger/10 p-4">
            <p role="status" className="text-sm text-danger">
              Too many attempts. Try again in {seconds} {seconds === 1 ? 'second' : 'seconds'}.
            </p>
            <div
              role="progressbar"
              aria-label="Lockout time remaining"
              aria-valuemin={0}
              aria-valuemax={LOCKOUT_SECONDS}
              aria-valuenow={seconds}
              className="h-1.5 overflow-hidden rounded-full bg-surface-2"
            >
              <div
                className="h-full rounded-full bg-danger transition-[width] duration-300 ease-linear"
                style={{ width: `${Math.min(100, (remainingMs / (LOCKOUT_SECONDS * 1000)) * 100)}%` }}
              />
            </div>
          </div>
        )}
        {!isLocked && message && (
          <div className="mb-4">
            <StatusMessage tone="danger">{message}</StatusMessage>
          </div>
        )}

        {method === 'password' && (
          <form onSubmit={handleLoginSubmit} className="space-y-5">
            <Field label="Master Password" hint="Authenticates your owner session across laptop and mobile.">
              {(id, describedBy) => (
                <input
                  id={id}
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  disabled={isLocked}
                  aria-describedby={describedBy}
                  onChange={(e) => setPassword(e.target.value)}
                  className={INPUT_CLASS}
                />
              )}
            </Field>
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">HttpOnly session · Argon2/scrypt verified</p>
              <Button type="submit" variant="primary" disabled={isLocked || submitting || !password}>
                {submitting ? 'Verifying…' : 'Sign in'}
              </Button>
            </div>
          </form>
        )}

        {method === 'pin' && (
          <form onSubmit={handleLoginSubmit} className="space-y-5">
            {!status.trustedDevice && (
              <StatusMessage tone="warning">
                This browser is not yet trusted for PIN quick unlock. Sign in with your Master Password first.
              </StatusMessage>
            )}
            <Field label="6-digit PIN" hint="Quick unlock on a trusted device.">
              {(id, describedBy) => (
                <>
                  <input
                    id={id}
                    type="password"
                    inputMode="numeric"
                    maxLength={PIN_LENGTH}
                    autoComplete="off"
                    value={pin}
                    disabled={isLocked || !status.trustedDevice}
                    aria-describedby={describedBy}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, PIN_LENGTH))}
                    className={cn(INPUT_CLASS, 'text-center font-mono tracking-[0.5em]')}
                  />
                  <PinDots length={PIN_LENGTH} filled={pin.length} />
                </>
              )}
            </Field>
            <div className="flex justify-end">
              <Button
                type="submit"
                variant="primary"
                disabled={isLocked || submitting || !status.trustedDevice || pin.length !== PIN_LENGTH}
              >
                {submitting ? 'Checking…' : 'Unlock with PIN'}
              </Button>
            </div>
          </form>
        )}

        {method === 'recovery' && (
          <form onSubmit={handleRecoverSubmit} className="space-y-4">
            <Field label="One-time Recovery Key" hint="The key generated during first-time setup. Hyphens optional.">
              {(id, describedBy) => (
                <input
                  id={id}
                  type="text"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  value={recoveryKey}
                  aria-describedby={describedBy}
                  onChange={(e) => setRecoveryKey(e.target.value)}
                  className={cn(INPUT_CLASS, 'font-mono uppercase tracking-wider')}
                />
              )}
            </Field>
            <Field label="New Master Password" hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}>
              {(id, describedBy) => (
                <input
                  id={id}
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  aria-describedby={describedBy}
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
            <Field label="New 6-digit PIN">
              {(id) => (
                <input
                  id={id}
                  type="password"
                  inputMode="numeric"
                  maxLength={PIN_LENGTH}
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, PIN_LENGTH))}
                  className={cn(INPUT_CLASS, 'text-center font-mono tracking-[0.5em]')}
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
                  className={cn(INPUT_CLASS, 'text-center font-mono tracking-[0.5em]')}
                />
              )}
            </Field>
            <div className="flex justify-end">
              <Button type="submit" variant="primary" disabled={submitting}>
                {submitting ? 'Recovering…' : 'Recover & rotate key'}
              </Button>
            </div>
          </form>
        )}
      </Panel>
    </AccessFrame>
  )
}
