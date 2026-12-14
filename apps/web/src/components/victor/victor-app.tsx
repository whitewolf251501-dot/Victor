'use client'

import { useRouter } from 'next/navigation'
import { AppShell } from './shell/app-shell'

export function VictorApp() {
  const router = useRouter()

  async function handleLock() {
    await fetch('/api/auth/owner/lock', { method: 'POST' }).catch(() => {})
    router.replace('/login')
    router.refresh()
  }

  return <AppShell onLock={() => void handleLock()} />
}
