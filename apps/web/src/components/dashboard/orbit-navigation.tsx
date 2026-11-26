'use client';

import React, { useState } from 'react';
import {
  Activity,
  Bot,
  Brain,
  ChevronLeft,
  ChevronRight,
  Database,
  FileText,
  Key,
  Layers,
  RefreshCw,
  Server,
  Settings2,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';

export interface OrbitItem {
  id: string;
  label: string;
  subtitle: string;
  icon: React.ElementType;
  badge?: string;
}

const DEFAULT_ORBIT_ITEMS: OrbitItem[] = [
  { id: 'command', label: 'COMMAND DECK', subtitle: 'HUD & Voice Core', icon: Activity },
  { id: 'intelligence', label: 'NEURAL CORE', subtitle: 'Gemini 2.0 Flash', icon: Sparkles },
  { id: 'conversations', label: 'WORKSPACE', subtitle: 'Conversation Stream', icon: Bot },
  { id: 'memory', label: 'MEMORY BANK', subtitle: 'Vector Memory Store', icon: Brain },
  { id: 'knowledge', label: 'KNOWLEDGE / RAG', subtitle: 'Brave & Document RAG', icon: FileText },
  { id: 'tools', label: 'CAPABILITY FABRIC', subtitle: '19 VTE Tools L0-L4', icon: Wrench },
  { id: 'security', label: 'VTE SECURITY', subtitle: 'Authority & Approvals', icon: ShieldCheck },
  { id: 'health', label: 'SYSTEM HEALTH', subtitle: 'Fleet Telemetry', icon: Server },
  { id: 'settings', label: 'CONFIG / DECK', subtitle: 'Voice & Companion', icon: Settings2 },
];

export interface OrbitNavigationProps {
  activeId: string;
  onSelect: (id: any) => void;
  className?: string;
}

export default function OrbitNavigation({
  activeId,
  onSelect,
  className = '',
}: OrbitNavigationProps) {
  const [scrollIndex, setScrollIndex] = useState(0);

  const activeIdx = DEFAULT_ORBIT_ITEMS.findIndex((item) => item.id === activeId);
  const currentIdx = activeIdx >= 0 ? activeIdx : 0;

  const handlePrev = () => {
    const nextIdx = (currentIdx - 1 + DEFAULT_ORBIT_ITEMS.length) % DEFAULT_ORBIT_ITEMS.length;
    onSelect(DEFAULT_ORBIT_ITEMS[nextIdx].id);
  };

  const handleNext = () => {
    const nextIdx = (currentIdx + 1) % DEFAULT_ORBIT_ITEMS.length;
    onSelect(DEFAULT_ORBIT_ITEMS[nextIdx].id);
  };

  return (
    <div className={`relative w-full overflow-hidden select-none ${className}`}>
      {/* Header bar for Orbit Navigation */}
      <div className="flex items-center justify-between mb-2 px-1">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-[#00f0ff] animate-pulse" />
          <span className="text-[10px] font-mono tracking-widest text-[#00f0ff] uppercase">
            Holographic Orbit Carousel · {currentIdx + 1}/{DEFAULT_ORBIT_ITEMS.length}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={handlePrev}
            className="p-1 rounded bg-[#091527] border border-[#00f0ff]/30 text-[#00f0ff] hover:bg-[#00f0ff]/20 transition-all text-xs"
            aria-label="Previous orbit item"
          >
            <ChevronLeft size={14} />
          </button>
          <button
            onClick={handleNext}
            className="p-1 rounded bg-[#091527] border border-[#00f0ff]/30 text-[#00f0ff] hover:bg-[#00f0ff]/20 transition-all text-xs"
            aria-label="Next orbit item"
          >
            <ChevronRight size={14} />
          </button>
        </div>
      </div>

      {/* Orbit Cards Carousel */}
      <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar py-2 px-1 scroll-smooth">
        {DEFAULT_ORBIT_ITEMS.map((item, idx) => {
          const isActive = item.id === activeId;
          const Icon = item.icon;

          return (
            <button
              key={item.id}
              onClick={() => onSelect(item.id)}
              className={`shrink-0 w-44 sm:w-48 p-3 rounded-xl text-left transition-all duration-300 relative group ${
                isActive
                  ? 'bg-gradient-to-b from-[#0c233c] to-[#061322] border-2 border-[#00f0ff] shadow-[0_0_20px_rgba(0,240,255,0.3)] scale-[1.03] -translate-y-0.5'
                  : 'bg-[#06101c]/80 hover:bg-[#091729] border border-[#162a45] hover:border-[#00f0ff]/40 opacity-80 hover:opacity-100'
              }`}
            >
              {/* Top Accent line */}
              <div
                className={`absolute top-0 left-4 right-4 h-0.5 rounded-full ${
                  isActive ? 'bg-[#00f0ff] shadow-[0_0_8px_#00f0ff]' : 'bg-transparent'
                }`}
              />

              <div className="flex items-center justify-between mb-2">
                <div
                  className={`p-1.5 rounded-lg ${
                    isActive
                      ? 'bg-[#00f0ff]/20 text-[#00f0ff]'
                      : 'bg-[#0d1c30] text-slate-400 group-hover:text-[#00f0ff]'
                  }`}
                >
                  <Icon size={16} />
                </div>
                {isActive && (
                  <span className="px-1.5 py-0.5 rounded text-[8px] font-mono bg-[#00f0ff]/20 text-[#00f0ff] border border-[#00f0ff]/40">
                    ACTIVE
                  </span>
                )}
              </div>

              <div className="text-xs font-mono font-bold tracking-wider text-white">
                {item.label}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5 truncate font-sans">
                {item.subtitle}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
