'use client';

import React from 'react';
import type { ExperienceMode } from '@victor/shared';

interface StudioShellProps {
  title: string;
  subtitle: string;
  badge?: string;
  mode?: ExperienceMode;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * CS.06 — Canonical Dark Cinematic Tactical HUD Shell shared across Control Studio & Productivity views.
 * Adaptive for desktop viewports and landscape Android layouts.
 */
export function StudioShell({
  title,
  subtitle,
  badge = 'VIC CORE',
  mode = 'simple',
  actions,
  children,
}: StudioShellProps) {
  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#070b12] text-[#e2e8f0] overflow-y-auto">
      <header className="border-b border-[#1b2a40] bg-[#0a121e]/90 backdrop-blur-md px-4 sm:px-6 py-3.5 shrink-0">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#20caff] shadow-[0_0_8px_#20caff]" />
              <h1 className="font-orbitron text-sm sm:text-base font-bold tracking-wider text-white uppercase truncate">
                {title}
              </h1>
              <span className="px-2 py-0.5 rounded bg-[#20caff]/10 border border-[#20caff]/30 text-[10px] font-mono text-[#20caff]">
                {badge}
              </span>
              <span className="px-2 py-0.5 rounded bg-purple-500/10 border border-purple-500/30 text-[10px] font-mono text-purple-300 uppercase">
                {mode} MODE
              </span>
            </div>
            <p className="text-xs font-mono text-slate-400 mt-1 truncate">{subtitle}</p>
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
        </div>
      </header>

      <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-5">{children}</main>
    </div>
  );
}

export function HudCard({
  title,
  subtitle,
  rightSlot,
  children,
  className = '',
}: {
  title?: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-xl bg-[#0a121e] border border-[#1b2a40] p-4 shadow-lg ${className}`}
    >
      {(title || rightSlot) && (
        <div className="flex items-start justify-between gap-2 pb-3 mb-3 border-b border-[#1b2a40]/80">
          <div>
            {title && (
              <h2 className="text-xs font-mono font-bold tracking-wider uppercase text-[#20caff]">
                {title}
              </h2>
            )}
            {subtitle && <p className="text-[11px] font-mono text-slate-400 mt-0.5">{subtitle}</p>}
          </div>
          {rightSlot}
        </div>
      )}
      {children}
    </section>
  );
}

export function HudMetricTile({
  label,
  value,
  accent = 'cyan',
}: {
  label: string;
  value: string | number;
  accent?: 'cyan' | 'emerald' | 'amber' | 'purple';
}) {
  const colorClass =
    accent === 'emerald'
      ? 'text-emerald-400 border-emerald-500/30'
      : accent === 'amber'
      ? 'text-amber-400 border-amber-500/30'
      : accent === 'purple'
      ? 'text-purple-400 border-purple-500/30'
      : 'text-[#20caff] border-[#20caff]/30';

  return (
    <div className={`rounded-xl bg-[#070b12] border ${colorClass} p-3 flex flex-col justify-between`}>
      <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">{label}</span>
      <span className="text-lg sm:text-xl font-orbitron font-bold mt-1">{value}</span>
    </div>
  );
}
