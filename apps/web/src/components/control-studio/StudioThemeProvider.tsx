'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { WolfAvatar } from '@/components/victor/wolf-avatar';

interface ThemePayload {
  accentColor: string;
  hudDensity: 'compact' | 'comfortable';
  companionScale: number;
}

const DEFAULT_THEME: ThemePayload = {
  accentColor: '#20caff',
  hudDensity: 'comfortable',
  companionScale: 1.0,
};

/**
 * Syncs owner Visual Customization & Experience Mode from Control Studio + Preferences
 * into CSS custom properties (--vic-accent, --vic-companion-scale) and renders a
 * persistent, hideable floating Living Companion mini-orb across dashboard routes.
 */
export function StudioThemeProvider() {
  const pathname = usePathname();
  const [theme, setTheme] = useState<ThemePayload>(DEFAULT_THEME);
  const [isHidden, setIsHidden] = useState(false);

  const applyTheme = (next: ThemePayload) => {
    setTheme(next);
    if (typeof document !== 'undefined') {
      document.documentElement.style.setProperty('--vic-accent', next.accentColor);
      document.documentElement.style.setProperty('--vic-companion-scale', String(next.companionScale));
      document.documentElement.dataset.vicDensity = next.hudDensity;
    }
  };

  useEffect(() => {
    const savedHidden = localStorage.getItem('vic_companion_hidden') === 'true';
    setIsHidden(savedHidden);

    let active = true;
    Promise.all([
      fetch('/api/victor/studio').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/settings/preferences').then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([studioData, prefsData]) => {
        if (!active) return;
        const accentColor = studioData?.studio?.visualTheme?.accentColor ?? DEFAULT_THEME.accentColor;
        const hudDensity = studioData?.studio?.visualTheme?.hudDensity ?? DEFAULT_THEME.hudDensity;
        const companionScale = prefsData?.preferences?.companionScale ?? DEFAULT_THEME.companionScale;
        applyTheme({ accentColor, hudDensity, companionScale });
      })
      .catch(() => {});

    const onThemeUpdated = (evt: Event) => {
      const detail = (evt as CustomEvent<Partial<ThemePayload>>).detail;
      if (!detail) return;
      setTheme((prev) => {
        const merged = { ...prev, ...detail };
        applyTheme(merged);
        return merged;
      });
    };

    window.addEventListener('victor:theme-updated', onThemeUpdated);
    return () => {
      active = false;
      window.removeEventListener('victor:theme-updated', onThemeUpdated);
    };
  }, []);

  if (pathname === '/chat') return null;

  const toggleHidden = () => {
    const next = !isHidden;
    setIsHidden(next);
    localStorage.setItem('vic_companion_hidden', String(next));
  };

  return (
    <div className="hidden md:flex max-h-[500px]:hidden fixed bottom-6 left-[76px] lg:left-[236px] z-30 items-center gap-2 select-none">
      {isHidden ? (
        <button
          type="button"
          onClick={toggleHidden}
          className="px-2.5 py-1 rounded-full bg-[#0a121e]/90 border border-[#1b2a40] text-[10px] font-mono text-slate-400 hover:text-white shadow-md"
          title="Show Victor Companion"
        >
          🐺 Companion
        </button>
      ) : (
        <div
          className="flex items-center gap-2 px-2.5 py-1.5 rounded-full bg-[#0a121e]/95 border shadow-lg backdrop-blur-md transition-transform"
          style={{
            borderColor: `${theme.accentColor}55`,
            transform: `scale(${Math.min(1.15, Math.max(0.85, theme.companionScale))})`,
          }}
        >
          <Link href="/chat" title="Open Victor Chat">
            <WolfAvatar state="idle" size="sm" />
          </Link>
          <Link href="/chat" className="text-[10px] font-mono text-slate-200 hover:text-white pr-1">
            <span className="block font-bold tracking-wider" style={{ color: theme.accentColor }}>
              VICTOR LIVE
            </span>
            <span className="text-slate-400">Tap to talk</span>
          </Link>
          <button
            type="button"
            onClick={toggleHidden}
            title="Hide Companion"
            className="text-[10px] text-slate-500 hover:text-white px-1"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
