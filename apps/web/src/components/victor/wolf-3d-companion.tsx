'use client';

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { WolfAvatar, type WolfState } from './wolf-avatar';
import type { CompanionRenderMode } from '@victor/shared';

const Wolf3DScene = dynamic(
  () => import('./Wolf3DScene').then((m) => m.Wolf3DScene),
  {
    ssr: false,
    loading: () => null,
  }
);

export interface Wolf3DCompanionProps {
  state?: WolfState;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  modelUrl?: string;
  preferredMode?: CompanionRenderMode;
  onModeChange?: (mode: CompanionRenderMode) => void;
  onTap?: () => void;
  onDoubleTap?: () => void;
}

export function Wolf3DCompanion({
  state = 'idle',
  size = 'md',
  className = '',
  preferredMode = '3d_webgl',
  onModeChange,
  onTap,
  onDoubleTap,
}: Wolf3DCompanionProps) {
  const [renderMode, setRenderMode] = useState<CompanionRenderMode>(preferredMode);
  const [hasWebGL, setHasWebGL] = useState(false);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    // Detect WebGL availability on client
    if (typeof window !== 'undefined') {
      try {
        const canvas = document.createElement('canvas');
        const gl =
          canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
        setHasWebGL(Boolean(gl));
      } catch {
        setHasWebGL(false);
      }
    }
  }, []);

  const toggleRenderMode = () => {
    const nextMode: CompanionRenderMode =
      renderMode === '3d_webgl' ? '2d_svg' : '3d_webgl';
    setRenderMode(nextMode);
    onModeChange?.(nextMode);
  };

  const animState = state as any;

  return (
    <div className={`relative flex flex-col items-center justify-center ${className}`}>
      {renderMode === '3d_webgl' && hasWebGL && !hasError ? (
        <React.Suspense fallback={<WolfAvatar state={state} size={size} />}>
          <Wolf3DScene
            state={animState}
            size={size}
            onTap={onTap}
            onDoubleTap={onDoubleTap}
          />
        </React.Suspense>
      ) : (
        // Standard High-Performance 2D SVG Avatar fallback
        <div onClick={onTap} onDoubleClick={onDoubleTap} className="cursor-pointer">
          <WolfAvatar state={state} size={size} />
        </div>
      )}

      {/* Mode toggle button (accessible, discoverable tap action) */}
      {hasWebGL && size !== 'sm' && (
        <button
          type="button"
          onClick={toggleRenderMode}
          aria-label={`Switch companion display to ${renderMode === '3d_webgl' ? '2D' : '3D'}`}
          className="mt-1 px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wider text-slate-500 hover:text-slate-300 transition-colors"
        >
          {renderMode === '3d_webgl' ? '2D mode' : '3D mode'}
        </button>
      )}
    </div>
  );
}
