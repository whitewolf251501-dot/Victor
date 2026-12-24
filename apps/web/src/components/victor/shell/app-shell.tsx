'use client'

import { useCallback, useEffect, useState } from 'react'
import { DEFAULT_MODULE, findModule, MODULES_BY_WORKSPACE, WORKSPACES } from '@/lib/victor/modules'
import { useSettings } from '@/lib/victor/use-victor-data'
import type { ModuleId, WorkspaceId } from '@/lib/victor/types'
import { cn } from '@/lib/utils'
import { ModuleContent } from '../module-content'
import { PageHeader } from '../ui/primitives'
import { ORBIT_QUERY, RadialDock } from './radial-nav'
import { OpenModuleProvider } from './navigation'
import { TopBar } from './top-bar'
import { useMediaQuery } from './use-media-query'

interface Selection {
  workspace: WorkspaceId
  module: ModuleId
}

export function AppShell({ onLock }: { onLock: () => void }) {
  const { data: settings } = useSettings()
  const [selection, setSelection] = useState<Selection | null>(null)
  const isLandscape = useMediaQuery(ORBIT_QUERY)

  const preferred: Selection = {
    workspace: settings?.preferences.defaultWorkspace ?? 'command',
    module: settings?.preferences.defaultModule ?? DEFAULT_MODULE.command,
  }
  const active = selection ?? preferred
  const activeModule = findModule(active.module)
  const modules = MODULES_BY_WORKSPACE[active.workspace]
  const density = settings?.preferences.density ?? 'comfortable'

  useEffect(() => {
    const root = document.documentElement
    root.dataset.text = settings?.preferences.largeText ? 'large' : 'default'
    root.dataset.motion = settings?.preferences.motion ?? 'system'
    return () => {
      delete root.dataset.text
      delete root.dataset.motion
    }
  }, [settings?.preferences.largeText, settings?.preferences.motion])

  const openModule = useCallback((module: ModuleId) => {
    setSelection({ workspace: findModule(module).workspace, module })
  }, [])

  function selectWorkspace(workspace: WorkspaceId) {
    setSelection({ workspace, module: DEFAULT_MODULE[workspace] })
  }

  const orbitProps = {
    workspace: active.workspace,
    modules,
    activeId: active.module,
    onSelect: openModule,
    onHub: () => selectWorkspace(active.workspace),
  }

  return (
    <OpenModuleProvider value={openModule}>
      <div className="victor-atmosphere flex min-h-dvh flex-col text-foreground">
        <a
          href="#victor-main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-16 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
        >
          Skip to content
        </a>
        <TopBar workspace={active.workspace} onSelectWorkspace={selectWorkspace} onLock={onLock} />
        <div className="flex min-h-0 flex-1">
          <main
            id="victor-main"
            tabIndex={-1}
            className={cn(
              'min-w-0 flex-1 p-4 outline-none sm:p-6 lg:p-8',
              isLandscape ? 'pb-10 pl-24 sm:pl-24' : 'pb-24',
              density === 'compact' ? 'text-[0.9375rem]' : '',
            )}
          >
            <div className={cn('mx-auto max-w-5xl', density === 'compact' ? 'space-y-4' : 'space-y-6')}>
              <PageHeader
                title={activeModule.title}
                description={activeModule.description}
                actions={
                  <span className="text-xs font-medium uppercase tracking-[0.18em] text-primary">
                    {WORKSPACES[active.workspace].label}
                  </span>
                }
              />
              <ModuleContent id={active.module} />
            </div>
          </main>
        </div>
        <RadialDock {...orbitProps} />
      </div>
    </OpenModuleProvider>
  )
}
