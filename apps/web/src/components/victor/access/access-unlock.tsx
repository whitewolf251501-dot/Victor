'use client'

import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { victorAuth } from '@/lib/victor/services'
import { Button, Field, INPUT_CLASS, Panel, Segmented, StatusMessage } from '../ui/primitives'
import { cn } from '@/lib/utils'
import { AccessFrame } from './access-frame'
import { LOCKOUT_SECONDS, PIN_LENGTH, remainingSeconds } from './access-rules'
import { PinDots } from './pin-dots'

type UnlockMethod = 'pin' | 'password' | 'recovery'

const METHOD_OPTIONS: { value: UnlockMethod; label: string }[] = [
  { value: 'pin', label: 'PIN' },
  { value: 'password', label: 'Password' },
  { value: 'recovery', label: 'Recovery key' },
]

const METHOD_HELP: Record<UnlockMethod, string> = {
  pin: 'Your six-digit everyday PIN.',
  password: 'The password you chose during setup.',
  recovery: 'The recovery key you saved during setup. Hyphens are optional.',
}

export function AccessUnlock({ lockedUntil, onUnlock }: { lockedUntil: number | null; onUnlock: () => void }) {
  const [method, setMethod] = useState<UnlockMethod>('pin')
  const [secret, setSecret] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [lockEnd, setLockEnd] = useState<number | null>(lockedUntil)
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

  function selectMethod(next: UnlockMethod) {
    setMethod(next)
    setSecret('')
    setMessage(null)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isLocked || submitting || !secret) return
    setSubmitting(true)
    setMessage(null)
    try {
      const result =
        method === 'pin'
          ? await victorAuth.unlockWithPin(secret)
          : method === 'password'
            ? await victorAuth.unlockWithPassword(secret)
            : await victorAuth.verifyRecoveryKey(secret)

      if (result.ok) {
        onUnlock()
        return
      }
      setSecret('')
      if (result.reason === 'locked') {
        setNow(Date.now())
        setLockEnd(result.lockedUntil)
        setMessage(null)
      } else if (result.reason === 'invalid') {
        const left = result.remainingAttempts
        setMessage(`That did not match. ${left} ${left === 1 ? 'attempt' : 'attempts'} left before a short lock.`)
      } else {
        setMessage('Access is not set up in this session. Reload the page to begin setup.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const inputId = 'unlock-secret'
  const label = method === 'pin' ? 'PIN' : method === 'password' ? 'Password' : 'Recovery key'

  return (
    <AccessFrame title="Unlock Victor" description="Choose how you want to unlock. Your PIN is the quickest route.">
      <Panel>
        <div className="mb-5 flex justify-center">
          <Segmented label="Unlock method" options={METHOD_OPTIONS} value={method} onChange={selectMethod} />
        </div>
        <form onSubmit={handleSubmit} className="space-y-5">
          <Field label={label} hint={METHOD_HELP[method]}>
            {(id, describedBy) => (
              <>
                <input
                  id={id || inputId}
                  type={method === 'recovery' ? 'text' : 'password'}
                  inputMode={method === 'pin' ? 'numeric' : undefined}
                  maxLength={method === 'pin' ? PIN_LENGTH : undefined}
                  autoComplete={method === 'password' ? 'current-password' : 'off'}
                  autoCapitalize="characters"
                  spellCheck={false}
                  value={secret}
                  disabled={isLocked}
                  aria-describedby={describedBy}
                  onChange={(event) =>
                    setSecret(method === 'pin' ? event.target.value.replace(/\D/g, '').slice(0, PIN_LENGTH) : event.target.value)
                  }
                  className={cn(
                    INPUT_CLASS,
                    method === 'pin' && 'text-center font-mono tracking-[0.5em]',
                    method === 'recovery' && 'font-mono uppercase tracking-wider',
                  )}
                />
                {method === 'pin' && <PinDots length={PIN_LENGTH} filled={secret.length} />}
              </>
            )}
          </Field>

          {isLocked && (
            <div className="space-y-2 rounded-xl border border-danger/30 bg-danger/10 p-4">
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
                  style={{ width: `${(remainingMs / (LOCKOUT_SECONDS * 1000)) * 100}%` }}
                />
              </div>
            </div>
          )}
          {!isLocked && message && <StatusMessage tone="danger">{message}</StatusMessage>}

          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground text-pretty">
              {method === 'recovery' ? 'No recovery key? It cannot be reset from here.' : 'Forgot it? Use the recovery key.'}
            </p>
            <Button type="submit" variant="primary" disabled={isLocked || submitting || !secret}>
              {submitting ? 'Checking…' : 'Unlock'}
            </Button>
          </div>
        </form>
      </Panel>
    </AccessFrame>
  )
}
