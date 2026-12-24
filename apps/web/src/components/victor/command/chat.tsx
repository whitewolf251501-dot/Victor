'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent, KeyboardEvent } from 'react'
import { Mic, MicOff, Paperclip, Plus, Square, Volume2, VolumeX, X } from 'lucide-react'
import { victorData } from '@/lib/victor/services'
import { formatDisplayStamp } from '@/lib/victor/dates'
import { parseSseChunkBuffer } from '@/lib/victor/sse-client'
import { useVoiceInput, type VoiceInputMetrics } from '@/hooks/useVoiceInput'
import { useVoiceOutput } from '@/hooks/useVoiceOutput'
import type { ChatMessage } from '@/lib/victor/types'
import { KEYS, messagesKey, refresh, useConversations, useMessages } from '@/lib/victor/use-victor-data'
import { cn } from '@/lib/utils'
import { Badge, Button, EmptyState, INPUT_CLASS, LoadingText, Panel, StatusMessage } from '../ui/primitives'

const MAX_MESSAGE_LENGTH = 4000
const MAX_TEXT_ATTACHMENT_CHARS = 8000
const CHAT_REQUEST_TIMEOUT_MS = 35000

const BUBBLE_CLASS = {
  user: 'ml-auto border-primary/30 bg-primary/10',
  victor: 'mr-auto border-border bg-surface-2/70',
  delegated: 'mr-auto border-violet/30 bg-violet/10',
  system: 'mx-auto border-border bg-transparent text-center text-muted-foreground',
} as const

interface AttachedFile {
  id: string
  file: File
  name: string
  kind: 'image' | 'text' | 'bundle'
  textContent?: string
  imageBase64?: string
}

interface TurnLatencyReport {
  sttInitMs: number | null
  sttCaptureMs: number | null
  llmFirstTokenMs: number | null
  llmTotalMs: number | null
  ttsFirstAudioMs: number | null
  model?: string
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = String(reader.result ?? '')
      const comma = result.indexOf(',')
      resolve(comma >= 0 ? result.slice(comma + 1) : result)
    }
    reader.onerror = () => reject(new Error('Could not read image file.'))
    reader.readAsDataURL(file)
  })
}

export function CommandChat() {
  const { data: conversations } = useConversations()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [attachments, setAttachments] = useState<AttachedFile[]>([])
  const [sending, setSending] = useState(false)
  const [pipelineStage, setPipelineStage] = useState<string | null>(null)
  const [voiceEnabled, setVoiceEnabled] = useState(true)
  const [handsFree, setHandsFree] = useState(false)
  const [interrupted, setInterrupted] = useState(false)
  const [pendingMessages, setPendingMessages] = useState<ChatMessage[]>([])
  const [error, setError] = useState<string | null>(null)
  const [latency, setLatency] = useState<TurnLatencyReport | null>(null)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const logRef = useRef<HTMLOListElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const cancelledByUserRef = useRef(false)
  const sendTextRef = useRef<(text: string, voiceMetrics?: VoiceInputMetrics) => Promise<void>>(async () => {})

  const activeId = selectedId ?? conversations?.[0]?.id ?? null
  const { data: messages } = useMessages(activeId)
  const combinedMessages = [...(messages ?? []), ...pendingMessages]

  const voiceOut = useVoiceOutput({ enabled: voiceEnabled })

  const voiceIn = useVoiceInput({
    onSpeechStart: () => {
      // Barge-in: immediately stop Victor from speaking when user starts talking
      if (voiceOut.state === 'speaking') {
        setInterrupted(true)
        setPipelineStage('Interrupted — listening…')
      }
      voiceOut.stop()
    },
    onAutoSubmit: (spokenText, voiceMetrics) => {
      setInterrupted(false)
      setPipelineStage('Heard you — sending to Victor…')
      void sendTextRef.current(spokenText, voiceMetrics)
    },
  })

  const prevVoiceOutRef = useRef(voiceOut.state)
  useEffect(() => {
    const prev = prevVoiceOutRef.current
    prevVoiceOutRef.current = voiceOut.state
    if (prev === 'speaking' && voiceOut.state === 'idle' && handsFree && voiceEnabled && !sending && !interrupted) {
      const t = setTimeout(() => {
        if (voiceIn.state === 'idle') {
          voiceIn.startListening()
        }
      }, 350)
      return () => clearTimeout(t)
    }
  }, [voiceOut.state, handsFree, voiceEnabled, sending, interrupted, voiceIn])

  useEffect(() => {
    if (voiceOut.metrics.firstAudioMs !== null) {
      setLatency((prev) =>
        prev ? { ...prev, ttsFirstAudioMs: voiceOut.metrics.firstAudioMs } : prev,
      )
    }
  }, [voiceOut.metrics.firstAudioMs])

  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight
    }
  }, [combinedMessages.length, sending, pipelineStage])

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
      voiceOut.stop()
    }
  }, [voiceOut])

  const cancelActiveRequest = useCallback(() => {
    cancelledByUserRef.current = true
    abortRef.current?.abort()
    abortRef.current = null
    voiceIn.cancelListening()
    voiceOut.stop()
    setSending(false)
    setPipelineStage('Cancelled.')
    voiceIn.markIdle()
  }, [voiceIn, voiceOut])

  const executeSend = useCallback(
    async (explicitText?: string, voiceMetrics?: VoiceInputMetrics) => {
      if (!activeId || sending) return

      const currentDraft = (explicitText ?? draft).trim()
      const currentAttachments = explicitText !== undefined ? [] : [...attachments]
      if (!currentDraft && currentAttachments.length === 0) {
        voiceIn.markIdle()
        return
      }
      if (currentDraft.length > MAX_MESSAGE_LENGTH) {
        voiceIn.markIdle()
        return
      }

      const displayText =
        currentDraft ||
        `Shared ${currentAttachments.map((a) => a.name).join(', ')}`

      const userMsgId = `pending-user-${Date.now()}`
      const assistantMsgId = `pending-victor-${Date.now()}`

      const optimisticUser: ChatMessage = {
        id: userMsgId,
        conversationId: activeId,
        role: 'user',
        authorLabel: 'You',
        content: displayText,
        createdAt: new Date().toISOString(),
      }

      setPendingMessages([optimisticUser])
      if (explicitText === undefined) {
        setDraft('')
        setAttachments([])
      }
      setSending(true)
      setError(null)
      cancelledByUserRef.current = false
      setPipelineStage(voiceMetrics ? 'Heard you — processing…' : 'Thinking…')

      const reqStart = performance.now()
      let firstTokenMs: number | null = null
      let resolvedModel: string | undefined

      const controller = new AbortController()
      abortRef.current = controller
      const timeoutId = setTimeout(() => {
        controller.abort()
      }, CHAT_REQUEST_TIMEOUT_MS)

      try {
        const contextBlocks: string[] = []
        let screenImageBase64: string | undefined

        for (const att of currentAttachments) {
          if (att.kind === 'image' && att.imageBase64) {
            screenImageBase64 = att.imageBase64
            contextBlocks.push(`[Attached image: ${att.name}]`)
          } else if (att.kind === 'bundle') {
            const fd = new FormData()
            fd.append('file', att.file)
            fd.append('target', 'auto')
            const importRes = await fetch('/api/victor/import', {
              method: 'POST',
              body: fd,
              signal: controller.signal,
            })
            const importData = await importRes.json().catch(() => ({}))
            if (importRes.ok && Array.isArray(importData.results)) {
              if (!screenImageBase64 && typeof importData.extractedImageBase64 === 'string') {
                screenImageBase64 = importData.extractedImageBase64
              }
              const summary = importData.results
                .map((r: any) => `${r.path} -> ${r.routedTo} (${r.status}${r.detail ? `: ${r.detail}` : ''})`)
                .join('\n')
              const preview = importData.extractedPreview ? `\n\nExtracted content:\n${importData.extractedPreview}` : ''
              contextBlocks.push(`[Imported file "${att.name}" into Victor:\n${summary}${preview}]`)
            } else {
              contextBlocks.push(`[Attachment "${att.name}" could not be auto-imported: ${importData.error ?? 'error'}]`)
            }
          } else if (att.textContent) {
            contextBlocks.push(`[Attached file "${att.name}":\n${att.textContent}\n]`)
          }
        }

        const fullMessage = [currentDraft, ...contextBlocks].filter(Boolean).join('\n\n')
        const shouldSpeak = voiceEnabled && (Boolean(voiceMetrics) || voiceOut.isSupported)

        const res = await fetch('/api/victor/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            message: fullMessage,
            conversationId: activeId,
            deviceType: 'web',
            stream: true,
            screenImageBase64,
          }),
        })

        const contentType = res.headers.get('content-type') ?? ''

        if (contentType.includes('text/event-stream') && res.body) {
          if (shouldSpeak && voiceMetrics) {
            voiceOut.startStreamingSession()
          }

          const reader = res.body.getReader()
          const decoder = new TextDecoder()
          let sseBuffer = ''
          let streamedReply = ''

          while (true) {
            const { value, done } = await reader.read()
            if (done) break
            sseBuffer += decoder.decode(value, { stream: true })
            const { frames, remainder } = parseSseChunkBuffer(sseBuffer)
            sseBuffer = remainder

            for (const frame of frames) {
              if (frame.error) {
                throw new Error(frame.error)
              }
              if (frame.chunk) {
                if (firstTokenMs === null) {
                  firstTokenMs = Math.round(performance.now() - reqStart)
                  setPipelineStage(shouldSpeak && voiceMetrics ? 'Responding & speaking…' : 'Streaming response…')
                }
                streamedReply += frame.chunk
                if (shouldSpeak && voiceMetrics) {
                  voiceOut.pushStreamingDelta(frame.chunk)
                }
                setPendingMessages([
                  optimisticUser,
                  {
                    id: assistantMsgId,
                    conversationId: activeId,
                    role: 'victor',
                    authorLabel: 'Victor',
                    content: streamedReply,
                    createdAt: new Date().toISOString(),
                  },
                ])
              }
              if (frame.done) {
                if (frame.response && !streamedReply) {
                  streamedReply = frame.response
                }
                resolvedModel = frame.metrics?.model
              }
            }
          }

          if (shouldSpeak && voiceMetrics) {
            voiceOut.flushStreamingSession()
          }
        } else {
          const data = await res.json().catch(() => ({}))
          if (!res.ok) {
            throw new Error(data.error || 'Chat request failed')
          }
          const replyText = String(data.reply || data.response || data.message?.content || '')
          firstTokenMs = Math.round(performance.now() - reqStart)
          resolvedModel = data.metrics?.model

          if (replyText) {
            setPendingMessages([
              optimisticUser,
              {
                id: assistantMsgId,
                conversationId: activeId,
                role: 'victor',
                authorLabel: 'Victor',
                content: replyText,
                createdAt: new Date().toISOString(),
              },
            ])
            if (shouldSpeak && voiceMetrics) {
              voiceOut.speak(replyText)
            }
          }
        }

        const totalMs = Math.round(performance.now() - reqStart)
        setLatency({
          sttInitMs: voiceMetrics?.captureInitMs ?? null,
          sttCaptureMs: voiceMetrics?.sttDurationMs ?? null,
          llmFirstTokenMs: firstTokenMs,
          llmTotalMs: totalMs,
          ttsFirstAudioMs: null,
          model: resolvedModel,
        })

        setPipelineStage(null)
        setSending(false)
        // Revalidate in background without blocking the UI; only refresh knowledge if a file was imported
        const keysToRefresh = currentAttachments.some((a) => !a.imageBase64)
          ? [messagesKey(activeId), KEYS.conversations, KEYS.knowledge]
          : [messagesKey(activeId), KEYS.conversations]
        void refresh(...keysToRefresh).finally(() => {
          setPendingMessages([])
        })
      } catch (err: unknown) {
        setPendingMessages([])
        if (explicitText === undefined) {
          setDraft(currentDraft)
          setAttachments(currentAttachments)
        }
        voiceOut.stop()
        if (err instanceof Error && err.name === 'AbortError') {
          setError(
            cancelledByUserRef.current
              ? 'Request cancelled.'
              : `Request timed out after ${Math.round(CHAT_REQUEST_TIMEOUT_MS / 1000)}s. Your text input is preserved.`,
          )
        } else {
          setError(err instanceof Error ? err.message : 'Your message could not be sent. Your draft is still here.')
        }
        setPipelineStage(null)
      } finally {
        clearTimeout(timeoutId)
        abortRef.current = null
        setSending(false)
        voiceIn.markIdle()
      }
    },
    [activeId, attachments, draft, sending, voiceEnabled, voiceIn, voiceOut],
  )

  useEffect(() => {
    sendTextRef.current = executeSend
  }, [executeSend])

  if (!conversations) return <LoadingText>Loading conversations…</LoadingText>

  const activeConversation = conversations.find((conversation) => conversation.id === activeId)
  const trimmed = draft.trim()
  const overLimit = draft.length > MAX_MESSAGE_LENGTH
  const canSend = Boolean(activeId) && (trimmed.length > 0 || attachments.length > 0) && !overLimit && !sending

  async function startConversation() {
    const conversation = await victorData.createConversation()
    await refresh(KEYS.conversations)
    setSelectedId(conversation.id)
    setPendingMessages([])
  }

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length === 0) return

    const next: AttachedFile[] = []
    for (const file of files.slice(0, 5)) {
      const lower = file.name.toLowerCase()
      const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(lower)
      const isBundle = /\.(zip|docx|doc|xlsx|pdf)$/i.test(lower)

      if (isImage) {
        const imageBase64 = await readFileAsBase64(file)
        next.push({ id: `${file.name}-${Date.now()}-${Math.random()}`, file, name: file.name, kind: 'image', imageBase64 })
      } else if (isBundle) {
        next.push({ id: `${file.name}-${Date.now()}-${Math.random()}`, file, name: file.name, kind: 'bundle' })
      } else {
        const text = (await file.text()).slice(0, MAX_TEXT_ATTACHMENT_CHARS)
        next.push({ id: `${file.name}-${Date.now()}-${Math.random()}`, file, name: file.name, kind: 'text', textContent: text })
      }
    }
    setAttachments((prev) => [...prev, ...next])
    setError(null)
  }

  async function send(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault()
    await executeSend()
  }

  function handleMicToggle() {
    if (voiceIn.state === 'listening' || voiceIn.state === 'requesting_permission') {
      voiceIn.stopListening()
      return
    }
    voiceOut.stop()
    setError(null)
    void voiceIn.startListening()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey) return
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    event.preventDefault()
    void send()
  }

  const voiceErrorMessage =
    voiceIn.error === 'permission_denied'
      ? 'Microphone permission was denied. You can still type below.'
      : voiceIn.error === 'not_supported'
      ? 'Browser speech recognition is unavailable here. Use the text box below.'
      : voiceIn.error === 'no_speech'
      ? 'No speech detected. Try again or type your message.'
      : voiceIn.error === 'timeout'
      ? 'Voice capture timed out. Try speaking again or use text.'
      : voiceIn.error === 'network_error'
      ? 'Speech recognition encountered a network/service error. Text fallback is ready.'
      : null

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
                    onClick={() => {
                      setSelectedId(conversation.id)
                      setPendingMessages([])
                    }}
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

      <Panel
        title={activeConversation?.title ?? 'Victor chat'}
        description="Live streaming conversation with voice input/output and measured stage latency."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (voiceOut.state === 'speaking') voiceOut.stop()
                setVoiceEnabled((v) => !v)
              }}
              aria-pressed={voiceEnabled}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-2.5 py-1.5 text-xs font-medium text-foreground hover:border-primary/50"
            >
              {voiceEnabled ? <Volume2 className="size-3.5 text-primary" /> : <VolumeX className="size-3.5 text-muted-foreground" />}
              {voiceEnabled ? 'Voice replies on' : 'Voice replies off'}
            </button>
            <Button
              variant={handsFree ? 'primary' : 'ghost'}
              onClick={() => {
                const next = !handsFree
                setHandsFree(next)
                setInterrupted(false)
                if (next) {
                  setVoiceEnabled(true)
                  if (voiceIn.state === 'idle') voiceIn.startListening()
                } else {
                  voiceIn.cancelListening()
                  voiceOut.stop()
                  setPipelineStage(null)
                }
              }}
            >
              {handsFree ? '2-Way: ON' : '2-Way: OFF'}
            </Button>
            {voiceOut.state === 'speaking' && (
              <Button
                variant="ghost"
                onClick={() => {
                  setInterrupted(true)
                  setPipelineStage('Interrupted.')
                  voiceOut.stop()
                }}
              >
                <Square className="mr-1 size-3 fill-current" /> Interrupt
              </Button>
            )}
          </div>
        }
      >
        {(pipelineStage || voiceIn.state !== 'idle' || voiceOut.state === 'speaking') && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/25 bg-primary/5 px-3 py-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="size-2 animate-pulse rounded-full bg-primary" />
              <span className="font-medium text-foreground">
                {voiceIn.state === 'requesting_permission'
                  ? 'Opening microphone…'
                  : voiceIn.state === 'listening'
                  ? voiceIn.isSpeechDetected
                    ? `Listening (speech detected): "${voiceIn.transcript}"`
                    : 'Listening — speak now…'
                  : voiceOut.state === 'speaking'
                  ? 'Victor is speaking… (speak or tap Stop to interrupt)'
                  : pipelineStage ?? 'Processing…'}
              </span>
            </div>
            {(sending || voiceIn.state === 'listening') && (
              <button
                type="button"
                onClick={cancelActiveRequest}
                className="rounded-md border border-border bg-surface-2 px-2 py-0.5 text-xs font-medium text-foreground hover:border-danger/60"
              >
                Cancel
              </button>
            )}
          </div>
        )}

        {!activeId || !messages ? (
          <EmptyState>{activeId ? 'Loading messages…' : 'Choose or start a conversation.'}</EmptyState>
        ) : (
          <ol ref={logRef} role="log" aria-live="polite" aria-label="Messages" className="flex max-h-[50vh] min-h-48 flex-col gap-3 overflow-y-auto pr-1">
            {combinedMessages.map((message) => (
              <li
                key={message.id}
                className={cn('flex max-w-[88%] flex-col gap-1 rounded-2xl border px-4 py-3 text-sm leading-relaxed', BUBBLE_CLASS[message.role])}
              >
                <span className="text-xs font-medium text-muted-foreground">
                  {message.authorLabel} · {formatDisplayStamp(message.createdAt)}
                </span>
                <p className="whitespace-pre-wrap text-pretty">{message.content}</p>
              </li>
            ))}
          </ol>
        )}

        {latency && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
            <Badge tone="neutral">Measured Latency</Badge>
            {latency.sttInitMs !== null && <span>Mic init: {latency.sttInitMs}ms</span>}
            {latency.sttCaptureMs !== null && <span>STT: {latency.sttCaptureMs}ms</span>}
            {latency.llmFirstTokenMs !== null && <span>1st token: {latency.llmFirstTokenMs}ms</span>}
            {latency.llmTotalMs !== null && <span>Total: {latency.llmTotalMs}ms</span>}
            {latency.ttsFirstAudioMs !== null && <span>TTS start: {latency.ttsFirstAudioMs}ms</span>}
            {latency.model && <span className="font-mono text-subtle">({latency.model})</span>}
          </div>
        )}

        <form onSubmit={send} className="mt-4 space-y-2 border-t border-border pt-4">
          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2 pb-1">
              {attachments.map((att) => (
                <span
                  key={att.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-primary/35 bg-primary/10 px-3 py-1 text-xs text-foreground"
                >
                  <Paperclip className="size-3 text-primary" />
                  <span className="max-w-44 truncate">{att.name}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${att.name}`}
                    onClick={() => setAttachments((prev) => prev.filter((item) => item.id !== att.id))}
                    className="rounded-full p-0.5 text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="flex items-end gap-2">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".txt,.md,.markdown,.json,.csv,.doc,.docx,.xlsx,.pdf,.zip,.png,.jpg,.jpeg,.webp,.ts,.tsx,.js,.py"
              onChange={handleFileSelect}
              className="hidden"
            />
            <button
              type="button"
              disabled={!activeId || sending}
              onClick={() => fileInputRef.current?.click()}
              aria-label="Attach file or zip bundle"
              title="Attach any file, document, image, or .zip"
              className="grid size-11 shrink-0 place-items-center rounded-xl border border-border bg-surface-2 text-foreground transition-colors hover:border-primary/60 hover:bg-primary/10 disabled:opacity-50"
            >
              <Plus className="size-5" />
            </button>
            <button
              type="button"
              disabled={!activeId || sending || !voiceIn.isSupported}
              onClick={handleMicToggle}
              aria-label={voiceIn.state === 'listening' ? 'Stop listening' : 'Start voice input'}
              title={voiceIn.isSupported ? 'Speak to Victor' : 'Voice input unsupported in this browser'}
              className={cn(
                'grid size-11 shrink-0 place-items-center rounded-xl border transition-colors disabled:opacity-50',
                voiceIn.state === 'listening'
                  ? 'border-primary bg-primary/20 text-primary'
                  : 'border-border bg-surface-2 text-foreground hover:border-primary/60 hover:bg-primary/10',
              )}
            >
              {voiceIn.state === 'listening' ? <MicOff className="size-5" /> : <Mic className="size-5" />}
            </button>
            <textarea
              id="chat-message"
              value={draft}
              disabled={!activeId}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={handleKeyDown}
              rows={2}
              aria-label="Message Victor"
              aria-invalid={overLimit || undefined}
              aria-describedby="chat-message-count"
              placeholder="Ask Victor anything, tap Mic to speak, or + to attach files…"
              className={`${INPUT_CLASS} min-h-14 flex-1 resize-y leading-relaxed`}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p id="chat-message-count" className={cn('text-xs', overLimit ? 'text-danger' : 'text-muted-foreground')}>
              {draft.length} / {MAX_MESSAGE_LENGTH}. Enter to send, Shift+Enter for new line.
            </p>
            <div className="flex items-center gap-2">
              {sending && (
                <Button type="button" variant="ghost" onClick={cancelActiveRequest}>
                  Cancel
                </Button>
              )}
              <Button type="submit" variant="primary" disabled={!canSend}>
                {sending ? 'Sending…' : 'Send'}
              </Button>
            </div>
          </div>
          {voiceErrorMessage && <StatusMessage tone="warning">{voiceErrorMessage}</StatusMessage>}
          {error && <StatusMessage tone="danger">{error}</StatusMessage>}
        </form>
      </Panel>
    </div>
  )
}
