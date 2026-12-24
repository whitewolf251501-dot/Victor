'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { CheckCircle2, Package, Power, RefreshCw, Trash2, Upload, XCircle } from 'lucide-react'
import type { InstalledPackState } from '@victor/core'
import { Badge, Button, LoadingText, Panel, StatusMessage } from '../ui/primitives'

const STATUS_BADGE: Record<InstalledPackState['status'], { label: string; tone: 'cyan' | 'warning' | 'neutral' | 'danger' }> = {
  functional: { label: 'Functional', tone: 'cyan' },
  degraded: { label: 'Degraded', tone: 'warning' },
  inactive: { label: 'Inactive', tone: 'neutral' },
  failed_checks: { label: 'Failed Checks', tone: 'danger' },
}

export function PowerPacksPanel() {
  const [packs, setPacks] = useState<InstalledPackState[] | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const loadPacks = useCallback(async () => {
    try {
      const res = await fetch('/api/victor/packs', { cache: 'no-store' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Failed to load Power Packs.')
      setPacks(Array.isArray(data.packs) ? data.packs : [])
      setError(null)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load Power Packs.')
    }
  }, [])

  useEffect(() => {
    void loadPacks()
  }, [loadPacks])

  async function runPackAction(action: 'activate' | 'deactivate' | 'verify' | 'remove', packId: string) {
    setBusyId(packId)
    setError(null)
    try {
      const res = await fetch('/api/victor/packs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, packId }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || `Could not ${action} pack.`)
      setPacks(Array.isArray(data.packs) ? data.packs : [])
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Pack action failed.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleZipUpload(file: File | undefined) {
    if (!file) return
    setBusyId('upload')
    setError(null)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await fetch('/api/victor/packs', { method: 'POST', body: fd })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Pack installation failed.')
      setPacks(Array.isArray(data.packs) ? data.packs : [])
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Pack installation failed.')
    } finally {
      setBusyId(null)
    }
  }

  if (!packs) return <LoadingText>Verifying Power Packs…</LoadingText>

  return (
    <Panel
      title="Modular Power Packs"
      description="Versioned capability packs with dependency checks, permissions, and live engine verification."
      action={
        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".zip"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              void handleZipUpload(f)
            }}
          />
          <Button
            variant="primary"
            disabled={busyId === 'upload'}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="size-4" />
            {busyId === 'upload' ? 'Installing…' : 'Install .zip Pack'}
          </Button>
        </div>
      }
    >
      {error && (
        <div className="mb-4">
          <StatusMessage tone="danger">{error}</StatusMessage>
        </div>
      )}
      <ul className="space-y-3">
        {packs.map((pack) => {
          const badge = STATUS_BADGE[pack.status]
          const busy = busyId === pack.manifest.id
          return (
            <li key={pack.manifest.id} className="rounded-xl border border-border bg-surface-2/60 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Package className="size-4 text-primary" />
                    <p className="font-medium text-foreground">{pack.manifest.name}</p>
                    <span className="font-mono text-xs text-subtle">v{pack.manifest.version}</span>
                    <Badge tone={badge.tone}>{badge.label}</Badge>
                    <Badge tone="neutral">{pack.manifest.family}</Badge>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{pack.manifest.description}</p>
                  {pack.manifest.dependencies.length > 0 && (
                    <p className="mt-1 text-xs text-subtle">
                      Depends on: {pack.manifest.dependencies.map((d) => `${d.packId} (>=${d.minVersion})`).join(', ')}
                    </p>
                  )}
                  {pack.manifest.permissions.length > 0 && (
                    <p className="mt-0.5 text-xs text-subtle">
                      Permissions: {pack.manifest.permissions.join(', ')}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void runPackAction('verify', pack.manifest.id)}
                    aria-label={`Re-verify ${pack.manifest.name}`}
                  >
                    <RefreshCw className="size-3.5" />
                    Verify
                  </Button>
                  <Button
                    variant={pack.enabled ? 'ghost' : 'primary'}
                    disabled={busy}
                    onClick={() => void runPackAction(pack.enabled ? 'deactivate' : 'activate', pack.manifest.id)}
                  >
                    <Power className="size-3.5" />
                    {pack.enabled ? 'Deactivate' : 'Activate'}
                  </Button>
                  {!pack.manifest.isCore && (
                    <Button
                      variant="danger"
                      disabled={busy}
                      onClick={() => void runPackAction('remove', pack.manifest.id)}
                      aria-label={`Remove ${pack.manifest.name}`}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  )}
                </div>
              </div>

              {pack.verification.checks.length > 0 && (
                <div className="mt-3 grid gap-1.5 border-t border-border/60 pt-2.5 sm:grid-cols-2">
                  {pack.verification.checks.map((chk) => (
                    <div key={chk.name} className="flex items-start gap-1.5 text-xs">
                      {chk.passed ? (
                        <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-primary" />
                      ) : (
                        <XCircle className="mt-0.5 size-3.5 shrink-0 text-danger" />
                      )}
                      <span className="text-muted-foreground">
                        <strong className="font-mono text-foreground">{chk.name}</strong>: {chk.detail}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}
