'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { WolfAvatar, type WolfState } from '@/components/victor/wolf-avatar';
import { Wolf3DCompanion } from '@/components/victor/wolf-3d-companion';
import { useVoiceInput } from '@/hooks/useVoiceInput';
import { useVoiceOutput } from '@/hooks/useVoiceOutput';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { parseSseChunkBuffer } from '@/lib/victor/sse-client';
import type { KnowledgeCitation } from '@victor/shared';

interface MessageItem {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  created_at: string;
  citations?: KnowledgeCitation[];
}

interface PendingActionState {
  token: string;
  capabilityId: string;
  actionName: string;
  params: Record<string, unknown>;
}

interface ConversationItem {
  id: string;
  title?: string;
  created_at: string;
  updated_at: string;
}

export default function ChatPage() {
  const [wolfState, setWolfState] = useState<WolfState>('idle');
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [failedDraft, setFailedDraft] = useState<{ text: string; error: string } | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingActionState | null>(null);
  const [projectTag, setProjectTag] = useState('');
  const [showConvDrawer, setShowConvDrawer] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [editingConvId, setEditingConvId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [ttsEnabled, setTtsEnabled] = useState(true);

  const { isOnline } = useNetworkStatus();

  // Reflect offline network state on wolf companion
  useEffect(() => {
    if (!isOnline) {
      setWolfState('offline');
    } else {
      setWolfState((prev) => (prev === 'offline' ? 'idle' : prev));
    }
  }, [isOnline]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Load TTS preference from localStorage
  useEffect(() => {
    const saved = localStorage.getItem('vic_tts_enabled');
    if (saved !== null) {
      setTtsEnabled(saved === 'true');
    }
  }, []);

  // Web Voice Output (Text-to-Speech)
  const {
    state: ttsState,
    speak,
    stop: cancelTts,
    isSupported: ttsSupported,
  } = useVoiceOutput({
    enabled: ttsEnabled,
    rate: 0.9,
    pitch: 0.85,
  });

  // Keep wolf in speaking state while TTS is playing
  useEffect(() => {
    if (ttsState === 'speaking') {
      setWolfState('speaking');
    } else if (wolfState === 'speaking' && ttsState === 'idle') {
      setWolfState('idle');
    }
  }, [ttsState, wolfState]);

  const handleSendMessageRef = useRef<(text?: string) => Promise<void>>(async () => {});

  // Voice Input (Web Speech Recognition)
  const handleVoiceInputSubmit = useCallback(
    (transcriptText: string) => {
      if (transcriptText.trim() && !isLoading) {
        handleSendMessageRef.current(transcriptText.trim());
      }
    },
    [isLoading]
  );

  const {
    state: voiceInputState,
    transcript: liveTranscript,
    startListening,
    stopListening,
    isSupported: sttSupported,
  } = useVoiceInput({
    onAutoSubmit: (finalText: string) => {
      handleVoiceInputSubmit(finalText);
    },
  });

  // Sync mic state to wolf avatar
  useEffect(() => {
    if (voiceInputState === 'listening') {
      setWolfState('listening');
    } else if (wolfState === 'listening' && voiceInputState === 'idle') {
      setWolfState('idle');
    }
  }, [voiceInputState, wolfState]);

  // Scroll to bottom on new messages
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, liveTranscript]);

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
    }
  }, [inputText]);

  // Fetch conversations list (optionally filtered by search query)
  const fetchConversations = useCallback(async (searchTerm?: string) => {
    try {
      const q = (searchTerm ?? '').trim();
      const url = q
        ? `/api/victor/conversations?search=${encodeURIComponent(q)}`
        : '/api/victor/conversations';
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        const list = (data.conversations || []) as ConversationItem[];
        setConversations(list);
        if (!q && list.length > 0 && !activeConversationId) {
          setActiveConversationId(list[0].id);
        }
      }
    } catch (err) {
      console.error('Failed to load conversations:', err);
    }
  }, [activeConversationId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchConversations(historySearch);
    }, 200);
    return () => clearTimeout(timer);
  }, [historySearch, fetchConversations]);

  // Fetch messages for active conversation
  const fetchMessages = useCallback(async (convId: string) => {
    try {
      const res = await fetch(`/api/victor/conversations/${convId}`);
      if (res.ok) {
        const data = await res.json();
        setMessages(data.messages || []);
      }
    } catch (err) {
      console.error('Failed to load messages:', err);
    }
  }, []);

  useEffect(() => {
    if (activeConversationId) {
      fetchMessages(activeConversationId);
    }
  }, [activeConversationId, fetchMessages]);

  const createNewConversation = async () => {
    try {
      const res = await fetch('/api/victor/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'New Directive' }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.conversation?.id) {
          setActiveConversationId(data.conversation.id);
          setMessages([]);
          setPendingAction(null);
          setFailedDraft(null);
          setShowConvDrawer(false);
          fetchConversations(historySearch);
        }
      }
    } catch (err) {
      console.error('Failed to create conversation:', err);
    }
  };

  const handleRenameConversation = async (convId: string) => {
    const nextTitle = editingTitle.trim();
    if (!nextTitle) {
      setEditingConvId(null);
      return;
    }
    try {
      const res = await fetch(`/api/victor/conversations/${convId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: nextTitle }),
      });
      if (res.ok) {
        setEditingConvId(null);
        fetchConversations(historySearch);
      }
    } catch (err) {
      console.error('Failed to rename conversation:', err);
    }
  };

  const handleDeleteConversation = async (convId: string) => {
    try {
      const res = await fetch(`/api/victor/conversations/${convId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        if (activeConversationId === convId) {
          setActiveConversationId(null);
          setMessages([]);
          setPendingAction(null);
        }
        fetchConversations(historySearch);
      }
    } catch (err) {
      console.error('Failed to delete conversation:', err);
    }
  };

  const submitApprovalDecision = async (decision: 'approve' | 'deny') => {
    if (!pendingAction || isLoading) return;
    const targetAction = pendingAction;
    setIsLoading(true);
    setWolfState('thinking');
    setPendingAction(null);

    try {
      const res = await fetch('/api/victor/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: decision === 'approve' ? 'yes' : 'no',
          conversationId: activeConversationId || undefined,
          approvalAction: {
            token: targetAction.token,
            decision,
          },
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `HTTP ${res.status}`);
      }
      const data = await res.json();
      const assistantMsg: MessageItem = {
        id: data.messageId || `asst-${Date.now()}`,
        role: 'assistant',
        content: data.response || 'Decision recorded.',
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
      if (ttsEnabled && ttsSupported && data.response) {
        speak(data.response);
      } else {
        setWolfState('idle');
      }
    } catch (err: unknown) {
      const errorText = err instanceof Error ? err.message : 'Approval transmission failed';
      setWolfState('error');
      setToastMessage(errorText);
      setTimeout(() => setWolfState('idle'), 3000);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendMessage = async (customText?: string) => {
    handleSendMessageRef.current = handleSendMessage;
    const textToSend = customText ?? inputText;
    if (!textToSend.trim() || isLoading) return;

    if (ttsState === 'speaking') {
      cancelTts();
    }

    const trimmed = textToSend.trim();
    const optimisticId = `temp-${Date.now()}`;
    const userMsg: MessageItem = {
      id: optimisticId,
      role: 'user',
      content: trimmed,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!customText) setInputText('');
    setFailedDraft(null);
    setToastMessage(null);
    setIsLoading(true);
    setWolfState('thinking');

    const streamMsgId = `stream-${Date.now()}`;
    let streamMessageAdded = false;

    try {
      const res = await fetch('/api/victor/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream, application/json',
        },
        body: JSON.stringify({
          message: trimmed,
          conversationId: activeConversationId || undefined,
          projectTag: projectTag.trim() || undefined,
          stream: true,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `HTTP ${res.status}`);
      }

      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('text/event-stream') && res.body) {
        setIsStreaming(true);
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let accumulatedText = '';
        let finalConvId = activeConversationId;
        let finalMsgId = streamMsgId;
        let finalCitations: KnowledgeCitation[] | undefined;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const { frames, remainder } = parseSseChunkBuffer(buffer);
          buffer = remainder;

          for (const frame of frames) {
            if (frame.error) {
              throw new Error(frame.error);
            }
            if (frame.chunk) {
              accumulatedText += frame.chunk;
              if (!streamMessageAdded) {
                streamMessageAdded = true;
                setMessages((prev) => [
                  ...prev,
                  {
                    id: streamMsgId,
                    role: 'assistant',
                    content: accumulatedText,
                    created_at: new Date().toISOString(),
                  },
                ]);
              } else {
                setMessages((prev) =>
                  prev.map((m) => (m.id === streamMsgId ? { ...m, content: accumulatedText } : m))
                );
              }
            }
            if (frame.done) {
              if (frame.conversationId) finalConvId = frame.conversationId;
              if (frame.messageId) finalMsgId = frame.messageId;
              if (frame.citations) finalCitations = frame.citations;
              if (frame.response && !accumulatedText) {
                accumulatedText = frame.response;
              }
            }
          }
        }

        if (buffer.trim()) {
          const { frames } = parseSseChunkBuffer(`${buffer}\n`);
          for (const frame of frames) {
            if (frame.error) throw new Error(frame.error);
            if (frame.chunk) accumulatedText += frame.chunk;
            if (frame.done) {
              if (frame.conversationId) finalConvId = frame.conversationId;
              if (frame.messageId) finalMsgId = frame.messageId;
              if (frame.citations) finalCitations = frame.citations;
            }
          }
        }

        const resolvedContent = accumulatedText || 'Standing by, Commander.';
        if (!streamMessageAdded) {
          setMessages((prev) => [
            ...prev,
            {
              id: finalMsgId,
              role: 'assistant',
              content: resolvedContent,
              created_at: new Date().toISOString(),
              citations: finalCitations,
            },
          ]);
        } else {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === streamMsgId
                ? { ...m, id: finalMsgId, content: resolvedContent, citations: finalCitations }
                : m
            )
          );
        }

        if (finalConvId && finalConvId !== activeConversationId) {
          setActiveConversationId(finalConvId);
        }
        fetchConversations(historySearch);

        if (ttsEnabled && ttsSupported && resolvedContent) {
          speak(resolvedContent);
        } else {
          setWolfState('idle');
        }
        return;
      }

      const data = await res.json();

      if (data.conversationId && data.conversationId !== activeConversationId) {
        setActiveConversationId(data.conversationId);
      }
      fetchConversations(historySearch);

      setPendingAction(data.pendingAction ?? null);

      const assistantMsg: MessageItem = {
        id: data.messageId || `asst-${Date.now()}`,
        role: 'assistant',
        content: data.response || '...',
        created_at: new Date().toISOString(),
        citations: data.citations,
      };

      setMessages((prev) => [...prev, assistantMsg]);

      if (ttsEnabled && ttsSupported && data.response) {
        speak(data.response);
      } else {
        setWolfState('idle');
      }
    } catch (err: unknown) {
      const errorText = err instanceof Error ? err.message : 'Unknown error';
      if (streamMessageAdded) {
        setMessages((prev) => prev.filter((m) => m.id !== streamMsgId));
      }
      setWolfState('error');
      setFailedDraft({ text: trimmed, error: errorText });
      setToastMessage(`Transmission failed: ${errorText}`);
      setTimeout(() => setWolfState('idle'), 3000);
    } finally {
      setIsStreaming(false);
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleToggleMic = () => {
    if (!sttSupported) {
      setToastMessage('Speech recognition not supported in this browser.');
      return;
    }
    if (voiceInputState === 'listening') {
      stopListening();
    } else {
      startListening();
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-[#0a0a0f] text-[#e2e8f0] overflow-hidden">
      {/* Top HUD Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#2a2a3a] bg-[#111118] shrink-0">
        <div className="flex items-center gap-3">
          <Wolf3DCompanion
            state={wolfState}
            size="sm"
            preferredMode="3d_webgl"
          />
          <div>
            <h1 className="font-orbitron text-sm font-bold tracking-wider text-white">
              VICTOR NOCTIS
            </h1>
            <span className="text-[10px] font-mono text-slate-500 uppercase tracking-widest block">
              STATUS: {wolfState.toUpperCase()}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Project Scope Tag (M2.8) */}
          <input
            type="text"
            value={projectTag}
            onChange={(e) => setProjectTag(e.target.value)}
            placeholder="Project tag..."
            title="Scope Victor memory & retrieval to a specific project"
            className="hidden sm:block w-28 bg-[#1a1a24] border border-[#2a2a3a] rounded-lg px-2.5 py-1.5 text-xs font-mono text-purple-200 placeholder-slate-500 focus:outline-none focus:border-purple-400"
          />

          {/* TTS Toggle */}
          <button
            type="button"
            onClick={() => {
              const next = !ttsEnabled;
              setTtsEnabled(next);
              localStorage.setItem('vic_tts_enabled', String(next));
            }}
            title={ttsEnabled ? 'Mute Victor Voice' : 'Enable Victor Voice'}
            className={`p-2 rounded-lg border text-xs font-mono transition-colors ${
              ttsEnabled
                ? 'bg-sky-500/10 border-sky-500/30 text-sky-400'
                : 'bg-[#1a1a24] border-[#2a2a3a] text-slate-500'
            }`}
          >
            {ttsEnabled ? '🔊 Voice ON' : '🔇 Muted'}
          </button>

          {/* New Directive Button */}
          <button
            type="button"
            onClick={createNewConversation}
            className="p-2 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 text-xs font-mono text-sky-300"
            title="Start New Conversation"
          >
            + New
          </button>

          {/* Conversations Drawer Button */}
          <button
            type="button"
            onClick={() => setShowConvDrawer(!showConvDrawer)}
            className={`p-2 rounded-lg border text-xs font-mono transition-colors ${
              showConvDrawer
                ? 'bg-sky-500/20 border-sky-500/50 text-sky-300'
                : 'bg-[#1a1a24] hover:bg-[#252533] border-[#2a2a3a] text-slate-300'
            }`}
          >
            History ☰
          </button>
        </div>
      </div>

      {/* Main Content + History Drawer Container */}
      <div className="flex-1 flex overflow-hidden relative">
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 select-none">
            <Wolf3DCompanion state={wolfState} size="md" preferredMode="3d_webgl" />
            <h3 className="font-orbitron text-base font-bold text-white mt-4">
              COMMUNICATION CHANNEL READY
            </h3>
            <p className="text-xs font-mono text-slate-400 mt-1 max-w-sm">
              Speak or transmit directives. Victor responds via real intelligence, hybrid memory,
              and tool execution.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex gap-3 max-w-3xl ${
                  isUser ? 'ml-auto justify-end' : 'mr-auto justify-start'
                }`}
              >
                {!isUser && (
                  <div className="shrink-0 mt-1">
                    <WolfAvatar state={wolfState === 'speaking' ? 'speaking' : 'idle'} size="sm" />
                  </div>
                )}
                <div
                  className={`p-3.5 rounded-xl text-sm leading-relaxed ${
                    isUser
                      ? 'bg-sky-950/40 border border-sky-500/40 text-sky-100 rounded-br-none shadow-sm'
                      : 'bg-[#1a1a24] border border-[#2a2a3a] text-slate-200 rounded-bl-none shadow-md font-sans whitespace-pre-wrap'
                  }`}
                >
                  <div>{msg.content}</div>
                  {!isUser && msg.citations && msg.citations.length > 0 && (
                    <div className="mt-2.5 pt-2 border-t border-[#2a2a3a]/80 flex flex-wrap gap-1.5">
                      {msg.citations.map((cit) => (
                        <span
                          key={`${cit.documentId}-${cit.chunkIndex}`}
                          title={cit.excerpt}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-500/10 border border-sky-500/30 text-[10px] font-mono text-sky-300"
                        >
                          📄 {cit.documentTitle} #{cit.chunkIndex + 1} ({Math.round(cit.score * 100)}%)
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {/* Live speech recognition transcription preview */}
        {voiceInputState === 'listening' && liveTranscript && (
          <div className="flex gap-3 max-w-3xl ml-auto justify-end">
            <div className="p-3.5 rounded-xl text-sm bg-sky-950/20 border border-sky-500/30 text-sky-300 italic animate-pulse">
              🎤 {liveTranscript}
            </div>
          </div>
        )}

        {/* Loading / Streaming indicator */}
        {isLoading && !isStreaming && (
          <div className="flex gap-3 mr-auto items-center">
            <div className="shrink-0">
              <WolfAvatar state="thinking" size="sm" />
            </div>
            <div className="p-3 rounded-xl bg-[#1a1a24] border border-[#2a2a3a] text-xs font-mono text-purple-400 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-purple-400 animate-ping" />
              Thinking...
            </div>
          </div>
        )}

        {/* Inline VTE L3 Approval Gate */}
        {pendingAction && (
          <div className="max-w-xl p-4 rounded-xl bg-amber-500/10 border border-amber-500/40 text-amber-100 space-y-2.5 shadow-lg">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono uppercase tracking-widest text-amber-400 font-bold">
                VTE L3 Approval Required
              </span>
              <span className="text-[10px] font-mono text-amber-300/80">
                {pendingAction.capabilityId}
              </span>
            </div>
            <p className="text-sm font-medium text-white">{pendingAction.actionName}</p>
            {Object.keys(pendingAction.params || {}).length > 0 && (
              <pre className="text-[11px] font-mono text-amber-200/80 bg-black/30 p-2 rounded border border-amber-500/20 overflow-x-auto">
                {JSON.stringify(pendingAction.params, null, 2)}
              </pre>
            )}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={isLoading}
                onClick={() => submitApprovalDecision('approve')}
                className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black text-xs font-mono font-bold"
              >
                Approve &amp; Execute
              </button>
              <button
                type="button"
                disabled={isLoading}
                onClick={() => submitApprovalDecision('deny')}
                className="px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 disabled:opacity-50 border border-red-500/40 text-red-300 text-xs font-mono"
              >
                Deny
              </button>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Conversation History & Search Drawer */}
      {showConvDrawer && (
        <aside className="w-80 border-l border-[#2a2a3a] bg-[#0e0e16] flex flex-col shrink-0 z-20">
          <div className="p-3 border-b border-[#2a2a3a] flex items-center justify-between gap-2">
            <span className="font-orbitron text-xs font-bold tracking-wider text-sky-400">
              DIRECTIVE HISTORY
            </span>
            <button
              type="button"
              onClick={() => setShowConvDrawer(false)}
              className="text-xs font-mono text-slate-400 hover:text-white px-1.5 py-0.5"
            >
              ✕
            </button>
          </div>
          <div className="p-3 border-b border-[#2a2a3a] space-y-2">
            <input
              type="search"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Search titles & messages..."
              className="w-full bg-[#161622] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500 font-mono"
            />
            <button
              type="button"
              onClick={createNewConversation}
              className="w-full py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-xs font-mono text-sky-300"
            >
              + Start New Directive
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {conversations.length === 0 ? (
              <p className="text-xs font-mono text-slate-500 text-center py-6">
                {historySearch ? 'No matching directives found.' : 'No directives logged yet.'}
              </p>
            ) : (
              conversations.map((conv) => {
                const isActive = conv.id === activeConversationId;
                const isEditing = editingConvId === conv.id;
                return (
                  <div
                    key={conv.id}
                    className={`group rounded-lg border p-2.5 transition-colors ${
                      isActive
                        ? 'bg-sky-950/35 border-sky-500/50 text-white'
                        : 'bg-[#14141f] hover:bg-[#1a1a28] border-[#242435] text-slate-300'
                    }`}
                  >
                    {isEditing ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleRenameConversation(conv.id);
                            if (e.key === 'Escape') setEditingConvId(null);
                          }}
                          className="flex-1 bg-[#0a0a0f] border border-sky-500/50 rounded px-2 py-1 text-xs text-white focus:outline-none"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => handleRenameConversation(conv.id)}
                          className="text-[11px] font-mono text-emerald-400 px-1.5"
                        >
                          Save
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveConversationId(conv.id);
                            setPendingAction(null);
                            setFailedDraft(null);
                            setShowConvDrawer(false);
                          }}
                          className="text-left flex-1 min-w-0"
                        >
                          <div className="text-xs font-medium truncate">
                            {conv.title || 'New Directive'}
                          </div>
                          <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                            {new Date(conv.updated_at).toLocaleString()}
                          </div>
                        </button>
                        <div className="flex items-center gap-1 shrink-0 opacity-70 group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingConvId(conv.id);
                              setEditingTitle(conv.title || 'New Directive');
                            }}
                            title="Rename"
                            className="text-[11px] font-mono text-slate-400 hover:text-sky-300 px-1"
                          >
                            ✎
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteConversation(conv.id)}
                            title="Delete"
                            className="text-[11px] font-mono text-slate-400 hover:text-red-400 px-1"
                          >
                            🗑
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </aside>
      )}
      </div>

      {/* Inline Error Recovery & Toast Alert */}
      {(toastMessage || failedDraft) && (
        <div className="mx-4 mb-2 p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-mono flex items-center justify-between gap-3">
          <span className="truncate">{failedDraft?.error || toastMessage}</span>
          <div className="flex items-center gap-2 shrink-0">
            {failedDraft && (
              <button
                type="button"
                onClick={() => handleSendMessage(failedDraft.text)}
                className="px-2.5 py-1 rounded bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-200 font-bold"
              >
                Retry
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setToastMessage(null);
                setFailedDraft(null);
              }}
              className="text-slate-400 hover:text-white"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Bottom Message Input Dock */}
      <div className="border-t border-[#2a2a3a] bg-[#111118] p-3 shrink-0">
        <div className="max-w-4xl mx-auto flex items-end gap-2.5">
          {/* Voice Input Mic Button */}
          <button
            type="button"
            onClick={handleToggleMic}
            className={`p-3 rounded-xl border text-sm transition-colors ${
              voiceInputState === 'listening'
                ? 'bg-red-500/20 border-red-500 text-red-400 animate-pulse'
                : 'bg-[#1a1a24] hover:bg-[#252533] border-[#2a2a3a] text-slate-300'
            }`}
            title={voiceInputState === 'listening' ? 'Stop Listening' : 'Voice Input'}
          >
            {voiceInputState === 'listening' ? '🛑' : '🎤'}
          </button>

          {/* Text Area */}
          <textarea
            ref={textareaRef}
            rows={1}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type directive... (Enter to send, Shift+Enter for new line)"
            className="flex-1 bg-[#1a1a24] border border-[#2a2a3a] rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-sky-500 font-sans resize-none max-h-40"
          />

          {/* Transmit Button */}
          <button
            type="button"
            onClick={() => handleSendMessage()}
            disabled={isLoading || !inputText.trim()}
            className="p-3 bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-black font-bold rounded-xl transition-colors shrink-0"
            title="Transmit"
          >
            →
          </button>
        </div>
      </div>
    </div>
  );
}
