'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

interface RadialNode {
  label: string;
  href: string;
  short: string;
  angleDeg: number;
}

const RADIAL_NODES: RadialNode[] = [
  { label: 'Command', href: '/dashboard', short: 'CMD', angleDeg: -90 },
  { label: 'Chat', href: '/chat', short: 'CHT', angleDeg: -120 },
  { label: 'Tasks', href: '/productivity', short: 'TSK', angleDeg: -150 },
  { label: 'Memory', href: '/memories', short: 'MEM', angleDeg: -180 },
  { label: 'Studio', href: '/studio', short: 'STD', angleDeg: -135 },
  { label: 'Settings', href: '/settings', short: 'CFG', angleDeg: -60 },
];

/**
 * M5.9 — Contextual Radial Navigation Orb
 * Available across desktop, tablet, and landscape Android viewports (Ctrl+Space or tap).
 */
export function RadialCommandMenu() {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.code === 'Space') {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="fixed bottom-20 right-4 md:bottom-6 md:right-6 max-h-[500px]:bottom-3 max-h-[500px]:right-3 z-40 select-none">
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-[1px] z-30"
          onClick={() => setIsOpen(false)}
          aria-hidden="true"
        />
      )}

      <div className="relative z-40 flex items-center justify-center">
        {isOpen && (
          <div className="absolute bottom-14 right-0 w-72 sm:w-80 p-3 rounded-2xl bg-[#0a121e]/95 border border-[#20caff]/40 shadow-[0_0_30px_rgba(32,202,255,0.2)] backdrop-blur-xl">
            <div className="flex items-center justify-between px-1 pb-2 mb-2 border-b border-[#1b2a40]">
              <span className="font-orbitron text-[10px] tracking-widest text-[#20caff] uppercase font-bold">
                RADIAL COMMAND RING
              </span>
              <span className="text-[9px] font-mono text-slate-400">Ctrl+Space</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {RADIAL_NODES.map((node) => {
                const isActive = pathname === node.href;
                return (
                  <Link
                    key={node.href}
                    href={node.href}
                    onClick={() => setIsOpen(false)}
                    className={`flex flex-col items-center justify-center py-2.5 px-2 rounded-xl border text-center transition-all ${
                      isActive
                        ? 'bg-[#20caff]/20 border-[#20caff] text-[#20caff] shadow-[0_0_12px_rgba(32,202,255,0.25)]'
                        : 'bg-[#070b12] border-[#1b2a40] text-slate-300 hover:border-[#20caff]/50 hover:text-white'
                    }`}
                  >
                    <span className="font-orbitron text-[10px] font-bold tracking-wider">
                      {node.short}
                    </span>
                    <span className="text-[10px] font-mono mt-0.5">{node.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-label="Toggle Radial Command Navigation"
          title="Radial Command Navigation (Ctrl+Space)"
          style={
            isOpen
              ? { backgroundColor: 'var(--vic-accent, #20caff)' }
              : { borderColor: 'var(--vic-accent, #20caff)', color: 'var(--vic-accent, #20caff)' }
          }
          className={`w-12 h-12 rounded-full border-2 flex items-center justify-center font-orbitron text-xs font-black tracking-wider transition-all shadow-lg ${
            isOpen
              ? 'border-white text-[#03101b] rotate-45 shadow-[0_0_24px_#20caff]'
              : 'bg-[#0a121e]/95 hover:bg-[#20caff]/15 shadow-[0_0_16px_rgba(32,202,255,0.3)]'
          }`}
        >
          {isOpen ? '✕' : '◈'}
        </button>
      </div>
    </div>
  );
}
