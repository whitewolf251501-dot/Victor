'use client'

import { useEffect, useState } from 'react'
import { Download, Copy, Check, TriangleAlert } from 'lucide-react'
import { Button, Panel, StatusMessage } from '../ui/primitives'
import { AccessFrame } from './access-frame'

export function RecoveryKeyStep({ recoveryKey, onComplete }: { recoveryKey: string; onComplete: () => void }) {
  const [confirmed, setConfirmed] = useState(false)
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const [downloaded, setDownloaded] = useState(false)

  useEffect(() => {
    if (confirmed) return
    function warnBeforeLeaving(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warnBeforeLeaving)
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving)
  }, [confirmed])

  async function copyKey() {
    try {
      await navigator.clipboard.writeText(recoveryKey)
      setCopyState('copied')
    } catch {
      setCopyState('failed')
    }
  }

  function downloadKey() {
    const contents = [
      'Victor recovery key',
      '',
      recoveryKey,
      '',
      'Keep this file somewhere private. Victor displays this recovery key once and stores only a cryptographic hash server-side.',
    ].join('\n')
    const url = URL.createObjectURL(new Blob([contents], { type: 'text/plain' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'victor-recovery-key.txt'
    link.click()
    URL.revokeObjectURL(url)
    setDownloaded(true)
  }

  const savedOutsideApp = copyState === 'copied' || downloaded

  return (
    <AccessFrame title="Save your recovery key" description="It is the only way back in if you forget both your password and PIN.">
      <Panel>
        <div role="note" className="mb-5 flex gap-3 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm text-warning">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <p className="leading-relaxed text-pretty">
            This key is shown once. If you reload or leave this page before continuing, it cannot be shown again and you
            would need to set up access from the beginning.
          </p>
        </div>

        <code className="block break-all select-all rounded-xl border border-border bg-background p-4 font-mono text-base tracking-wider text-primary">
          {recoveryKey}
        </code>

        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="secondary" onClick={copyKey}>
            {copyState === 'copied' ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
            {copyState === 'copied' ? 'Copied' : 'Copy key'}
          </Button>
          <Button variant="secondary" onClick={downloadKey}>
            <Download aria-hidden="true" className="size-4" />
            Download as text file
          </Button>
        </div>
        <div className="mt-2 min-h-5">
          {copyState === 'failed' && (
            <StatusMessage tone="danger">Copy was blocked. Select the key above or download it instead.</StatusMessage>
          )}
          {!savedOutsideApp && copyState !== 'failed' && (
            <StatusMessage>You have not copied or downloaded the key yet.</StatusMessage>
          )}
        </div>

        <label className="mt-5 flex items-start gap-3 rounded-xl border border-border bg-surface-2/60 p-4 text-sm leading-relaxed">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
            className="mt-0.5 size-5 shrink-0 accent-primary"
          />
          <span>I have stored this recovery key somewhere safe and understand it will not be shown again.</span>
        </label>

        <div className="mt-5 flex justify-end">
          <Button variant="primary" disabled={!confirmed} onClick={onComplete}>
            Continue to Victor
          </Button>
        </div>
      </Panel>
    </AccessFrame>
  )
}
