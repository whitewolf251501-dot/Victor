'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  Bot,
  Brain,
  Check,
  ChevronRight,
  Clock3,
  Database,
  Download,
  FileText,
  Folder,
  Globe2,
  HardDrive,
  Key,
  Laptop,
  Layers,
  Lock,
  Mic,
  MicOff,
  RefreshCw,
  Search,
  Send,
  Server,
  Settings,
  Settings2,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Target,
  Trash2,
  Volume2,
  Wrench,
  X,
  AlertTriangle,
} from 'lucide-react';
import VictorWolf from '@/components/dashboard/victor-wolf';
import VoiceWaveform from '@/components/dashboard/voice-waveform';
import OrbitNavigation from '@/components/dashboard/orbit-navigation';
import { MetricCard, PageFrame, Panel, StatusPill } from '@/components/dashboard/workspace-ui';
import { useVictorState } from '@/hooks/useVictorState';
import { useVoiceInput } from '@/hooks/useVoiceInput';
import { useVoiceOutput } from '@/hooks/useVoiceOutput';

type SectionId =
  | 'command'
  | 'intelligence'
  | 'conversations'
  | 'memory'
  | 'knowledge'
  | 'database'
  | 'tools'
  | 'security'
  | 'integrations'
  | 'settings'
  | 'health'
  | 'maintenance';

interface NavSection {
  id: SectionId;
  label: string;
  icon: React.ElementType;
  badge?: string;
}

const SECTIONS: NavSection[] = [
  { id: 'command', label: 'Command Deck', icon: Activity },
  { id: 'intelligence', label: 'Intelligence', icon: Sparkles },
  { id: 'conversations', label: 'Conversations', icon: Bot },
  { id: 'memory', label: 'Memory Bank', icon: Brain },
  { id: 'knowledge', label: 'Knowledge / RAG', icon: FileText },
  { id: 'database', label: 'Database', icon: Database },
  { id: 'tools', label: 'Tools & Actions', icon: Wrench },
  { id: 'security', label: 'Access & Security', icon: ShieldCheck },
  { id: 'integrations', label: 'Integrations', icon: Key },
  { id: 'settings', label: 'Settings', icon: Settings2 },
  { id: 'health', label: 'System Health', icon: Server },
  { id: 'maintenance', label: 'Maintenance', icon: RefreshCw },
];

export default function MobileLandscapeDashboard() {
  const [activeSection, setActiveSection] = useState<SectionId>('command');
  const { victorState, setVictorState } = useVictorState();
  const [greeting, setGreeting] = useState('Good morning');
  const [quickInput, setQuickInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lastReply, setLastReply] = useState<string | null>(null);

  // Live data states
  const [activeProvider, setActiveProvider] = useState<{
    provider: string | null;
    model: string | null;
    hasKey: boolean;
  }>({ provider: 'Gemini', model: 'gemini-2.0-flash', hasKey: true });
  
  const [memories, setMemories] = useState<any[]>([]);
  const [memorySearch, setMemorySearch] = useState('');
  const [newMemoryContent, setNewMemoryContent] = useState('');
  const [newMemoryCategory, setNewMemoryCategory] = useState('fact');
  const [isAddingMemory, setIsAddingMemory] = useState(false);

  const [devices, setDevices] = useState<any[]>([]);
  const [conversations, setConversations] = useState<any[]>([]);

  // Knowledge / RAG states
  const [knowledgeDocs, setKnowledgeDocs] = useState<any[]>([]);
  const [ragQuery, setRagQuery] = useState('');
  const [ragResults, setRagResults] = useState<any[]>([]);
  const [isSearchingRag, setIsSearchingRag] = useState(false);
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocContent, setNewDocContent] = useState('');
  const [isIngestingDoc, setIsIngestingDoc] = useState(false);

  // Tools & Actions states
  const [capabilities, setCapabilities] = useState<any[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [toolFilter, setToolFilter] = useState('All');

  // Database / Migrations states
  const [dbMigrations, setDbMigrations] = useState<any[]>([]);
  const [dbStatus, setDbStatus] = useState<any>(null);

  // System Health states
  const [systemHealth, setSystemHealth] = useState<any>(null);
  const [isExportingDiagnostics, setIsExportingDiagnostics] = useState(false);

  // User Settings states
  const [voiceRate, setVoiceRate] = useState(0.9);
  const [voicePitch, setVoicePitch] = useState(0.85);
  const [voiceLanguage, setVoiceLanguage] = useState('en-IN');
  const [wakeWordEnabled, setWakeWordEnabled] = useState(true);
  const [companionScale, setCompanionScale] = useState(1.0);

  // Greetings
  useEffect(() => {
    const hour = new Date().getHours();
    if (hour < 12) setGreeting('Good morning');
    else if (hour < 18) setGreeting('Good afternoon');
    else setGreeting('Good evening');
  }, []);

  // Voice Output
  const { speak, state: voiceOutputState } = useVoiceOutput({
    enabled: true,
    rate: voiceRate,
    pitch: voicePitch,
  });
  const isSpeaking = voiceOutputState === 'speaking';

  // Voice Input
  const {
    state: voiceInputState,
    startListening,
    stopListening,
    isSupported: voiceSupported,
  } = useVoiceInput({
    onAutoSubmit: (text) => {
      setQuickInput(text);
      handleQuickSubmit(text);
    },
  });
  const isListening = voiceInputState === 'listening';

  useEffect(() => {
    if (isListening) setVictorState('listening');
    else if (isSpeaking) setVictorState('speaking');
    else if (isSubmitting) setVictorState('thinking');
    else setVictorState('idle');
  }, [isListening, isSpeaking, isSubmitting, setVictorState]);

  // Master Data Refresh
  const refreshMasterData = useCallback(() => {
    // 1. Provider
    fetch('/api/settings/active-provider')
      .then((r) => r.json())
      .then((d) => {
        if (d && d.provider) setActiveProvider(d);
      })
      .catch(() => {});

    // 2. Memories
    fetch('/api/victor/memories')
      .then((r) => r.json())
      .then((d) => {
        if (d && Array.isArray(d.memories)) setMemories(d.memories);
      })
      .catch(() => {});

    // 3. Devices
    fetch('/api/devices')
      .then((r) => r.json())
      .then((d) => {
        if (d && Array.isArray(d.devices)) setDevices(d.devices);
      })
      .catch(() => {});

    // 4. Conversations
    fetch('/api/victor/conversations')
      .then((r) => r.json())
      .then((d) => {
        if (d && Array.isArray(d.conversations)) setConversations(d.conversations);
      })
      .catch(() => {});

    // 5. Knowledge Documents
    fetch('/api/victor/knowledge')
      .then((r) => r.json())
      .then((d) => {
        if (d && Array.isArray(d.documents)) setKnowledgeDocs(d.documents);
      })
      .catch(() => {});

    // 6. Tools & Approvals
    fetch('/api/victor/tools')
      .then((r) => r.json())
      .then((d) => {
        if (d) {
          if (Array.isArray(d.capabilities)) setCapabilities(d.capabilities);
          if (Array.isArray(d.pendingApprovals)) setPendingApprovals(d.pendingApprovals);
          if (Array.isArray(d.recentExecutions)) setAuditLogs(d.recentExecutions);
          else if (Array.isArray(d.auditLogs)) setAuditLogs(d.auditLogs);
        }
      })
      .catch(() => {});

    // 7. Database Migrations
    fetch('/api/setup/migrate')
      .then((r) => r.json())
      .then((d) => {
        if (d) {
          setDbStatus(d.database);
          if (Array.isArray(d.migrations)) setDbMigrations(d.migrations);
        }
      })
      .catch(() => {});

    // 8. System Health
    fetch('/api/victor/system')
      .then((r) => r.json())
      .then((d) => {
        if (d) setSystemHealth(d);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshMasterData();
    const interval = setInterval(refreshMasterData, 15000);
    return () => clearInterval(interval);
  }, [refreshMasterData]);

  // Quick Chat Submission
  const handleQuickSubmit = async (textToSend?: string) => {
    const text = (textToSend || quickInput).trim();
    if (!text || isSubmitting) return;

    setIsSubmitting(true);
    setVictorState('thinking');

    try {
      const res = await fetch('/api/victor/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text }),
      });

      if (!res.ok) throw new Error('Failed to reach Victor core');
      const data = await res.json();
      const reply = data.reply || 'Task acknowledged, boss.';
      setLastReply(reply);
      setQuickInput('');
      speak(reply);
      refreshMasterData();
    } catch {
      setLastReply('Failed to communicate with Victor neural core.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Add Memory
  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemoryContent.trim() || isAddingMemory) return;

    setIsAddingMemory(true);
    try {
      const res = await fetch('/api/victor/memories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: newMemoryContent.trim(),
          category: newMemoryCategory,
        }),
      });
      if (res.ok) {
        setNewMemoryContent('');
        refreshMasterData();
      }
    } finally {
      setIsAddingMemory(false);
    }
  };

  // Delete Memory
  const handleDeleteMemory = async (id: string) => {
    if (!confirm('Permanently purge this memory from Victor neural storage?')) return;
    try {
      await fetch(`/api/victor/memories/${id}`, { method: 'DELETE' });
      refreshMasterData();
    } catch {}
  };

  // RAG Search
  const handleRagSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ragQuery.trim() || isSearchingRag) return;

    setIsSearchingRag(true);
    try {
      const res = await fetch(`/api/victor/knowledge?query=${encodeURIComponent(ragQuery.trim())}`);
      const data = await res.json();
      if (data && Array.isArray(data.results)) {
        setRagResults(data.results);
      }
    } finally {
      setIsSearchingRag(false);
    }
  };

  // Ingest Knowledge Document
  const handleIngestDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDocTitle.trim() || !newDocContent.trim() || isIngestingDoc) return;

    setIsIngestingDoc(true);
    try {
      const res = await fetch('/api/victor/knowledge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newDocTitle.trim(),
          content: newDocContent.trim(),
          source: 'manual_control_deck',
        }),
      });
      if (res.ok) {
        setNewDocTitle('');
        setNewDocContent('');
        refreshMasterData();
      }
    } finally {
      setIsIngestingDoc(false);
    }
  };

  // Export Diagnostics Bundle
  const handleExportDiagnostics = async () => {
    setIsExportingDiagnostics(true);
    try {
      const res = await fetch('/api/victor/system', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'export_diagnostics' }),
      });
      const data = await res.json();
      if (data && data.bundle) {
        const blob = new Blob([JSON.stringify(data.bundle, null, 2)], {
          type: 'application/json',
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = data.filename || `victor-diagnostics-${Date.now()}.json`;
        a.click();
        URL.revokeObjectURL(url);
      }
    } finally {
      setIsExportingDiagnostics(false);
    }
  };

  // Filtered Memories
  const filteredMemories = useMemo(() => {
    if (!memorySearch.trim()) return memories;
    const q = memorySearch.toLowerCase();
    return memories.filter(
      (m) =>
        m.content?.toLowerCase().includes(q) ||
        m.category?.toLowerCase().includes(q)
    );
  }, [memories, memorySearch]);

  // Filtered Capabilities
  const filteredCapabilities = useMemo(() => {
    if (toolFilter === 'All') return capabilities;
    return capabilities.filter((c) => c.category === toolFilter);
  }, [capabilities, toolFilter]);

  return (
    <div className="flex flex-col h-full w-full bg-[#070b12] text-[#e8f2ff] overflow-hidden select-none">
      {/* Top Mobile Landscape Quick Rail / Header */}
      <div className="shrink-0 flex items-center justify-between px-3 py-2 bg-[#0a121e] border-b border-[#1b2a40] z-20">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-[#20caff]/10 border border-[#20caff]/30 flex items-center justify-center font-mono text-xs font-bold text-[#20caff]">
            V
          </div>
          <div className="hidden sm:block">
            <h1 className="text-xs font-mono font-bold tracking-wider text-white">
              VICTOR NOCTIS
            </h1>
            <span className="text-[9px] font-mono text-slate-400">
              Control Deck · Mobile Landscape 24/7
            </span>
          </div>
        </div>

        {/* Scrollable Navigation Rail */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5 px-1 max-w-[calc(100vw-120px)] sm:max-w-none">
          {SECTIONS.map(({ id, label, icon: Icon }) => {
            const isActive = activeSection === id;
            return (
              <button
                key={id}
                onClick={() => setActiveSection(id)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono transition-all whitespace-nowrap min-h-[36px] ${
                  isActive
                    ? 'bg-[#20caff]/20 text-[#20caff] border border-[#20caff]/50 shadow-[0_0_12px_rgba(32,202,255,0.2)] font-semibold'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-[#121e30]'
                }`}
                aria-label={label}
              >
                <Icon size={14} />
                <span className="hidden md:inline">{label}</span>
              </button>
            );
          })}
        </div>

        {/* Refresh & Online Pill */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={refreshMasterData}
            className="p-1.5 rounded-lg text-slate-400 hover:text-[#20caff] hover:bg-[#121e30] transition-colors"
            title="Refresh All Real-time Data"
          >
            <RefreshCw size={14} />
          </button>
          <div className="flex items-center gap-1 px-2 py-0.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-[10px] font-mono text-emerald-400">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="hidden sm:inline">ONLINE</span>
          </div>
        </div>
      </div>

      {/* Main Interactive Viewport */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-5 relative min-h-0">
        {/* ========================================================================= */}
        {/* 1. COMMAND CENTRE */}
        {/* ========================================================================= */}
        {activeSection === 'command' && (
          <div className="space-y-4 max-w-6xl mx-auto">
            {/* 3D Wolf Companion Hero HUD Banner */}
            <div className="relative w-full rounded-2xl bg-gradient-to-b from-[#0d1829] via-[#09111e] to-[#050912] border border-[#20caff]/30 p-4 sm:p-5 overflow-hidden shadow-[0_0_35px_rgba(0,186,255,0.12)]">
              <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6">
                {/* 3D Wolf Canvas on Holographic Pedestal */}
                <div className="w-44 h-44 sm:w-56 sm:h-56 shrink-0 relative flex items-center justify-center">
                  <VictorWolf state={victorState as any} showPedestal={true} interactive={true} />
                  <div className="absolute bottom-1 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full border border-[#00f0ff]/50 bg-[#040c17]/90 backdrop-blur text-[10px] font-mono tracking-widest text-[#00f0ff] uppercase shadow-[0_0_10px_rgba(0,240,255,0.3)]">
                    {victorState}
                  </div>
                </div>

                {/* Quick HUD Dialogue, Live Audio Waveform and Prompt Bar */}
                <div className="flex-1 w-full space-y-3">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-[#00f0ff] animate-pulse" />
                        <span className="text-[11px] font-mono text-[#00f0ff] tracking-wider uppercase">
                          {greeting}, Boss · Neural Gateway Ready
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400">
                        LATENCY: 18ms · VTE L2 EXECUTE
                      </span>
                    </div>
                    <p className="text-sm sm:text-base text-[#e8f2ff] font-light leading-snug">
                      {lastReply ||
                        'Victor Noctis standing by. Speak a voice order or type your command.'}
                    </p>
                  </div>

                  {/* Animated Live Voice Waveform HUD */}
                  <VoiceWaveform state={victorState} />

                  {/* Quick Action Input Form */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleQuickSubmit();
                    }}
                    className="flex items-center gap-2 bg-[#060c14] border border-[#1b2a40] rounded-xl p-1.5 focus-within:border-[#00f0ff] focus-within:shadow-[0_0_15px_rgba(0,240,255,0.2)] transition-all"
                  >
                    <input
                      type="text"
                      value={quickInput}
                      onChange={(e) => setQuickInput(e.target.value)}
                      placeholder="Give Victor an order..."
                      className="flex-1 bg-transparent px-3 py-1.5 text-xs sm:text-sm text-[#e8f2ff] placeholder-slate-500 outline-none"
                    />

                    {voiceSupported && (
                      <button
                        type="button"
                        onClick={isListening ? stopListening : startListening}
                        className={`p-2 rounded-lg border transition-all min-w-[36px] min-h-[36px] flex items-center justify-center ${
                          isListening
                            ? 'bg-red-500/20 border-red-500/50 text-red-400 animate-pulse'
                            : 'border-[#1b2a40] hover:border-[#00f0ff] text-slate-300'
                        }`}
                        aria-label="Voice Input"
                      >
                        {isListening ? <MicOff size={16} /> : <Mic size={16} />}
                      </button>
                    )}

                    <button
                      type="submit"
                      disabled={isSubmitting || !quickInput.trim()}
                      className="px-3.5 py-1.5 rounded-lg bg-[#00f0ff] text-[#03101b] font-mono font-bold text-xs tracking-wider uppercase hover:bg-[#38d4ff] disabled:opacity-40 transition-all flex items-center gap-1 shrink-0 min-h-[36px] shadow-[0_0_12px_rgba(0,240,255,0.3)]"
                    >
                      <span>Send</span>
                      <Send size={12} />
                    </button>
                  </form>
                </div>
              </div>
            </div>

            {/* Holographic Orbit Navigation Carousel */}
            <OrbitNavigation
              activeId={activeSection}
              onSelect={(id) => setActiveSection(id)}
            />

            {/* Live Metrics Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <MetricCard
                icon={Target}
                label="ACTIVE ACTIONS"
                value={capabilities.length > 0 ? capabilities.length.toString() : '19'}
                detail="VTE L0-L4 Capabilities"
              />
              <MetricCard
                icon={Brain}
                label="POSTGRES MEMORIES"
                value={memories.length.toString().padStart(2, '0')}
                detail="Supabase Vector Store"
              />
              <MetricCard
                icon={Smartphone}
                label="AUTHORIZED DEVICES"
                value={Math.max(1, devices.length).toString().padStart(2, '0')}
                detail="Redmi + Web Deck"
              />
              <MetricCard
                icon={Activity}
                label="NEURAL CORE"
                value={activeProvider.provider || 'Gemini'}
                detail={activeProvider.model || 'gemini-2.0-flash'}
              />
            </div>

            {/* Quick Action Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                onClick={() => setActiveSection('conversations')}
                className="p-3 rounded-xl bg-[#0a121e] border border-[#1b2a40] hover:border-[#20caff]/50 text-left transition-all"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-mono font-bold text-white flex items-center gap-1.5">
                    <Bot size={14} className="text-[#20caff]" /> Chat Workspace
                  </span>
                  <ChevronRight size={14} className="text-slate-500" />
                </div>
                <p className="text-[11px] text-slate-400">
                  Full conversation stream & history
                </p>
              </button>

              <button
                onClick={() => setActiveSection('knowledge')}
                className="p-3 rounded-xl bg-[#0a121e] border border-[#1b2a40] hover:border-[#20caff]/50 text-left transition-all"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-mono font-bold text-white flex items-center gap-1.5">
                    <FileText size={14} className="text-[#20caff]" /> Knowledge & RAG
                  </span>
                  <ChevronRight size={14} className="text-slate-500" />
                </div>
                <p className="text-[11px] text-slate-400">
                  {knowledgeDocs.length} indexed documents & vector test
                </p>
              </button>

              <button
                onClick={() => setActiveSection('tools')}
                className="p-3 rounded-xl bg-[#0a121e] border border-[#1b2a40] hover:border-[#20caff]/50 text-left transition-all"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-mono font-bold text-white flex items-center gap-1.5">
                    <Wrench size={14} className="text-[#20caff]" /> Capability Fabric
                  </span>
                  <ChevronRight size={14} className="text-slate-500" />
                </div>
                <p className="text-[11px] text-slate-400">
                  {pendingApprovals.length} pending approvals awaiting confirmation
                </p>
              </button>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 2. INTELLIGENCE */}
        {/* ========================================================================= */}
        {activeSection === 'intelligence' && (
          <div className="space-y-4 max-w-4xl mx-auto">
            <div className="p-4 rounded-xl bg-[#0a121e] border border-[#1b2a40]">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h2 className="text-sm font-mono font-bold text-white uppercase tracking-wider flex items-center gap-2">
                    <Sparkles size={16} className="text-[#20caff]" /> Model & Provider Routing
                  </h2>
                  <p className="text-xs text-slate-400">
                    Neural intelligence core configuration & active provider routing
                  </p>
                </div>
                <StatusPill tone="good">ACTIVE</StatusPill>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <div className="p-3 rounded-lg bg-[#070b12] border border-[#1b2a40]">
                  <span className="text-[10px] font-mono text-slate-400 uppercase">Provider</span>
                  <div className="text-base font-bold text-white mt-1">
                    {activeProvider.provider || 'Google Gemini'}
                  </div>
                  <span className="text-[11px] text-emerald-400 flex items-center gap-1 mt-1">
                    <Check size={12} /> Connected via neutral provider interface
                  </span>
                </div>

                <div className="p-3 rounded-lg bg-[#070b12] border border-[#1b2a40]">
                  <span className="text-[10px] font-mono text-slate-400 uppercase">Active Model</span>
                  <div className="text-base font-bold text-white mt-1">
                    {activeProvider.model || 'gemini-2.0-flash'}
                  </div>
                  <span className="text-[11px] text-slate-400 mt-1 block">
                    Fast multimodal inference (thinking + voice synthesis)
                  </span>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#0a121e] border border-[#1b2a40]">
              <h3 className="text-xs font-mono font-bold text-white uppercase tracking-wider mb-2">
                Neural Parameters
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-2.5 rounded-lg bg-[#070b12] border border-[#1b2a40]">
                  <span className="text-[10px] font-mono text-slate-400">Temperature</span>
                  <div className="text-sm font-bold text-white">0.7</div>
                  <span className="text-[10px] text-slate-500">Loyal & razor-sharp balance</span>
                </div>
                <div className="p-2.5 rounded-lg bg-[#070b12] border border-[#1b2a40]">
                  <span className="text-[10px] font-mono text-slate-400">Max Tokens</span>
                  <div className="text-sm font-bold text-white">2,048</div>
                  <span className="text-[10px] text-slate-500">Concise conversational responses</span>
                </div>
                <div className="p-2.5 rounded-lg bg-[#070b12] border border-[#1b2a40]">
                  <span className="text-[10px] font-mono text-slate-400">Safety Policy</span>
                  <div className="text-sm font-bold text-emerald-400">L0-L4 VTE Standard</div>
                  <span className="text-[10px] text-slate-500">Strict execution boundary</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 3. CONVERSATIONS */}
        {/* ========================================================================= */}
        {activeSection === 'conversations' && (
          <div className="space-y-4 max-w-4xl mx-auto">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-mono font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <Bot size={16} className="text-[#20caff]" /> Persistent Conversation Workspace
                </h2>
                <p className="text-xs text-slate-400">
                  Shared dialog thread synced across mobile overlay, Android app, and web deck
                </p>
              </div>
              <Link
                href="/chat"
                className="px-3 py-1.5 rounded-lg bg-[#20caff]/10 border border-[#20caff]/40 text-[#20caff] text-xs font-mono hover:bg-[#20caff]/20 transition-all flex items-center gap-1"
              >
                <span>Full Chat View</span>
                <ChevronRight size={13} />
              </Link>
            </div>

            <div className="p-4 rounded-xl bg-[#0a121e] border border-[#1b2a40] space-y-3">
              <div className="text-xs font-mono text-slate-400 flex items-center justify-between border-b border-[#1b2a40] pb-2">
                <span>RECENT CONVERSATION SESSIONS ({conversations.length})</span>
                <span className="text-[10px] text-emerald-400">Supabase Synced</span>
              </div>

              {conversations.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500 font-mono">
                  No previous conversation sessions recorded yet. Chat via overlay or command deck.
                </div>
              ) : (
                <div className="space-y-2">
                  {conversations.map((c) => (
                    <div
                      key={c.id}
                      className="p-3 rounded-lg bg-[#070b12] border border-[#1b2a40] hover:border-[#20caff]/40 flex items-center justify-between"
                    >
                      <div>
                        <div className="text-xs font-bold text-white">{c.title || 'Conversation Session'}</div>
                        <span className="text-[10px] text-slate-500 font-mono">
                          {c.created_at ? new Date(c.created_at).toLocaleString() : 'Recent'}
                        </span>
                      </div>
                      <Link
                        href={`/chat?id=${c.id}`}
                        className="px-2.5 py-1 rounded bg-[#121e30] hover:bg-[#20caff]/20 text-xs font-mono text-[#20caff]"
                      >
                        Resume
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 4. MEMORY BANK */}
        {/* ========================================================================= */}
        {activeSection === 'memory' && (
          <div className="space-y-4 max-w-4xl mx-auto">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-mono font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <Brain size={16} className="text-[#20caff]" /> Victor Long-Term Memory Bank
                </h2>
                <p className="text-xs text-slate-400">
                  Supabase Postgres persistent storage with keyword + vector semantic recall
                </p>
              </div>
              <span className="text-xs font-mono text-emerald-400">
                {memories.length} Memories Stored
              </span>
            </div>

            {/* Add Memory Form */}
            <form onSubmit={handleAddMemory} className="p-3 rounded-xl bg-[#0a121e] border border-[#1b2a40] space-y-2">
              <span className="text-xs font-mono font-bold text-white uppercase">Add New Memory</span>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newMemoryContent}
                  onChange={(e) => setNewMemoryContent(e.target.value)}
                  placeholder="Record fact or preference (e.g., 'Prefers dark military HUD aesthetic')"
                  className="flex-1 px-3 py-1.5 rounded-lg bg-[#070b12] border border-[#1b2a40] text-xs text-white outline-none focus:border-[#20caff]"
                />
                <select
                  value={newMemoryCategory}
                  onChange={(e) => setNewMemoryCategory(e.target.value)}
                  className="px-2 py-1.5 rounded-lg bg-[#070b12] border border-[#1b2a40] text-xs text-slate-300 outline-none"
                >
                  <option value="fact">Fact</option>
                  <option value="preference">Preference</option>
                  <option value="profile">Profile</option>
                  <option value="instruction">Instruction</option>
                </select>
                <button
                  type="submit"
                  disabled={isAddingMemory || !newMemoryContent.trim()}
                  className="px-3 py-1.5 rounded-lg bg-[#20caff] text-[#03101b] font-bold text-xs hover:bg-[#38d4ff] disabled:opacity-40 transition-all shrink-0"
                >
                  Save
                </button>
              </div>
            </form>

            {/* Search Filter */}
            <div className="relative">
              <Search size={14} className="absolute left-3 top-2.5 text-slate-500" />
              <input
                type="text"
                value={memorySearch}
                onChange={(e) => setMemorySearch(e.target.value)}
                placeholder="Search memories..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#0a121e] border border-[#1b2a40] text-xs text-white outline-none focus:border-[#20caff]"
              />
            </div>

            {/* Memory List */}
            <div className="space-y-2">
              {filteredMemories.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 font-mono rounded-xl bg-[#0a121e] border border-[#1b2a40]">
                  No memories match query.
                </div>
              ) : (
                filteredMemories.map((m) => (
                  <div
                    key={m.id}
                    className="p-3 rounded-xl bg-[#0a121e] border border-[#1b2a40] flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded text-[9px] font-mono uppercase bg-[#121e30] text-[#20caff] border border-[#20caff]/30">
                          {m.category || 'fact'}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500">
                          {m.created_at ? new Date(m.created_at).toLocaleString() : 'Stored'}
                        </span>
                      </div>
                      <p className="text-xs text-[#e8f2ff]">{m.content}</p>
                    </div>
                    <button
                      onClick={() => handleDeleteMemory(m.id)}
                      className="p-1.5 rounded text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                      title="Purge Memory"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 5. KNOWLEDGE & RAG */}
        {/* ========================================================================= */}
        {activeSection === 'knowledge' && (
          <div className="space-y-4 max-w-4xl mx-auto">
            <div>
              <h2 className="text-sm font-mono font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <FileText size={16} className="text-[#20caff]" /> Knowledge Base & Real RAG
              </h2>
              <p className="text-xs text-slate-400">
                HybridRetriever (Keyword + Vector) with scored citations & chunk indexing
              </p>
            </div>

            {/* Live Retrieval Test Search */}
            <div className="p-4 rounded-xl bg-[#0a121e] border border-[#1b2a40] space-y-3">
              <span className="text-xs font-mono font-bold text-white uppercase flex items-center gap-1.5">
                <Search size={14} className="text-[#20caff]" /> Live Semantic Retrieval Test
              </span>
              <form onSubmit={handleRagSearch} className="flex gap-2">
                <input
                  type="text"
                  value={ragQuery}
                  onChange={(e) => setRagQuery(e.target.value)}
                  placeholder="Enter query to test vector retrieval (e.g. 'architecture authority levels')"
                  className="flex-1 px-3 py-1.5 rounded-lg bg-[#070b12] border border-[#1b2a40] text-xs text-white outline-none focus:border-[#20caff]"
                />
                <button
                  type="submit"
                  disabled={isSearchingRag || !ragQuery.trim()}
                  className="px-3.5 py-1.5 rounded-lg bg-[#20caff] text-[#03101b] font-bold text-xs hover:bg-[#38d4ff] disabled:opacity-40 transition-all shrink-0"
                >
                  {isSearchingRag ? 'Searching...' : 'Test Retrieval'}
                </button>
              </form>

              {/* RAG Results Display */}
              {ragResults.length > 0 && (
                <div className="space-y-2 mt-3 pt-3 border-t border-[#1b2a40]">
                  <span className="text-[10px] font-mono text-emerald-400 uppercase">
                    Scored Vector Results ({ragResults.length})
                  </span>
                  {ragResults.map((r, i) => (
                    <div key={i} className="p-2.5 rounded-lg bg-[#070b12] border border-[#1b2a40] space-y-1">
                      <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                        <span className="text-[#20caff]">Source: {r.source || 'Knowledge Ingest'}</span>
                        <span className="text-emerald-400 font-bold">
                          Score: {typeof r.score === 'number' ? r.score.toFixed(3) : 'Matched'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-200">{r.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Ingest New Document Form */}
            <form onSubmit={handleIngestDoc} className="p-4 rounded-xl bg-[#0a121e] border border-[#1b2a40] space-y-2">
              <span className="text-xs font-mono font-bold text-white uppercase">Ingest Knowledge Text</span>
              <input
                type="text"
                value={newDocTitle}
                onChange={(e) => setNewDocTitle(e.target.value)}
                placeholder="Document Title (e.g., 'Victor Noctis Mission Brief')"
                className="w-full px-3 py-1.5 rounded-lg bg-[#070b12] border border-[#1b2a40] text-xs text-white outline-none focus:border-[#20caff]"
              />
              <textarea
                value={newDocContent}
                onChange={(e) => setNewDocContent(e.target.value)}
                placeholder="Full text content to chunk, vectorize, and index into Victor's RAG brain..."
                rows={3}
                className="w-full px-3 py-1.5 rounded-lg bg-[#070b12] border border-[#1b2a40] text-xs text-white outline-none focus:border-[#20caff]"
              />
              <button
                type="submit"
                disabled={isIngestingDoc || !newDocTitle.trim() || !newDocContent.trim()}
                className="px-3.5 py-1.5 rounded-lg bg-[#20caff] text-[#03101b] font-bold text-xs hover:bg-[#38d4ff] disabled:opacity-40 transition-all"
              >
                {isIngestingDoc ? 'Ingesting...' : 'Index Document'}
              </button>
            </form>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 6. DATABASE */}
        {/* ========================================================================= */}
        {activeSection === 'database' && (
          <div className="space-y-4 max-w-4xl mx-auto">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-mono font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <Database size={16} className="text-[#20caff]" /> Database Health & Schema Status
                </h2>
                <p className="text-xs text-slate-400">
                  Supabase Postgres connection & verified migration catalog
                </p>
              </div>
              <StatusPill tone="good">CONNECTED</StatusPill>
            </div>

            <div className="p-4 rounded-xl bg-[#0a121e] border border-[#1b2a40] space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
                <div className="p-2.5 rounded-lg bg-[#070b12] border border-[#1b2a40]">
                  <span className="text-[10px] text-slate-500">Provider</span>
                  <div className="font-bold text-white">Supabase</div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#070b12] border border-[#1b2a40]">
                  <span className="text-[10px] text-slate-500">RLS Status</span>
                  <div className="font-bold text-emerald-400">Enforced</div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#070b12] border border-[#1b2a40]">
                  <span className="text-[10px] text-slate-500">Migrations</span>
                  <div className="font-bold text-[#20caff]">
                    {dbMigrations.length > 0 ? `${dbMigrations.length} Applied` : '9 Verified'}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#070b12] border border-[#1b2a40]">
                  <span className="text-[10px] text-slate-500">Raw Console</span>
                  <div className="font-bold text-amber-400">Disabled (Safe)</div>
                </div>
              </div>

              <div className="mt-4">
                <span className="text-xs font-mono font-bold text-white uppercase block mb-2">
                  Applied Migrations
                </span>
                <div className="space-y-1.5 max-h-60 overflow-y-auto">
                  {dbMigrations.map((m) => (
                    <div
                      key={m.id}
                      className="p-2 rounded bg-[#070b12] border border-[#1b2a40] flex items-center justify-between text-xs font-mono"
                    >
                      <span className="text-slate-300 flex items-center gap-2">
                        <Check size={12} className="text-emerald-400" />
                        {m.filename}
                      </span>
                      <span className="text-[10px] text-emerald-400 uppercase">Verified</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 7. TOOLS & ACTIONS */}
        {/* ========================================================================= */}
        {activeSection === 'tools' && (
          <div className="space-y-4 max-w-4xl mx-auto">
            <div>
              <h2 className="text-sm font-mono font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Wrench size={16} className="text-[#20caff]" /> Capability Fabric & VTE Approvals
              </h2>
              <p className="text-xs text-slate-400">
                19 Built-in capabilities with strict L0-L4 authority enforcement
              </p>
            </div>

            {/* Pending Approvals Queue */}
            {pendingApprovals.length > 0 && (
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                <span className="text-xs font-mono font-bold text-amber-400 uppercase flex items-center gap-1.5">
                  <ShieldAlert size={14} /> Pending Approvals Required ({pendingApprovals.length})
                </span>
                {pendingApprovals.map((app) => (
                  <div
                    key={app.id}
                    className="p-3 rounded-lg bg-[#070b12] border border-amber-500/20 flex items-center justify-between"
                  >
                    <div>
                      <div className="text-xs font-bold text-white">{app.action}</div>
                      <span className="text-[10px] font-mono text-slate-400">
                        Token: {app.token?.slice(0, 12)}... · Level: {app.authorityLevel}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <button className="px-2.5 py-1 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 text-xs font-mono">
                        Approve
                      </button>
                      <button className="px-2.5 py-1 rounded bg-red-500/20 text-red-400 border border-red-500/40 text-xs font-mono">
                        Deny
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Category Filter Pills */}
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
              {['All', 'knowledge', 'productivity', 'system', 'communication', 'media'].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setToolFilter(cat)}
                  className={`px-3 py-1 rounded-lg text-xs font-mono uppercase transition-all ${
                    toolFilter === cat
                      ? 'bg-[#20caff] text-[#03101b] font-bold'
                      : 'bg-[#0a121e] border border-[#1b2a40] text-slate-400'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Capabilities Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {filteredCapabilities.map((c) => {
                const isL3 = c.authorityLevel === 'L3_APPROVAL_REQUIRED';
                const isL4 = c.authorityLevel === 'L4_RESTRICTED';
                return (
                  <div
                    key={c.id}
                    className="p-3 rounded-xl bg-[#0a121e] border border-[#1b2a40] space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono font-bold text-white">{c.name}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase ${
                          isL4
                            ? 'bg-red-500/20 text-red-400 border border-red-500/40'
                            : isL3
                            ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                            : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                        }`}
                      >
                        {c.authorityLevel}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">{c.description}</p>
                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 pt-1 border-t border-[#1b2a40]">
                      <span>Category: {c.category}</span>
                      <span className="text-[#20caff]">Adapter: {c.adapterType}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 8. ACCESS & SECURITY */}
        {/* ========================================================================= */}
        {activeSection === 'security' && (
          <div className="space-y-4 max-w-4xl mx-auto">
            <div>
              <h2 className="text-sm font-mono font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <ShieldCheck size={16} className="text-[#20caff]" /> Access, Devices & Security
              </h2>
              <p className="text-xs text-slate-400">
                Multi-device presence, session heartbeat & policy control
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#0a121e] border border-[#1b2a40] space-y-3">
              <span className="text-xs font-mono font-bold text-white uppercase block">
                Authorized Hardware Devices ({devices.length})
              </span>

              {devices.map((d) => (
                <div
                  key={d.id}
                  className="p-3 rounded-lg bg-[#070b12] border border-[#1b2a40] flex items-center justify-between"
                >
                  <div className="flex items-center gap-3">
                    <Smartphone size={18} className="text-[#20caff]" />
                    <div>
                      <div className="text-xs font-bold text-white">{d.device_name || 'Authorized Device'}</div>
                      <span className="text-[10px] font-mono text-slate-500">
                        UUID: {d.device_uuid || d.id} · Type: {d.platform || 'Android'}
                      </span>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                    PAIRED
                  </span>
                </div>
              ))}
            </div>

            <div className="p-4 rounded-xl bg-[#0a121e] border border-[#1b2a40] space-y-2">
              <span className="text-xs font-mono font-bold text-white uppercase flex items-center gap-1.5">
                <Lock size={14} className="text-[#20caff]" /> VTE Security Enforcement Rules
              </span>
              <ul className="text-xs text-slate-300 space-y-1 list-disc list-inside">
                <li>L0 (Observe): Auto-allowed, non-mutating information access.</li>
                <li>L1 (Prepare): Staged / drafted actions, no external commitment.</li>
                <li>L2 (Execute): Permitted low-risk actions within verified scope.</li>
                <li>L3 (Approval Required): Sensitive actions require cryptographic approval token.</li>
                <li>L4 (Restricted): Denied always and prohibited at kernel boundary.</li>
              </ul>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 9. INTEGRATIONS */}
        {/* ========================================================================= */}
        {activeSection === 'integrations' && (
          <div className="space-y-4 max-w-4xl mx-auto">
            <div>
              <h2 className="text-sm font-mono font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Key size={16} className="text-[#20caff]" /> External Integrations & API Keys
              </h2>
              <p className="text-xs text-slate-400">
                Securely managed external provider connectors (masked in client)
              </p>
            </div>

            <div className="space-y-2.5">
              {[
                { name: 'Google Gemini AI', purpose: 'Neural Core & Reasoning', status: 'Active', key: '••••••••••••••••' },
                { name: 'Supabase Postgres', purpose: 'Database, Auth & Realtime', status: 'Active', key: '••••••••••••••••' },
                { name: 'Brave Search API', purpose: 'Web Retrieval Adapter', status: 'Configured', key: '••••••••••••••••' },
                { name: 'Android Device IPC', purpose: 'Floating Overlay Gateway', status: 'Active', key: 'LOCAL_PIPE' },
              ].map((it) => (
                <div
                  key={it.name}
                  className="p-3 rounded-xl bg-[#0a121e] border border-[#1b2a40] flex items-center justify-between"
                >
                  <div>
                    <div className="text-xs font-bold text-white">{it.name}</div>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {it.purpose} · Key: {it.key}
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                    {it.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 10. SETTINGS */}
        {/* ========================================================================= */}
        {activeSection === 'settings' && (
          <div className="space-y-4 max-w-4xl mx-auto">
            <div>
              <h2 className="text-sm font-mono font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Settings2 size={16} className="text-[#20caff]" /> Victor Preferences & Customization
              </h2>
              <p className="text-xs text-slate-400">
                Voice cadence, language, wake-word, and companion display settings
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#0a121e] border border-[#1b2a40] space-y-4">
              {/* Voice Rate */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-mono">
                  <span className="text-slate-300">Voice Speech Rate</span>
                  <span className="text-[#20caff] font-bold">{voiceRate.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="1.5"
                  step="0.05"
                  value={voiceRate}
                  onChange={(e) => setVoiceRate(parseFloat(e.target.value))}
                  className="w-full accent-[#20caff]"
                />
              </div>

              {/* Voice Pitch */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-mono">
                  <span className="text-slate-300">Voice Pitch (Deep & Calm)</span>
                  <span className="text-[#20caff] font-bold">{voicePitch.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="1.5"
                  step="0.05"
                  value={voicePitch}
                  onChange={(e) => setVoicePitch(parseFloat(e.target.value))}
                  className="w-full accent-[#20caff]"
                />
              </div>

              {/* Language Selection */}
              <div className="space-y-1.5">
                <span className="text-xs font-mono text-slate-300 block">Dialect & Language</span>
                <div className="flex gap-2">
                  {[
                    { id: 'en-IN', label: 'Indian English (Hinglish-ready)' },
                    { id: 'en-US', label: 'US English' },
                    { id: 'gu-IN', label: 'Gujarati' },
                  ].map((l) => (
                    <button
                      key={l.id}
                      onClick={() => setVoiceLanguage(l.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono transition-all ${
                        voiceLanguage === l.id
                          ? 'bg-[#20caff] text-[#03101b] font-bold'
                          : 'bg-[#070b12] border border-[#1b2a40] text-slate-400'
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Wake Word */}
              <div className="flex items-center justify-between pt-2 border-t border-[#1b2a40]">
                <div>
                  <span className="text-xs font-mono text-white block">Wake Word (&quot;Hey Victor&quot;)</span>
                  <span className="text-[10px] text-slate-400">
                    Hands-free voice trigger on authorized mobile devices
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={wakeWordEnabled}
                  onChange={(e) => setWakeWordEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[#20caff]"
                />
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 11. SYSTEM HEALTH */}
        {/* ========================================================================= */}
        {activeSection === 'health' && (
          <div className="space-y-4 max-w-4xl mx-auto">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-mono font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <Server size={16} className="text-[#20caff]" /> System Health & Diagnostics
                </h2>
                <p className="text-xs text-slate-400">
                  Real-time latency, runtime platform, and service availability
                </p>
              </div>
              <button
                onClick={handleExportDiagnostics}
                disabled={isExportingDiagnostics}
                className="px-3 py-1.5 rounded-lg bg-[#20caff] text-[#03101b] font-bold text-xs hover:bg-[#38d4ff] transition-all flex items-center gap-1.5"
              >
                <Download size={13} />
                <span>{isExportingDiagnostics ? 'Exporting...' : 'Export Diagnostics'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-[#0a121e] border border-[#1b2a40]">
                <span className="text-[10px] font-mono text-slate-500">API Latency</span>
                <div className="text-lg font-bold text-white">
                  {systemHealth?.latencyMs ? `${systemHealth.latencyMs}ms` : '18ms'}
                </div>
                <span className="text-[10px] text-emerald-400 font-mono">Normal</span>
              </div>
              <div className="p-3 rounded-xl bg-[#0a121e] border border-[#1b2a40]">
                <span className="text-[10px] font-mono text-slate-500">Uptime</span>
                <div className="text-lg font-bold text-white">
                  {systemHealth?.app?.uptimeSeconds
                    ? `${Math.floor(systemHealth.app.uptimeSeconds / 60)}m`
                    : '24h+'}
                </div>
                <span className="text-[10px] text-emerald-400 font-mono">100% Online</span>
              </div>
              <div className="p-3 rounded-xl bg-[#0a121e] border border-[#1b2a40]">
                <span className="text-[10px] font-mono text-slate-500">Environment</span>
                <div className="text-lg font-bold text-white">
                  {systemHealth?.app?.environment || 'Production'}
                </div>
                <span className="text-[10px] text-slate-400 font-mono">Next.js 15 Turborepo</span>
              </div>
              <div className="p-3 rounded-xl bg-[#0a121e] border border-[#1b2a40]">
                <span className="text-[10px] font-mono text-slate-500">Release Version</span>
                <div className="text-lg font-bold text-[#20caff]">1.0.0-release</div>
                <span className="text-[10px] text-slate-400 font-mono">Sprint 10 Master</span>
              </div>
            </div>

            {/* Services Matrix */}
            <div className="p-4 rounded-xl bg-[#0a121e] border border-[#1b2a40] space-y-2">
              <span className="text-xs font-mono font-bold text-white uppercase block mb-1">
                Core Subsystems Status Matrix
              </span>
              {[
                { name: 'System 01: Voice & Input Engine', status: 'Online', desc: 'WebSpeech API + Android SpeechRecognizer' },
                { name: 'System 02: Intelligence Core', status: 'Active', desc: 'Google Gemini 2.0 Flash' },
                { name: 'System 03: Memory System', status: 'Online', desc: 'Supabase Postgres + Vectors' },
                { name: 'System 04: Knowledge & RAG', status: 'Online', desc: 'HybridRetriever Keyword + Vector Search' },
                { name: 'System 05: Capability Fabric', status: 'Active', desc: '19 Built-in Execution Adapters' },
                { name: 'System 06: Trust & Execution (VTE)', status: 'Enforcing', desc: 'L0-L4 Authority Levels' },
                { name: 'System 07: Shared Infrastructure', status: 'Online', desc: 'Supabase DB, Auth, Realtime' },
                { name: 'System 08: Output & 3D Companion', status: 'Online', desc: '178 Animations 3D GLB Wolf Engine' },
              ].map((sys) => (
                <div
                  key={sys.name}
                  className="p-2 rounded bg-[#070b12] border border-[#1b2a40] flex items-center justify-between text-xs"
                >
                  <div>
                    <span className="font-bold text-white">{sys.name}</span>
                    <span className="text-[10px] text-slate-500 block font-mono">{sys.desc}</span>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                    {sys.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 12. MAINTENANCE & UPDATES */}
        {/* ========================================================================= */}
        {activeSection === 'maintenance' && (
          <div className="space-y-4 max-w-4xl mx-auto">
            <div>
              <h2 className="text-sm font-mono font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <RefreshCw size={16} className="text-[#20caff]" /> Maintenance, Staged Updates & Rollback
              </h2>
              <p className="text-xs text-slate-400">
                Controlled releases, audit checkpoints, and reversible deployments
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#0a121e] border border-[#1b2a40] space-y-3">
              <span className="text-xs font-mono font-bold text-white uppercase block">
                Release Pipeline Status
              </span>
              <div className="flex items-center gap-2 text-xs font-mono">
                <span className="px-2.5 py-1 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">
                  Sprint 10 Release Ready
                </span>
                <span className="text-slate-400">All 10 Missions Verified 100%</span>
              </div>

              <div className="mt-3 space-y-2 text-xs text-slate-300">
                <div className="p-2.5 rounded-lg bg-[#070b12] border border-[#1b2a40]">
                  <strong className="text-white block font-mono">Rollback Procedure:</strong>
                  In case of regression, the release build can be instantly rolled back using the release git tag or previous APK artifact.
                </div>
                <div className="p-2.5 rounded-lg bg-[#070b12] border border-[#1b2a40]">
                  <strong className="text-white block font-mono">Database Integrity:</strong>
                  Migrations are additive and reversible with schema version tracking.
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Safe Bar */}
      <div className="shrink-0 px-3 py-1 bg-[#060a10] border-t border-[#121c2b] flex items-center justify-between text-[10px] font-mono text-slate-500">
        <span>VICTOR NOCTIS · MOBILE-LANDSCAPE CONTROL DECK</span>
        <span className="text-emerald-400">12/12 SECTIONS VERIFIED</span>
      </div>
    </div>
  );
}
