import type { ComponentType } from 'react'
import type { ModuleId } from '@/lib/victor/types'
import { CommandAgentOperations } from './command/agent-operations'
import { CommandChat } from './command/chat'
import { CommandDevices } from './command/devices'
import { CommandIntelligence } from './command/intelligence'
import { CommandKnowledge } from './command/knowledge'
import { CommandMemory } from './command/memory'
import { CommandMyDay } from './command/my-day'
import { CommandOverview } from './command/overview'
import { CommandTasks } from './command/tasks'
import { StudioAgents } from './studio/agents'
import { StudioIdentity } from './studio/identity'
import { StudioIntegrations } from './studio/integrations'
import { StudioIntelligence } from './studio/intelligence'
import { StudioKnowledge } from './studio/knowledge'
import { StudioMemoryEngine } from './studio/memory-engine'
import { StudioOverview } from './studio/overview'
import { StudioPreferences } from './studio/preferences'
import { StudioSecurity } from './studio/security'
import { StudioToolsSkills } from './studio/tools-skills'
import { StudioWorkflows } from './studio/workflows'

const MODULE_VIEWS: Record<ModuleId, ComponentType> = {
  overview: CommandOverview,
  chat: CommandChat,
  'my-day': CommandMyDay,
  tasks: CommandTasks,
  memory: CommandMemory,
  knowledge: CommandKnowledge,
  intelligence: CommandIntelligence,
  devices: CommandDevices,
  agents: CommandAgentOperations,
  'studio-overview': StudioOverview,
  identity: StudioIdentity,
  'intelligence-config': StudioIntelligence,
  'memory-engine': StudioMemoryEngine,
  'knowledge-rag': StudioKnowledge,
  'studio-agents': StudioAgents,
  'tools-skills': StudioToolsSkills,
  workflows: StudioWorkflows,
  integrations: StudioIntegrations,
  security: StudioSecurity,
  preferences: StudioPreferences,
}

export function ModuleContent({ id }: { id: ModuleId }) {
  const View = MODULE_VIEWS[id]
  return <View />
}
