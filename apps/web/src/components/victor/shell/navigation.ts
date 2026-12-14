import { createContext, useContext } from 'react'
import type { ModuleId } from '@/lib/victor/types'

const OpenModuleContext = createContext<(module: ModuleId) => void>(() => undefined)

export const OpenModuleProvider = OpenModuleContext.Provider

/** Lets any module open another module, such as Overview linking to Tasks. */
export function useOpenModule() {
  return useContext(OpenModuleContext)
}
