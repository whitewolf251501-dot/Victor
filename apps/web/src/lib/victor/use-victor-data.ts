'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { DEFAULT_SETTINGS } from './default-settings'
import { victorAuth, victorData } from './services'
import type { SettingsSection, VictorSettings } from './types'

interface CacheEntry<T> {
  data?: T
  error?: unknown
  promise?: Promise<T>
  stale?: boolean
}

const cache = new Map<string, CacheEntry<unknown>>()
const listeners = new Map<string, Set<() => void>>()

function notify(key: string) {
  const subs = listeners.get(key)
  if (!subs) return
  subs.forEach((cb) => cb())
}

export async function mutate(key: string): Promise<void> {
  const existing = cache.get(key)
  if (existing && existing.data !== undefined) {
    // Keep existing data visible (stale-while-revalidate) instead of wiping cache and flashing loading states
    cache.set(key, { data: existing.data, stale: true })
  } else {
    cache.delete(key)
  }
  notify(key)
}

function useVictorQuery<T>(key: string | null, fetcher: () => Promise<T>) {
  const fetcherRef = useRef(fetcher)
  fetcherRef.current = fetcher

  const [, setTick] = useState(0)

  const load = useCallback(async (targetKey: string) => {
    const existing = cache.get(targetKey) as CacheEntry<T> | undefined
    if (existing?.promise) return existing.promise
    const promise = fetcherRef
      .current()
      .then((data) => {
        cache.set(targetKey, { data })
        notify(targetKey)
        return data
      })
      .catch((error) => {
        cache.set(targetKey, { error })
        notify(targetKey)
        throw error
      })
    cache.set(targetKey, { ...existing, promise })
    return promise
  }, [])

  useEffect(() => {
    if (!key) return
    let subs = listeners.get(key)
    if (!subs) {
      subs = new Set()
      listeners.set(key, subs)
    }
    const onUpdate = () => {
      setTick((t) => t + 1)
      const current = cache.get(key)
      if (!current || current.stale || (!current.data && !current.error && !current.promise)) {
        void load(key).catch(() => {})
      }
    }
    subs.add(onUpdate)

    const entry = cache.get(key)
    if (!entry || (!entry.data && !entry.error && !entry.promise)) {
      void load(key).catch(() => {})
    }

    return () => {
      subs?.delete(onUpdate)
      if (subs && subs.size === 0) {
        listeners.delete(key)
      }
    }
  }, [key, load])

  const entry = key ? (cache.get(key) as CacheEntry<T> | undefined) : undefined
  const isLoading = Boolean(key && entry?.data === undefined && entry?.error === undefined)

  return {
    data: entry?.data,
    error: entry?.error,
    isLoading,
  }
}

export const KEYS = {
  access: 'victor:access',
  tasks: 'victor:tasks',
  schedule: 'victor:schedule',
  conversations: 'victor:conversations',
  messages: 'victor:messages',
  memories: 'victor:memories',
  knowledge: 'victor:knowledge',
  devices: 'victor:devices',
  agents: 'victor:agents',
  delegation: 'victor:delegation',
  approvals: 'victor:approvals',
  capabilities: 'victor:capabilities',
  workflows: 'victor:workflows',
  integrations: 'victor:integrations',
  security: 'victor:security',
  configChanges: 'victor:config-changes',
  settings: 'victor:settings',
} as const

export const messagesKey = (conversationId: string) => `${KEYS.messages}:${conversationId}`

export function refresh(...keys: string[]) {
  return Promise.all(keys.map((key) => mutate(key)))
}

export const useAccessStatus = () => useVictorQuery(KEYS.access, () => victorAuth.getAccessStatus())

export const useTasks = () => useVictorQuery(KEYS.tasks, () => victorData.listTasks())
export const useSchedule = () => useVictorQuery(KEYS.schedule, () => victorData.listSchedule())
export const useConversations = () =>
  useVictorQuery(KEYS.conversations, () => victorData.listConversations())

export const useMessages = (conversationId: string | null) =>
  useVictorQuery(
    conversationId ? messagesKey(conversationId) : null,
    () => victorData.listMessages(conversationId as string),
  )

export const useMemories = () => useVictorQuery(KEYS.memories, () => victorData.listMemories())
export const useKnowledge = () => useVictorQuery(KEYS.knowledge, () => victorData.listKnowledge())
export const useDevices = () => useVictorQuery(KEYS.devices, () => victorData.listDevices())
export const useAgents = () => useVictorQuery(KEYS.agents, () => victorData.listAgents())
export const useDelegationEvents = () =>
  useVictorQuery(KEYS.delegation, () => victorData.listDelegationEvents())
export const useApprovals = () => useVictorQuery(KEYS.approvals, () => victorData.listApprovals())
export const useCapabilities = () =>
  useVictorQuery(KEYS.capabilities, () => victorData.listCapabilities())
export const useWorkflows = () => useVictorQuery(KEYS.workflows, () => victorData.listWorkflows())
export const useIntegrations = () =>
  useVictorQuery(KEYS.integrations, () => victorData.listIntegrations())
export const useSecurityEvents = () =>
  useVictorQuery(KEYS.security, () => victorData.listSecurityEvents())
export const useConfigChanges = () =>
  useVictorQuery(KEYS.configChanges, () => victorData.listConfigChanges())
export const useSettings = () => useVictorQuery(KEYS.settings, () => victorData.getSettings())

const isEqualValue = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right)

export function useSettingsDraft<S extends SettingsSection>(section: S, saved: VictorSettings[S]) {
  const [baseline, setBaseline] = useState<VictorSettings[S]>(saved)
  const [draft, setDraft] = useState<VictorSettings[S]>(saved)
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const dirty = !isEqualValue(draft, baseline)

  function patch(changes: Partial<VictorSettings[S]>) {
    setDraft((current) => ({ ...current, ...changes }) as VictorSettings[S])
    setStatus('idle')
  }

  function cancel() {
    setDraft(baseline)
    setStatus('idle')
  }

  function resetToDefaults() {
    setDraft(structuredClone(DEFAULT_SETTINGS[section]))
    setStatus('idle')
  }

  async function save() {
    setStatus('saving')
    try {
      await victorData.updateSettings(section, draft)
      setBaseline(draft)
      await refresh(KEYS.settings)
      setStatus('saved')
    } catch {
      setStatus('error')
    }
  }

  return { draft, dirty, status, patch, cancel, resetToDefaults, save }
}
