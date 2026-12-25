'use client'

import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, Eye, EyeOff, PlugZap, Trash2 } from 'lucide-react'
import { KEYS, refresh, useIntegrations } from '@/lib/victor/use-victor-data'
import { Badge, Button, Field, INPUT_CLASS, LoadingText, Panel, StatusMessage } from '../ui/primitives'

interface ApiProviderRecord {
  provider_id: string
  name: string
  is_configured: boolean
  is_active: boolean
  is_verified: boolean
  last_verified_at: string | null
  base_url: string | null
  model_override: string | null
}

interface ActiveProviderInfo {
  provider: string | null
  model: string | null
  hasKey: boolean
}

const PROVIDER_DEFAULTS: Record<string, { baseUrl: string; model: string; suggestions?: string[]; supportsUrl: boolean; isLlm: boolean; hint: string }> = {
  groq: {
    baseUrl: 'https://api.groq.com/openai/v1',
    model: 'llama-3.3-70b-versatile',
    suggestions: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b'],
    supportsUrl: true,
    isLlm: true,
    hint: 'Ultra-fast inference. Paste your gsk_... API key from console.groq.com.',
  },
  gemini: {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    model: 'gemini-3.5-flash-lite',
    suggestions: ['gemini-3.5-flash-lite', 'gemini-3.5-flash'],
    supportsUrl: false,
    isLlm: true,
    hint: 'Google Gemini API key from aistudio.google.com.',
  },
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    suggestions: ['gpt-4o-mini', 'gpt-4o'],
    supportsUrl: true,
    isLlm: true,
    hint: 'OpenAI or any OpenAI-compatible gateway URL.',
  },
  together: {
    baseUrl: 'https://api.together.xyz/v1',
    model: 'meta-llama/Llama-3-70b-chat-hf',
    supportsUrl: true,
    isLlm: true,
    hint: 'Together AI inference endpoint.',
  },
  mistral: {
    baseUrl: 'https://api.mistral.ai/v1',
    model: 'mistral-small-latest',
    supportsUrl: true,
    isLlm: true,
    hint: 'Mistral AI platform API key.',
  },
  custom: {
    baseUrl: '',
    model: '',
    supportsUrl: true,
    isLlm: true,
    hint: 'Connect any self-hosted or custom OpenAI-compatible endpoint (Ollama, vLLM, LiteLLM, etc.).',
  },
  brave: {
    baseUrl: 'https://api.search.brave.com/res/v1',
    model: '',
    supportsUrl: false,
    isLlm: false,
    hint: 'Enables live web search inside Victor tools.',
  },
}

export function StudioIntegrations() {
  const { data: integrations } = useIntegrations()
  const [providers, setProviders] = useState<ApiProviderRecord[] | null>(null)
  const [activeInfo, setActiveInfo] = useState<ActiveProviderInfo | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  const loadProviders = useCallback(async () => {
    try {
      const [keysRes, activeRes] = await Promise.all([
        fetch('/api/settings/api-keys', { cache: 'no-store' }),
        fetch('/api/settings/active-provider', { cache: 'no-store' }),
      ])
      if (!keysRes.ok) {
        const err = await keysRes.json().catch(() => ({}))
        throw new Error(err.error || 'Could not load provider keys.')
      }
      const keysData = await keysRes.json()
      setProviders(keysData.providers ?? [])
      if (activeRes.ok) {
        setActiveInfo(await activeRes.json())
      }
      setLoadError(null)
    } catch (err: unknown) {
      setLoadError(err instanceof Error ? err.message : 'Could not load integrations.')
    }
  }, [])

  useEffect(() => {
    void loadProviders()
  }, [loadProviders])

  if (loadError) return <StatusMessage tone="danger">{loadError}</StatusMessage>
  if (!providers) return <LoadingText>Loading live integrations…</LoadingText>

  const serviceIntegrations = (integrations ?? []).filter((item) => !item.id.startsWith('provider-'))

  return (
    <div className="space-y-6">
      <Panel
        title="Active AI Brain"
        description="Victor routes chat, planning, and reasoning through your active provider."
      >
        {activeInfo?.hasKey ? (
          <div className="flex flex-wrap items-center gap-3">
            <Badge tone="success">Active</Badge>
            <span className="text-sm font-medium capitalize">{activeInfo.provider}</span>
            {activeInfo.model && (
              <span className="rounded-md border border-border bg-surface-2 px-2 py-0.5 font-mono text-xs text-primary">
                {activeInfo.model}
              </span>
            )}
          </div>
        ) : (
          <StatusMessage tone="warning">
            No active AI provider configured yet. Add a Groq, Gemini, or OpenAI key below, click Save, and Test Connection.
          </StatusMessage>
        )}
      </Panel>

      <Panel
        title="AI & Search Providers"
        description="Enter your API key, custom URL (optional), and model ID. Save stores it securely in your account; Test runs a real live request."
      >
        <div className="divide-y divide-border">
          {providers.map((provider) => (
            <ProviderCard
              key={provider.provider_id}
              provider={provider}
              onChanged={async () => {
                await loadProviders()
                await refresh(KEYS.integrations)
              }}
            />
          ))}
        </div>
      </Panel>

      {serviceIntegrations.length > 0 && (
        <Panel title="Server Services" description="Environment-configured backend capabilities.">
          <ul className="divide-y divide-border">
            {serviceIntegrations.map((item) => (
              <li key={item.id} className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="font-medium">{item.name}</p>
                  <p className="mt-1 text-sm text-muted-foreground text-pretty">{item.description}</p>
                </div>
                <Badge tone={item.state === 'connected' ? 'success' : 'neutral'}>
                  {item.state === 'connected' ? 'Connected' : 'Not configured'}
                </Badge>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  )
}

function ProviderCard({
  provider,
  onChanged,
}: {
  provider: ApiProviderRecord
  onChanged: () => Promise<void>
}) {
  const meta = PROVIDER_DEFAULTS[provider.provider_id] ?? {
    baseUrl: '',
    model: '',
    supportsUrl: true,
    isLlm: true,
    hint: '',
  }

  const [expanded, setExpanded] = useState(provider.is_configured || provider.provider_id === 'groq')
  const [apiKey, setApiKey] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [baseUrl, setBaseUrl] = useState(provider.base_url ?? meta.baseUrl)
  const [modelOverride, setModelOverride] = useState(provider.model_override ?? '')
  const [makeActive, setMakeActive] = useState(provider.is_active || !provider.is_configured)
  const [busy, setBusy] = useState<'save' | 'test' | 'delete' | null>(null)
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger' | 'cyan'; text: string } | null>(null)

  async function handleSave() {
    if (!apiKey.trim() && !provider.is_configured) {
      setFeedback({ tone: 'danger', text: 'Enter an API key first.' })
      return
    }
    setBusy('save')
    setFeedback(null)
    try {
      const res = await fetch('/api/settings/api-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: provider.provider_id,
          api_key: apiKey.trim() || undefined,
          base_url: meta.supportsUrl ? baseUrl.trim() || null : undefined,
          model_override: meta.isLlm ? modelOverride.trim() || null : undefined,
          is_active: meta.isLlm ? makeActive : false,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFeedback({ tone: 'danger', text: data.error || 'Failed to save provider.' })
        return
      }
      setApiKey('')
      setFeedback({ tone: 'success', text: 'Saved. Click Test Connection to verify it live.' })
      await onChanged()
    } catch {
      setFeedback({ tone: 'danger', text: 'Network error while saving.' })
    } finally {
      setBusy(null)
    }
  }

  async function handleTest() {
    if (!apiKey.trim() && !provider.is_configured) {
      setFeedback({ tone: 'danger', text: 'Enter or save an API key before testing.' })
      return
    }
    setBusy('test')
    setFeedback(null)
    try {
      const res = await fetch('/api/settings/api-keys/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: provider.provider_id,
          api_key: apiKey.trim() || undefined,
          base_url: meta.supportsUrl ? baseUrl.trim() || undefined : undefined,
          model_override: meta.isLlm ? modelOverride.trim() || undefined : undefined,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        setFeedback({ tone: 'danger', text: data.error || 'Connection test failed.' })
        return
      }
      setFeedback({ tone: 'success', text: `Connection verified (${data.latency_ms}ms).` })
      await onChanged()
    } catch {
      setFeedback({ tone: 'danger', text: 'Network error while testing connection.' })
    } finally {
      setBusy(null)
    }
  }

  async function handleSetActive() {
    setBusy('save')
    setFeedback(null)
    try {
      const res = await fetch('/api/settings/api-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: provider.provider_id,
          is_active: true,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFeedback({ tone: 'danger', text: data.error || 'Could not activate provider.' })
        return
      }
      setFeedback({ tone: 'success', text: `${provider.name} is now active.` })
      await onChanged()
    } finally {
      setBusy(null)
    }
  }

  async function handleDelete() {
    setBusy('delete')
    setFeedback(null)
    try {
      const res = await fetch('/api/settings/api-keys', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: provider.provider_id }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setFeedback({ tone: 'danger', text: data.error || 'Could not remove provider.' })
        return
      }
      setApiKey('')
      setFeedback({ tone: 'cyan', text: 'Provider key removed.' })
      await onChanged()
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="py-5 first:pt-2 last:pb-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold">{provider.name}</p>
            {provider.is_active && <Badge tone="cyan">Active</Badge>}
            {provider.is_verified ? (
              <Badge tone="success">
                <CheckCircle2 className="mr-1 size-3" />
                Verified
              </Badge>
            ) : provider.is_configured ? (
              <Badge tone="warning">Saved · Unverified</Badge>
            ) : (
              <Badge tone="neutral">Not connected</Badge>
            )}
          </div>
          {meta.hint && <p className="mt-1 text-xs text-muted-foreground">{meta.hint}</p>}
        </div>
        <div className="flex items-center gap-2">
          {provider.is_configured && meta.isLlm && !provider.is_active && (
            <Button variant="secondary" onClick={handleSetActive} disabled={busy !== null}>
              Set Active
            </Button>
          )}
          <Button variant="secondary" onClick={() => setExpanded((v) => !v)}>
            {expanded ? 'Hide' : provider.is_configured ? 'Configure' : 'Connect'}
          </Button>
        </div>
      </div>

      {expanded && (
        <div className="mt-4 space-y-4 rounded-xl border border-border bg-surface-2/40 p-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="API Key" hint={provider.is_configured ? 'Saved in Victor. Leave blank to keep existing key.' : 'Required to connect.'}>
              {(id, describedBy) => (
                <div className="relative">
                  <input
                    id={id}
                    type={showKey ? 'text' : 'password'}
                    autoComplete="off"
                    value={apiKey}
                    aria-describedby={describedBy}
                    onChange={(e) => {
                      setApiKey(e.target.value)
                      setFeedback(null)
                    }}
                    placeholder={provider.is_configured ? '•••••••••••••••• (saved)' : 'Paste API key…'}
                    className={`${INPUT_CLASS} pr-11 font-mono text-xs`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    aria-label={showKey ? 'Hide API key' : 'Show API key'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground hover:text-foreground"
                  >
                    {showKey ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              )}
            </Field>

            {meta.isLlm && (
              <Field label="Model" hint={`Default: ${meta.model || 'provider default'}`}>
                {(id, describedBy) => (
                  <div className="space-y-2">
                    <input
                      id={id}
                      type="text"
                      value={modelOverride}
                      aria-describedby={describedBy}
                      onChange={(e) => {
                        setModelOverride(e.target.value)
                        setFeedback(null)
                      }}
                      placeholder={meta.model || 'e.g. llama-3.3-70b-versatile'}
                      className={`${INPUT_CLASS} font-mono text-xs`}
                    />
                    {meta.suggestions && meta.suggestions.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {meta.suggestions.map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => {
                              setModelOverride(m)
                              setFeedback(null)
                            }}
                            className={`rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors ${
                              modelOverride === m
                                ? 'border-primary bg-primary/15 text-primary'
                                : 'border-border bg-surface text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </Field>
            )}

            {meta.supportsUrl && (
              <Field label="Base URL" hint="Leave default unless using a custom proxy or self-hosted endpoint.">
                {(id, describedBy) => (
                  <input
                    id={id}
                    type="url"
                    value={baseUrl}
                    aria-describedby={describedBy}
                    onChange={(e) => {
                      setBaseUrl(e.target.value)
                      setFeedback(null)
                    }}
                    placeholder={meta.baseUrl || 'https://api.example.com/v1'}
                    className={`${INPUT_CLASS} font-mono text-xs`}
                  />
                )}
              </Field>
            )}
          </div>

          {meta.isLlm && (
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <input
                type="checkbox"
                checked={makeActive}
                onChange={(e) => setMakeActive(e.target.checked)}
                className="size-4 accent-primary"
              />
              Set as active AI provider on save
            </label>
          )}

          {feedback && <StatusMessage tone={feedback.tone}>{feedback.text}</StatusMessage>}

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" onClick={handleSave} disabled={busy !== null}>
              {busy === 'save' ? 'Saving…' : 'Save'}
            </Button>
            <Button variant="secondary" onClick={handleTest} disabled={busy !== null}>
              <PlugZap className="size-4" />
              {busy === 'test' ? 'Testing…' : 'Test Connection'}
            </Button>
            {provider.is_configured && (
              <Button variant="danger" onClick={handleDelete} disabled={busy !== null}>
                <Trash2 className="size-4" />
                {busy === 'delete' ? 'Removing…' : 'Disconnect'}
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
