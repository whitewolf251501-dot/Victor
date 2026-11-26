'use client';

import React, { useEffect, useState } from 'react';

export interface VoiceWaveformProps {
  state?: 'idle' | 'listening' | 'speaking' | 'thinking' | string;
  className?: string;
  barCount?: number;
}

export default function VoiceWaveform({
  state = 'idle',
  className = '',
  barCount = 28,
}: VoiceWaveformProps) {
  const [bars, setBars] = useState<number[]>(() =>
    Array.from({ length: barCount }, () => 15)
  );

  useEffect(() => {
    let animId: number;
    let step = 0;

    const updateBars = () => {
      step += 0.15;
      setBars((prev) =>
        prev.map((_, i) => {
          if (state === 'listening') {
            // High dynamic range audio input fluctuation
            const noise = Math.sin(step * 3 + i * 0.8) * Math.cos(step * 2 - i * 0.4);
            const raw = Math.abs(noise) * 75 + Math.random() * 25;
            return Math.min(100, Math.max(12, raw));
          } else if (state === 'speaking') {
            // Smooth undulating speech cadence
            const wave = Math.sin(step * 2 + i * 0.35) * 45 + 50;
            return Math.min(100, Math.max(15, wave + (i % 2 === 0 ? 10 : -5)));
          } else if (state === 'thinking') {
            // Sweeping neural wave
            const sweep = Math.sin(step * 1.5 + (i / barCount) * Math.PI * 2) * 35 + 45;
            return Math.min(95, Math.max(15, sweep));
          } else {
            // Ambient idle breathing sine wave
            const idleWave = Math.sin(step * 0.6 + i * 0.25) * 12 + 20;
            return Math.min(45, Math.max(10, idleWave));
          }
        })
      );
      animId = requestAnimationFrame(updateBars);
    };

    animId = requestAnimationFrame(updateBars);
    return () => cancelAnimationFrame(animId);
  }, [state, barCount]);

  const stateLabel =
    state === 'listening'
      ? 'LIVE AUDIO INGESTION'
      : state === 'speaking'
      ? 'NEURAL SPEECH SYNTHESIS'
      : state === 'thinking'
      ? 'REASONING & TOOL DISPATCH'
      : 'AUDIO SENSOR STANDBY';

  const glowColor =
    state === 'listening'
      ? 'rgba(0, 240, 255, 0.6)'
      : state === 'speaking'
      ? 'rgba(56, 189, 248, 0.7)'
      : state === 'thinking'
      ? 'rgba(168, 85, 247, 0.6)'
      : 'rgba(32, 202, 255, 0.2)';

  return (
    <div
      className={`flex flex-col gap-1.5 p-2.5 rounded-xl bg-[#030a16]/80 border border-[#00f0ff]/20 backdrop-blur-md shadow-[0_0_20px_rgba(0,240,255,0.08)] ${className}`}
    >
      <div className="flex items-center justify-between px-1 text-[9px] font-mono tracking-widest text-[#00f0ff]/80">
        <span className="flex items-center gap-1.5">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              state === 'listening'
                ? 'bg-red-400 animate-ping'
                : state === 'speaking'
                ? 'bg-[#00f0ff] animate-pulse'
                : state === 'thinking'
                ? 'bg-purple-400 animate-pulse'
                : 'bg-emerald-400'
            }`}
          />
          {stateLabel}
        </span>
        <span className="text-slate-400">48.0 kHz · PCM</span>
      </div>

      {/* Waveform Equalizer Bars */}
      <div className="h-10 sm:h-12 flex items-center justify-between gap-1 px-1">
        {bars.map((height, idx) => (
          <div
            key={idx}
            className="flex-1 rounded-full transition-all duration-75"
            style={{
              height: `${height}%`,
              backgroundColor:
                state === 'listening'
                  ? '#00f0ff'
                  : state === 'speaking'
                  ? '#38bdf8'
                  : state === 'thinking'
                  ? '#c084fc'
                  : '#0284c7',
              boxShadow: `0 0 8px ${glowColor}`,
              minHeight: '4px',
            }}
          />
        ))}
      </div>
    </div>
  );
}
