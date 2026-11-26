'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { WolfAvatar, type WolfState } from '@/components/victor/wolf-avatar';
import { Wolf3DCompanion } from '@/components/victor/wolf-3d-companion';
import { useVoiceInput } from '@/hooks/useVoiceInput';
import { useVoiceOutput } from '@/hooks/useVoiceOutput';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';

interface MessageItem {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  created_at: string;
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
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showConvDrawer, setShowConvDrawer] = useState(false);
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

  // Fetch conversations list
  const fetchConversations = useCallback(async () => {
    try {
      const res = await fetch('/api/victor/conversations');
      if (res.ok) {
        const data = await res.json();
        setConversations(data.conversations || []);
        if (data.conversations?.length > 0 && !activeConversationId) {
          setActiveConversationId(data.conversations[0].id);
        }
      }
    } catch (err) {
      console.error('Failed to load conversations:', err);
    }
  }, [activeConversationId]);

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
    fetchConversations();
  }, [fetchConversations]);

  useEffect(() => {
    if (activeConversationId) {
      fetchMessages(activeConversationId);
    }
  }, [activeConversationId, fetchMessages]);

  const handleSendMessage = async (customText?: string) => {
    handleSendMessageRef.current = handleSendMessage;
    const textToSend = customText ?? inputText;
    if (!textToSend.trim() || isLoading) return;

    if (ttsState === 'speaking') {
      cancelTts();
    }

    const optimisticId = `temp-${Date.now()}`;
    const userMsg: MessageItem = {
      id: optimisticId,
      role: 'user',
      content: textToSend.trim(),
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!customText) setInputText('');
    setIsLoading(true);
    setWolfState('thinking');

    try {
      const res = await fetch('/api/victor/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: textToSend.trim(),
          conversationId: activeConversationId || undefined,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `HTTP ${res.status}`);
      }

      const data = await res.json();

      if (data.conversationId && data.conversationId !== activeConversationId) {
        setActiveConversationId(data.conversationId);
        fetchConversations();
      }

      const assistantMsg: MessageItem = {
        id: data.messageId || `asst-${Date.now()}`,
        role: 'assistant',
        content: data.response || '...',
        created_at: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, assistantMsg]);

      // Handle TTS playback
      if (ttsEnabled && ttsSupported && data.response) {
        speak(data.response);
      } else {
        setWolfState('idle');
      }
    } catch (err: unknown) {
      const errorText = err instanceof Error ? err.message : 'Unknown error';
      setWolfState('error');
      setToastMessage(`Transmission failed: ${errorText}`);
      setTimeout(() => setWolfState('idle'), 3000);
    } finally {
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

        <div className="flex items-center gap-2">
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

          {/* Conversations Drawer Button */}
          <button
            type="button"
            onClick={() => setShowConvDrawer(!showConvDrawer)}
            className="p-2 rounded-lg bg-[#1a1a24] hover:bg-[#252533] border border-[#2a2a3a] text-xs font-mono text-slate-300"
          >
            History ☰
          </button>
        </div>
      </div>

      {/* Main Messages Viewport */}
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
                  {msg.content}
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

        {/* Loading indicator */}
        {isLoading && (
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

        <div ref={messagesEndRef} />
      </div>

      {/* Toast Alert */}
      {toastMessage && (
        <div className="mx-4 mb-2 p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-mono flex items-center justify-between">
          <span>{toastMessage}</span>
          <button type="button" onClick={() => setToastMessage(null)} className="text-slate-400">
            ✕
          </button>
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
