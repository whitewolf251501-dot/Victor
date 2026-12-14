'use client'

import { useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { victorData } from '@/lib/victor/services'
import { formatDisplayStamp } from '@/lib/victor/dates'
import { KEYS, messagesKey, refresh, useConversations, useMessages } from '@/lib/victor/use-victor-data'
import { cn } from '@/lib/utils'
import { Button, EmptyState, INPUT_CLASS, LoadingText, Panel, StatusMessage } from '../ui/primitives'

const MAX_MESSAGE_LENGTH = 2000

const BUBBLE_CLASS = {
  user: 'ml-auto border-primary/30 bg-primary/10',
  victor: 'mr-auto border-border bg-surface-2/70',
  delegated: 'mr-auto border-violet/30 bg-violet/10',
  system: 'mx-auto border-border bg-transparent text-center text-muted-foreground',
} as const

export function CommandChat() {
  const { data: conversations } = useConversations()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const activeId = selectedId ?? conversations?.[0]?.id ?? null
  const { data: messages } = useMessages(activeId)

  if (!conversations) return <LoadingText>Loading conversations…</LoadingText>

  const activeConversation = conversations.find((conversation) => conversation.id === activeId)
  const trimmed = draft.trim()
  const overLimit = draft.length > MAX_MESSAGE_LENGTH
  const canSend = Boolean(activeId) && trimmed.length > 0 && !overLimit && !sending

  async function startConversation() {
    const conversation = await victorData.createConversation()
    await refresh(KEYS.conversations)
    setSelectedId(conversation.id)
  }

  async function send(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault()
    if (!activeId || !canSend) return
    setSending(true)
    setError(null)
    try {
      await victorData.sendMessage(activeId, trimmed)
      setDraft('')
      await refresh(messagesKey(activeId), KEYS.conversations)
    } catch {
      setError('Your message could not be sent. Your draft is still here.')
    } finally {
      setSending(false)
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey) return
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    event.preventDefault()
    void send()
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <Panel
        title="Conversations"
        action={
          <Button variant="ghost" onClick={startConversation}>
            New
          </Button>
        }
      >
        {conversations.length === 0 ? (
          <EmptyState>Start a conversation to talk with Victor.</EmptyState>
        ) : (
          <ul className="space-y-1">
            {conversations.map((conversation) => {
              const selected = conversation.id === activeId
              return (
                <li key={conversation.id}>
                  <button
                    type="button"
                    aria-current={selected ? 'true' : undefined}
                    onClick={() => setSelectedId(conversation.id)}
                    className={`w-full rounded-lg px-3 py-2.5 text-left transition-colors ${
                      selected ? 'bg-elevated text-foreground' : 'text-muted-foreground hover:bg-surface-2 hover:text-foreground'
                    }`}
                  >
                    <span className="block truncate text-sm font-medium">{conversation.title}</span>
                    <span className="block text-xs text-subtle">{formatDisplayStamp(conversation.updatedAt)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Panel>

      <Panel title={activeConversation?.title ?? 'Victor chat'} description="Live conversation synced with Victor Core (/api/victor/chat).">
        {!activeId || !messages ? (
          <EmptyState>{activeId ? 'Loading messages…' : 'Choose or start a conversation.'}</EmptyState>
        ) : (
          <ol role="log" aria-live="polite" aria-label="Messages" className="flex max-h-[52vh] min-h-48 flex-col gap-3 overflow-y-auto pr-1">
            {messages.map((message) => (
              <li
                key={message.id}
                className={cn('flex max-w-[88%] flex-col gap-1 rounded-2xl border px-4 py-3 text-sm leading-relaxed', BUBBLE_CLASS[message.role])}
              >
                <span className="text-xs font-medium text-muted-foreground">
                  {message.authorLabel} · {formatDisplayStamp(message.createdAt)}
                </span>
                <p className="text-pretty">{message.content}</p>
              </li>
            ))}
          </ol>
        )}

        <form onSubmit={send} className="mt-5 space-y-2 border-t border-border pt-4">
          <label htmlFor="chat-message" className="text-sm font-medium">
            Message Victor
          </label>
          <textarea
            id="chat-message"
            value={draft}
            disabled={!activeId}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={handleKeyDown}
            rows={3}
            aria-invalid={overLimit || undefined}
            aria-describedby="chat-message-count"
            placeholder="Ask about your day, your tasks, or your notes…"
            className={`${INPUT_CLASS} min-h-24 resize-y leading-relaxed`}
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p id="chat-message-count" className={cn('text-xs', overLimit ? 'text-danger' : 'text-muted-foreground')}>
              {draft.length} / {MAX_MESSAGE_LENGTH}. Press Enter to send, Shift+Enter for a new line.
            </p>
            <Button type="submit" variant="primary" disabled={!canSend}>
              {sending ? 'Sending…' : 'Send'}
            </Button>
          </div>
          {error && <StatusMessage tone="danger">{error}</StatusMessage>}
        </form>
      </Panel>
    </div>
  )
}
