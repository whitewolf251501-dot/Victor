'use client';

import { useState, useEffect, useRef, useCallback } from 'react';

export type VoiceInputState =
  | 'idle'
  | 'requesting_permission'
  | 'listening'
  | 'processing'
  | 'error';

export type VoiceInputError =
  | 'permission_denied'
  | 'not_supported'
  | 'network_error'
  | 'timeout'
  | 'no_speech';

export interface VoiceInputMetrics {
  captureInitMs: number | null;
  firstSpeechMs: number | null;
  sttDurationMs: number | null;
  submittedAt: string | null;
}

export interface UseVoiceInputOptions {
  onAutoSubmit?: (transcript: string, metrics: VoiceInputMetrics) => void;
  onSpeechStart?: () => void;
  silenceTimeoutMs?: number;
  noSpeechTimeoutMs?: number;
  maxListenMs?: number;
  lang?: string;
}

export function useVoiceInput({
  onAutoSubmit,
  onSpeechStart,
  silenceTimeoutMs = 1300,
  noSpeechTimeoutMs = 8000,
  maxListenMs = 30000,
  lang = 'en-US',
}: UseVoiceInputOptions = {}) {
  const [state, setState] = useState<VoiceInputState>('idle');
  const [transcript, setTranscript] = useState('');
  const [isSpeechDetected, setIsSpeechDetected] = useState(false);
  const [error, setError] = useState<VoiceInputError | null>(null);
  const [isSupported, setIsSupported] = useState(false);
  const [metrics, setMetrics] = useState<VoiceInputMetrics>({
    captureInitMs: null,
    firstSpeechMs: null,
    sttDurationMs: null,
    submittedAt: null,
  });

  const recognitionRef = useRef<any>(null);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noSpeechTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const maxListenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestTranscriptRef = useRef('');
  const submittedRef = useRef(false);
  const sessionStartRef = useRef<number>(0);
  const firstSpeechAtRef = useRef<number | null>(null);
  const captureInitMsRef = useRef<number | null>(null);

  const onAutoSubmitRef = useRef(onAutoSubmit);
  const onSpeechStartRef = useRef(onSpeechStart);
  useEffect(() => {
    onAutoSubmitRef.current = onAutoSubmit;
    onSpeechStartRef.current = onSpeechStart;
  }, [onAutoSubmit, onSpeechStart]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const SpeechRecognition =
        (window as any).SpeechRecognition ||
        (window as any).webkitSpeechRecognition;
      setIsSupported(Boolean(SpeechRecognition));
    }
  }, []);

  const clearAllTimers = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (noSpeechTimerRef.current) {
      clearTimeout(noSpeechTimerRef.current);
      noSpeechTimerRef.current = null;
    }
    if (maxListenTimerRef.current) {
      clearTimeout(maxListenTimerRef.current);
      maxListenTimerRef.current = null;
    }
  }, []);

  const teardownRecognition = useCallback((abort = false) => {
    clearAllTimers();
    setIsSpeechDetected(false);
    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      try {
        if (abort) {
          rec.abort();
        } else {
          rec.stop();
        }
      } catch {
        // Recognition already ended
      }
    }
  }, [clearAllTimers]);

  const submitTranscript = useCallback(
    (text: string) => {
      if (submittedRef.current) return;
      const clean = text.trim();
      if (!clean) {
        teardownRecognition(false);
        setState('idle');
        return;
      }

      submittedRef.current = true;
      const now = performance.now();
      const finalMetrics: VoiceInputMetrics = {
        captureInitMs: captureInitMsRef.current,
        firstSpeechMs:
          firstSpeechAtRef.current !== null && sessionStartRef.current > 0
            ? Math.round(firstSpeechAtRef.current - sessionStartRef.current)
            : null,
        sttDurationMs:
          sessionStartRef.current > 0 ? Math.round(now - sessionStartRef.current) : null,
        submittedAt: new Date().toISOString(),
      };
      setMetrics(finalMetrics);
      setState('processing');
      teardownRecognition(false);
      onAutoSubmitRef.current?.(clean, finalMetrics);
    },
    [teardownRecognition]
  );

  const stopListening = useCallback(() => {
    if (latestTranscriptRef.current.trim() && !submittedRef.current) {
      submitTranscript(latestTranscriptRef.current);
      return;
    }
    teardownRecognition(false);
    setState('idle');
  }, [submitTranscript, teardownRecognition]);

  const cancelListening = useCallback(() => {
    submittedRef.current = true;
    latestTranscriptRef.current = '';
    setTranscript('');
    setError(null);
    teardownRecognition(true);
    setState('idle');
  }, [teardownRecognition]);

  const markIdle = useCallback(() => {
    setState((current) => (current === 'processing' ? 'idle' : current));
  }, []);

  const startListening = useCallback(async () => {
    setError(null);
    setTranscript('');
    latestTranscriptRef.current = '';
    submittedRef.current = false;
    firstSpeechAtRef.current = null;
    captureInitMsRef.current = null;
    clearAllTimers();

    if (typeof window === 'undefined') return;

    const SpeechRecognition =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setIsSupported(false);
      setError('not_supported');
      setState('error');
      return;
    }

    // Stop any previous session cleanly before starting a new one
    teardownRecognition(true);
    sessionStartRef.current = performance.now();
    setState('requesting_permission');

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.lang = lang;

      recognition.onstart = () => {
        captureInitMsRef.current = Math.round(performance.now() - sessionStartRef.current);
        setState('listening');

        // Guard against stuck mic when user says nothing
        noSpeechTimerRef.current = setTimeout(() => {
          if (!latestTranscriptRef.current.trim() && !submittedRef.current) {
            setError('no_speech');
            teardownRecognition(true);
            setState('error');
          }
        }, noSpeechTimeoutMs);

        // Hard cap on single listening turn so recognition never hangs indefinitely
        maxListenTimerRef.current = setTimeout(() => {
          if (!submittedRef.current) {
            if (latestTranscriptRef.current.trim()) {
              submitTranscript(latestTranscriptRef.current);
            } else {
              setError('timeout');
              teardownRecognition(true);
              setState('error');
            }
          }
        }, maxListenMs);
      };

      recognition.onspeechstart = () => {
        if (firstSpeechAtRef.current === null) {
          firstSpeechAtRef.current = performance.now();
        }
        setIsSpeechDetected(true);
        if (noSpeechTimerRef.current) {
          clearTimeout(noSpeechTimerRef.current);
          noSpeechTimerRef.current = null;
        }
        onSpeechStartRef.current?.();
      };

      recognition.onspeechend = () => {
        setIsSpeechDetected(false);
      };

      recognition.onresult = (event: any) => {
        if (submittedRef.current) return;
        if (firstSpeechAtRef.current === null) {
          firstSpeechAtRef.current = performance.now();
          onSpeechStartRef.current?.();
        }
        if (noSpeechTimerRef.current) {
          clearTimeout(noSpeechTimerRef.current);
          noSpeechTimerRef.current = null;
        }

        const segments: string[] = [];
        let hasFinal = false;
        for (let i = 0; i < event.results.length; i++) {
          const result = event.results[i];
          const piece = String(result?.[0]?.transcript ?? '').trim();
          if (piece) segments.push(piece);
          if (result?.isFinal) hasFinal = true;
        }

        const combined = segments.join(' ').replace(/\s+/g, ' ').trim();
        setTranscript(combined);
        latestTranscriptRef.current = combined;

        if (silenceTimerRef.current) {
          clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = null;
        }

        if (combined.length > 0) {
          const delay = hasFinal ? Math.min(silenceTimeoutMs, 650) : silenceTimeoutMs;
          silenceTimerRef.current = setTimeout(() => {
            submitTranscript(latestTranscriptRef.current);
          }, delay);
        }
      };

      recognition.onerror = (event: any) => {
        clearAllTimers();
        setIsSpeechDetected(false);
        const code = String(event?.error ?? '');
        if (code === 'aborted') {
          setState('idle');
          return;
        }
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setError('permission_denied');
        } else if (code === 'no-speech') {
          setError('no_speech');
        } else {
          setError('network_error');
        }
        recognitionRef.current = null;
        setState('error');
      };

      recognition.onend = () => {
        clearAllTimers();
        setIsSpeechDetected(false);
        recognitionRef.current = null;
        if (!submittedRef.current && latestTranscriptRef.current.trim()) {
          submitTranscript(latestTranscriptRef.current);
          return;
        }
        setState((current) => (current === 'listening' || current === 'requesting_permission' ? 'idle' : current));
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setError('network_error');
      setState('error');
    }
  }, [clearAllTimers, lang, maxListenMs, noSpeechTimeoutMs, silenceTimeoutMs, submitTranscript, teardownRecognition]);

  useEffect(() => {
    return () => {
      teardownRecognition(true);
    };
  }, [teardownRecognition]);

  return {
    state,
    transcript,
    isSpeechDetected,
    error,
    metrics,
    isSupported,
    startListening,
    stopListening,
    cancelListening,
    markIdle,
  };
}
