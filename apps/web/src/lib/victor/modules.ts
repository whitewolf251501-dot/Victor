import type { LucideIcon } from 'lucide-react'
import {
  BookOpen,
  Brain,
  CalendarDays,
  Cpu,
  Gauge,
  Layers,
  LayoutDashboard,
  Library,
  ListChecks,
  MessageSquare,
  Network,
  Plug,
  ShieldCheck,
  Smartphone,
  SlidersHorizontal,
  UserRound,
  Workflow,
  Wrench,
} from 'lucide-react'
import type { ModuleId, WorkspaceId } from './types'

export interface ModuleDefinition {
  id: ModuleId
  workspace: WorkspaceId
  label: string
  title: string
  description: string
  icon: LucideIcon
}

export const WORKSPACES: Record<WorkspaceId, { label: string; description: string }> = {
  command: {
    label: 'Command Centre',
    description: 'Everyday personal operations',
  },
  studio: {
    label: 'Control Studio',
    description: 'Configure, supervise and evolve Victor',
  },
}

export const COMMAND_MODULES: ModuleDefinition[] = [
  {
    id: 'overview',
    workspace: 'command',
    label: 'Overview',
    title: 'Command Overview',
    description: 'What needs your attention, what Victor is doing, and what comes next.',
    icon: LayoutDashboard,
  },
  {
    id: 'chat',
    workspace: 'command',
    label: 'Chat',
    title: 'Victor Chat',
    description: 'Your primary conversational workspace with Victor.',
    icon: MessageSquare,
  },
  {
    id: 'my-day',
    workspace: 'command',
    label: 'My Day',
    title: 'My Day',
    description: 'Priorities, schedule and progress for today.',
    icon: CalendarDays,
  },
  {
    id: 'tasks',
    workspace: 'command',
    label: 'Tasks',
    title: 'Tasks & Planning',
    description: 'Tasks, priorities and daily and weekly planning.',
    icon: ListChecks,
  },
  {
    id: 'memory',
    workspace: 'command',
    label: 'Memory',
    title: 'Memory',
    description: 'Personal information Victor retains, with full visibility and control.',
    icon: Brain,
  },
  {
    id: 'knowledge',
    workspace: 'command',
    label: 'Knowledge',
    title: 'Knowledge Library',
    description: 'Documents, notes and reference material available to Victor.',
    icon: BookOpen,
  },
  {
    id: 'intelligence',
    workspace: 'command',
    label: 'Intelligence',
    title: 'Intelligence',
    description: 'What Victor can do, and the honest availability of each capability.',
    icon: Cpu,
  },
  {
    id: 'devices',
    workspace: 'command',
    label: 'Devices',
    title: 'Devices',
    description: 'Registered devices, their connection state and granted permissions.',
    icon: Smartphone,
  },
  {
    id: 'agents',
    workspace: 'command',
    label: 'Agent Operations',
    title: 'Agent Operations',
    description: 'Victor as primary orchestrator, with its wider agent ecosystem beneath it.',
    icon: Network,
  },
]

export const STUDIO_MODULES: ModuleDefinition[] = [
  {
    id: 'studio-overview',
    workspace: 'studio',
    label: 'Overview',
    title: 'Studio Overview',
    description: 'Victor Core summary, configuration, ecosystem and recent changes.',
    icon: Gauge,
  },
  {
    id: 'identity',
    workspace: 'studio',
    label: 'Identity',
    title: 'Identity & Personality',
    description: 'How Victor presents itself, communicates and takes initiative.',
    icon: UserRound,
  },
  {
    id: 'intelligence-config',
    workspace: 'studio',
    label: 'Intelligence',
    title: 'Intelligence Configuration',
    description: 'Model preferences, routing, reasoning and context settings.',
    icon: Cpu,
  },
  {
    id: 'memory-engine',
    workspace: 'studio',
    label: 'Memory Engine',
    title: 'Memory Engine',
    description: 'How Victor extracts, confirms, retains and reviews memory.',
    icon: Layers,
  },
  {
    id: 'knowledge-rag',
    workspace: 'studio',
    label: 'Knowledge & RAG',
    title: 'Knowledge & Retrieval',
    description: 'Knowledge sources, retrieval depth and ingestion settings.',
    icon: Library,
  },
  {
    id: 'studio-agents',
    workspace: 'studio',
    label: 'Agents',
    title: 'Agent Management',
    description: 'Agent directory, profiles, permissions and delegation policies.',
    icon: Network,
  },
  {
    id: 'tools-skills',
    workspace: 'studio',
    label: 'Tools & Skills',
    title: 'Tools & Skills',
    description: 'Executable tools and reusable skills, with their approval requirements.',
    icon: Wrench,
  },
  {
    id: 'workflows',
    workspace: 'studio',
    label: 'Workflows',
    title: 'Workflow Studio',
    description: 'Mock visual builder for ordered processes. Workflows are never executed here.',
    icon: Workflow,
  },
  {
    id: 'integrations',
    workspace: 'studio',
    label: 'Integrations',
    title: 'Integrations',
    description: 'External services Victor may connect to in future. Nothing is connected yet.',
    icon: Plug,
  },
  {
    id: 'security',
    workspace: 'studio',
    label: 'Security',
    title: 'Security & Access',
    description: 'Access methods, sessions, registered devices and approval policies.',
    icon: ShieldCheck,
  },
  {
    id: 'preferences',
    workspace: 'studio',
    label: 'Preferences',
    title: 'System Preferences',
    description: 'Interface density, mode, motion, notifications and accessibility.',
    icon: SlidersHorizontal,
  },
]

export const MODULES_BY_WORKSPACE: Record<WorkspaceId, ModuleDefinition[]> = {
  command: COMMAND_MODULES,
  studio: STUDIO_MODULES,
}

export const ALL_MODULES = [...COMMAND_MODULES, ...STUDIO_MODULES]

export function findModule(id: ModuleId): ModuleDefinition {
  const found = ALL_MODULES.find((item) => item.id === id)
  if (!found) throw new Error(`Unknown Victor module: ${id}`)
  return found
}

export const DEFAULT_MODULE: Record<WorkspaceId, ModuleId> = {
  command: 'overview',
  studio: 'studio-overview',
}
