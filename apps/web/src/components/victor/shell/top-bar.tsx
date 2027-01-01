import { useEffect, useState } from 'react'
import { Lock, LogOut } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { WORKSPACES } from '@/lib/victor/modules'
import type { WorkspaceId } from '@/lib/victor/types'
import { cn } from '@/lib/utils'
import { Badge } from '../ui/primitives'
import { VictorMark } from '../victor-mark'

const SHORT_LABEL: Record<WorkspaceId, string> = { command: 'Command', studio: 'Studio' }

export function TopBar({
  workspace,
  onSelectWorkspace,
  onLock,
}: {
  workspace: WorkspaceId
  onSelectWorkspace: (workspace: WorkspaceId) => void
  onLock: () => void
}) {
  const router = useRouter()
  const workspaceIds = Object.keys(WORKSPACES) as WorkspaceId[]
  const [health, setHealth] = useState<'checking' | 'online' | 'offline'>('checking')

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    async function checkHealth() {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (active) setHealth('offline')
        return
      }
      try {
        const res = await fetch('/api/victor/gateway', {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal,
        })
        if (active) setHealth(res.ok ? 'online' : 'offline')
      } catch {
        if (active && !controller.signal.aborted) setHealth('offline')
      }
    }
    void checkHealth()
    const onOnline = () => void checkHealth()
    const onOffline = () => { if (active) setHealth('offline') }
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      active = false
      controller.abort()
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  async function handleSignOut() {
    await fetch('/api/auth/owner/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ forgetDevice: false }),
    }).catch(() => {})
    router.replace('/login')
    router.refresh()
  }

  const badgeTone = health === 'online' ? 'success' : health === 'offline' ? 'danger' : 'neutral'
  const badgeFull =
    health === 'online' ? 'Victor Core · Online' : health === 'offline' ? 'Victor Core · Offline' : 'Victor Core · Checking'
  const badgeShort =
    health === 'online' ? 'Online' : health === 'offline' ? 'Offline' : 'Checking'

  return (
    <header className="glass-panel sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border px-3 sm:px-5">
      <VictorMark />
      <span aria-hidden="true" className="hidden h-5 w-px bg-border min-[720px]:block" />
      <Badge tone={badgeTone}>
        <span className="hidden min-[720px]:inline">{badgeFull}</span>
        <span className="min-[720px]:hidden">{badgeShort}</span>
      </Badge>
      <div role="group" aria-label="Workspace" className="ml-auto flex items-center gap-1 rounded-full border border-border bg-surface-2/80 p-1">
        {workspaceIds.map((id) => {
          const selected = id === workspace
          return (
            <button
              key={id}
              type="button"
              aria-pressed={selected}
              aria-label={WORKSPACES[id].label}
              onClick={() => onSelectWorkspace(id)}
              className={cn(
                'min-h-9 rounded-full px-3 text-sm font-medium transition-colors',
                selected
                  ? 'bg-primary text-primary-foreground shadow-[0_0_18px_-6px_var(--primary)]'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <span aria-hidden="true" className="sm:hidden">
                {SHORT_LABEL[id]}
              </span>
              <span aria-hidden="true" className="hidden sm:inline">
                {WORKSPACES[id].label}
              </span>
            </button>
          )
        })}
      </div>
      <button
        type="button"
        onClick={onLock}
        aria-label="Lock Victor"
        className="inline-flex min-h-9 items-center gap-2 rounded-full border border-border px-3 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <Lock aria-hidden="true" className="size-4" />
        <span className="hidden sm:inline">Lock</span>
      </button>
      <button
        type="button"
        onClick={() => void handleSignOut()}
        aria-label="Sign out"
        className="inline-flex min-h-9 items-center gap-2 rounded-full border border-border px-3 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <LogOut aria-hidden="true" className="size-4" />
        <span className="hidden md:inline">Sign out</span>
      </button>
    </header>
  )
}
