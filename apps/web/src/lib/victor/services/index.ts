import { liveAuth, liveData } from './live-service'
import type { VictorAuthService, VictorDataService } from './contracts'

/*
 * Live Victor Core client bound to existing Next.js + Supabase API routes.
 */
export const victorAuth: VictorAuthService = liveAuth
export const victorData: VictorDataService = liveData

export type { AccessResult, AccessStatus, NewAgentInput, NewKnowledgeInput, NewTaskInput } from './contracts'
