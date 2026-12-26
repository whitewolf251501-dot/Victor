'use client';

import { useState, useEffect, useCallback, useRef } from 'react';

export type VoiceOutputState = 'idle' | 'speaking' | 'error';

export interface VoiceOutputMetrics {
  firstAudioMs: number | null;
  chunksSpoken: number;
}

export interface UseVoiceOutputOptions {
  enabled?: boolean;
  rate?: number;
  pitch?: number;
  lang?: string;
}

const MAX_CHUNK_CHARS = 210;

export function cleanTextForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_#`~>]/g, '')
    .replace(/•/g, ', ')
    .replace(/\s*\n+\s*/g, '. ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function splitSpeechChunks(text: string): string[] {
  const clean = cleanTextForSpeech(text);
  if (!clean) return [];
  const sentences = clean.match(/[^.!?]+[.!?]?/g) ?? [clean];
  const chunks: string[] = [];

  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;
    if (trimmed.length <= MAX_CHUNK_CHARS) {
      chunks.push(trimmed);
      continue;
    }
    const words = trimmed.split(/\s+/);
    let buf = '';
    for (const word of words) {
      if (buf.length + word.length + 1 > MAX_CHUNK_CHARS && buf) {
        chunks.push(buf);
        buf = word;
      } else {
        buf = buf ? `${buf} ${word}` : word;
      }
    }
    if (buf) chunks.push(buf);
  }

  return chunks;
}

export function useVoiceOutput({
  enabled = true,
  rate = 1.02,
  pitch = 0.96,
  lang = 'en-US',
}: UseVoiceOutputOptions = {}) {
  const [state, setState] = useState<VoiceOutputState>('idle');
  const [isSupported, setIsSupported] = useState(false);
  const [metrics, setMetrics] = useState<VoiceOutputMetrics>({
    firstAudioMs: null,
    chunksSpoken: 0,
  });

  const synthRef = useRef<SpeechSynthesis | null>(null);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const queueRef = useRef<string[]>([]);
  const streamBufferRef = useRef<string>('');
  const isSpeakingQueueRef = useRef(false);
  const generationRef = useRef(0);
  const watchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const firstQueueAtRef = useRef<number | null>(null);
  const firstAudioRecordedRef = useRef(false);
  const chunksSpokenRef = useRef(0);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const synth = window.speechSynthesis;
      synthRef.current = synth;
      setIsSupported(true);

      const loadVoices = () => {
        voicesRef.current = synth.getVoices();
      };
      loadVoices();
      synth.addEventListener?.('voiceschanged', loadVoices);
      return () => {
        synth.removeEventListener?.('voiceschanged', loadVoices);
      };
    }
  }, []);

  const clearWatchdog = useCallback(() => {
    if (watchdogRef.current) {
      clearTimeout(watchdogRef.current);
      watchdogRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    generationRef.current += 1;
    queueRef.current = [];
    streamBufferRef.current = '';
    isSpeakingQueueRef.current = false;
    firstQueueAtRef.current = null;
    firstAudioRecordedRef.current = false;
    clearWatchdog();
    if (synthRef.current) {
      try {
        synthRef.current.cancel();
      } catch {
        // Ignore cancel errors
      }
    }
    setState('idle');
  }, [clearWatchdog]);

  const pickPreferredVoice = useCallback((): SpeechSynthesisVoice | null => {
    const voices = voicesRef.current.length > 0 ? voicesRef.current : synthRef.current?.getVoices() ?? [];
    if (voices.length === 0) return null;
    const langPrefix = lang.split('-')[0].toLowerCase();
    return (
      voices.find(
        (v) =>
          v.lang.toLowerCase().startsWith(langPrefix) &&
          (v.name.toLowerCase().includes('natural') ||
            v.name.toLowerCase().includes('guy') ||
            v.name.toLowerCase().includes('david') ||
            v.name.toLowerCase().includes('andrew') ||
            v.name.toLowerCase().includes('male'))
      ) ??
      voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix)) ??
      null
    );
  }, [lang]);

  const pumpQueue = useCallback(() => {
    const synth = synthRef.current;
    if (!enabled || !isSupported || !synth) return;
    if (isSpeakingQueueRef.current) return;

    const nextChunk = queueRef.current.shift();
    if (!nextChunk) {
      setState('idle');
      return;
    }

    const gen = generationRef.current;
    isSpeakingQueueRef.current = true;

    try {
      const utterance = new SpeechSynthesisUtterance(nextChunk);
      utterance.rate = rate;
      utterance.pitch = pitch;
      utterance.lang = lang;

      const voice = pickPreferredVoice();
      if (voice) utterance.voice = voice;

      // Chrome speechSynthesis occasionally stalls without firing onend; watchdog prevents stuck speaking state
      clearWatchdog();
      const estimatedMs = Math.max(6000, Math.round((nextChunk.length / Math.max(0.5, rate)) * 110) + 4000);
      watchdogRef.current = setTimeout(() => {
        if (generationRef.current !== gen) return;
        isSpeakingQueueRef.current = false;
        try {
          synth.cancel();
        } catch {}
        pumpQueue();
      }, estimatedMs);

      utterance.onstart = () => {
        if (generationRef.current !== gen) return;
        setState('speaking');
        if (!firstAudioRecordedRef.current && firstQueueAtRef.current !== null) {
          firstAudioRecordedRef.current = true;
          const firstAudioMs = Math.round(performance.now() - firstQueueAtRef.current);
          setMetrics({ firstAudioMs, chunksSpoken: chunksSpokenRef.current });
        }
      };

      utterance.onend = () => {
        if (generationRef.current !== gen) return;
        clearWatchdog();
        isSpeakingQueueRef.current = false;
        chunksSpokenRef.current += 1;
        setMetrics((prev) => ({ ...prev, chunksSpoken: chunksSpokenRef.current }));
        pumpQueue();
      };

      utterance.onerror = (e: SpeechSynthesisErrorEvent) => {
        if (generationRef.current !== gen) return;
        clearWatchdog();
        isSpeakingQueueRef.current = false;
        if (e?.error === 'canceled' || e?.error === 'interrupted') {
          setState('idle');
          return;
        }
        setState('error');
        queueRef.current = [];
        setTimeout(() => {
          if (generationRef.current === gen) setState('idle');
        }, 1200);
      };

      synth.speak(utterance);
    } catch {
      clearWatchdog();
      isSpeakingQueueRef.current = false;
      setState('error');
    }
  }, [clearWatchdog, enabled, isSupported, lang, pickPreferredVoice, pitch, rate]);

  const enqueueChunks = useCallback(
    (chunks: string[]) => {
      if (!enabled || !isSupported || chunks.length === 0) return;
      if (firstQueueAtRef.current === null) {
        firstQueueAtRef.current = performance.now();
        firstAudioRecordedRef.current = false;
        chunksSpokenRef.current = 0;
      }
      queueRef.current.push(...chunks);
      pumpQueue();
    },
    [enabled, isSupported, pumpQueue]
  );

  const speak = useCallback(
    (rawText: string) => {
      if (!enabled || !isSupported) return;
      stop();
      const chunks = splitSpeechChunks(rawText);
      enqueueChunks(chunks);
    },
    [enabled, enqueueChunks, isSupported, stop]
  );

  const startStreamingSession = useCallback(() => {
    stop();
    firstQueueAtRef.current = performance.now();
    firstAudioRecordedRef.current = false;
    chunksSpokenRef.current = 0;
  }, [stop]);

  const pushStreamingDelta = useCallback(
    (delta: string) => {
      if (!enabled || !isSupported || !delta) return;
      streamBufferRef.current += delta;
      // Flush complete sentences immediately for low-latency streaming TTS
      const match = streamBufferRef.current.match(/^([\s\S]*?[.!?\n])(\s+[\s\S]*)$/);
      if (match) {
        const completePart = match[1];
        streamBufferRef.current = match[2] ?? '';
        enqueueChunks(splitSpeechChunks(completePart));
      } else if (streamBufferRef.current.length >= MAX_CHUNK_CHARS) {
        const lastSpace = streamBufferRef.current.lastIndexOf(' ', MAX_CHUNK_CHARS);
        const cut = lastSpace > 40 ? lastSpace : MAX_CHUNK_CHARS;
        const head = streamBufferRef.current.slice(0, cut);
        streamBufferRef.current = streamBufferRef.current.slice(cut).trimStart();
        enqueueChunks(splitSpeechChunks(head));
      }
    },
    [enabled, enqueueChunks, isSupported]
  );

  const flushStreamingSession = useCallback(() => {
    const remaining = streamBufferRef.current.trim();
    streamBufferRef.current = '';
    if (remaining) {
      enqueueChunks(splitSpeechChunks(remaining));
    }
  }, [enqueueChunks]);

  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  return {
    state,
    isSupported,
    metrics,
    speak,
    stop,
    startStreamingSession,
    pushStreamingDelta,
    flushStreamingSession,
  };
}
