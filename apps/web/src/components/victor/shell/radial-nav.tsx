'use client'

import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import type { ModuleDefinition } from '@/lib/victor/modules'
import { WORKSPACES } from '@/lib/victor/modules'
import { radialPoints } from '@/lib/victor/radial-layout'
import type { ModuleId, WorkspaceId } from '@/lib/victor/types'
import { cn } from '@/lib/utils'
import { useMediaQuery } from './use-media-query'

/** Integrated landscape / desktop layout places the half-dock on the left edge; portrait docks at bottom. */
export const ORBIT_QUERY = '(min-width: 720px) and (orientation: landscape)'

const ORBIT_RADIUS = 38

interface OrbitProps {
  workspace: WorkspaceId
  modules: ModuleDefinition[]
  activeId: ModuleId
  onSelect: (id: ModuleId) => void
  onHub: () => void
}

interface OrbitRingProps extends OrbitProps {
  compact?: boolean
  roam?: boolean
}

/**
 * Continuous living orbit: module circle buttons roam smoothly along the ring while
 * counter-rotating so icons and labels remain upright.
 */
function OrbitRing({
  workspace,
  modules,
  activeId,
  onSelect,
  onHub,
  compact = false,
  roam = true,
}: OrbitRingProps) {
  const points = radialPoints(modules.length, ORBIT_RADIUS)
  const activeIndex = Math.max(0, modules.findIndex((module) => module.id === activeId))
  const activeModule = modules[activeIndex]
  const ActiveIcon = activeModule.icon

  function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
    const nodes = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button[data-module]'))
    const index = nodes.indexOf(document.activeElement as HTMLButtonElement)
    if (index === -1) return
    const targets: Record<string, number> = {
      ArrowRight: index + 1,
      ArrowDown: index + 1,
      ArrowLeft: index - 1,
      ArrowUp: index - 1,
      Home: 0,
      End: nodes.length - 1,
    }
    const target = targets[event.key]
    if (target === undefined) return
    event.preventDefault()
    nodes[(target + nodes.length) % nodes.length].focus()
  }

  return (
    <div className={cn('relative aspect-square w-full select-none', !compact && 'victor-orbit-pause-hover')}>
      <div
        aria-hidden="true"
        className={cn(
          'absolute inset-[10%] rounded-full border',
          compact ? 'border-primary/35 bg-surface/65 backdrop-blur-md' : 'border-primary/25 bg-surface/35',
        )}
      />
      <div
        aria-hidden="true"
        className="absolute inset-[24%] rounded-full border border-dashed border-primary/20 bg-primary/[0.04]"
      />

      <div
        role={compact ? undefined : 'group'}
        aria-label={compact ? undefined : `${WORKSPACES[workspace].label} modules`}
        onKeyDown={compact ? undefined : moveFocus}
        className={cn('absolute inset-0', roam && 'victor-orbit-roam')}
      >
        {modules.map((module, index) => {
          const point = points[index]
          const Icon = module.icon
          const active = module.id === activeId
          return (
            <div
              key={module.id}
              className="absolute"
              style={{ left: `${point.x}%`, top: `${point.y}%`, transform: 'translate(-50%, -50%)' }}
            >
              <div className={cn('group relative', roam && 'victor-orbit-roam-counter')}>
                {compact ? (
                  <span
                    aria-hidden="true"
                    className={cn(
                      'grid size-7 place-items-center rounded-full border transition-colors',
                      active
                        ? 'scale-110 border-primary bg-primary text-primary-foreground shadow-[0_0_16px_-2px_var(--primary)]'
                        : 'border-primary/30 bg-surface-2/90 text-muted-foreground',
                    )}
                  >
                    <Icon className="size-3.5" />
                  </span>
                ) : (
                  <>
                    <button
                      type="button"
                      data-module={module.id}
                      aria-current={active ? 'page' : undefined}
                      aria-label={module.label}
                      title={module.title}
                      onClick={() => onSelect(module.id)}
                      className={cn(
                        'grid size-11 place-items-center rounded-full border transition-[background-color,box-shadow,color,transform,border-color] duration-300',
                        active
                          ? 'scale-110 border-primary bg-primary text-primary-foreground shadow-[0_0_28px_-4px_var(--primary)]'
                          : 'border-border bg-surface/95 text-muted-foreground hover:scale-110 hover:border-primary/70 hover:text-foreground',
                      )}
                    >
                      <Icon aria-hidden="true" className="size-[18px]" />
                    </button>
                    <span
                      aria-hidden="true"
                      className={cn(
                        'pointer-events-none absolute left-1/2 top-full mt-1.5 -translate-x-1/2 whitespace-nowrap rounded-md border border-border bg-elevated/95 px-2 py-0.5 text-[11px] font-medium text-foreground shadow-sm transition-opacity duration-200',
                        active ? 'border-primary/40 opacity-100' : 'opacity-85 group-hover:opacity-100 group-focus-within:opacity-100',
                      )}
                    >
                      {module.label}
                    </span>
                  </>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {compact ? (
        <div
          aria-hidden="true"
          className="absolute left-1/2 top-1/2 flex size-[36%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-primary/50 bg-elevated/95 shadow-[0_0_24px_-6px_var(--primary)]"
        >
          <ActiveIcon className="size-4 text-primary" />
        </div>
      ) : (
        <button
          type="button"
          onClick={onHub}
          aria-label={`Victor Core, currently ${activeModule.label}. Return to ${WORKSPACES[workspace].label} overview`}
          className="absolute left-1/2 top-1/2 flex size-[32%] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center gap-0.5 rounded-full border border-primary/45 bg-elevated/95 p-2 text-center shadow-[0_0_40px_-10px_var(--primary)] transition-colors hover:border-primary"
        >
          <span className="text-[0.55rem] font-semibold uppercase leading-none tracking-[0.18em] text-primary">
            Victor
          </span>
          <span className="line-clamp-1 max-w-full text-xs font-semibold leading-tight text-foreground">
            {activeModule.label}
          </span>
        </button>
      )}
    </div>
  )
}

export function OrbitNav(props: OrbitProps) {
  return (
    <nav aria-label={`${WORKSPACES[props.workspace].label} navigation`} className="flex flex-col items-center gap-5">
      <div className="w-[min(20rem,calc(100dvh-9rem))]">
        <OrbitRing {...props} />
      </div>
      <p className="max-w-xs text-center text-xs leading-relaxed text-muted-foreground text-pretty">
        {WORKSPACES[props.workspace].description}. Select a node, or use the arrow keys to move between modules.
      </p>
    </nav>
  )
}

/**
 * Always-active, half-docked living radial:
 * - Collapsed: sits half-tucked at the edge (left in landscape, bottom in portrait) with slowly roaming circles.
 * - Expanded: opens into a full 360° roaming orbit; tapping any module navigates and collapses back to half.
 */
export function RadialDock(props: OrbitProps) {
  const { workspace, modules, activeId, onSelect, onHub } = props
  const [open, setOpen] = useState(false)
  const isLandscape = useMediaQuery(ORBIT_QUERY)
  const panelRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const activeModule = modules.find((module) => module.id === activeId) ?? modules[0]

  useEffect(() => {
    if (!open) return
    panelRef.current?.querySelector<HTMLButtonElement>('button[aria-current="page"]')?.focus()
    function handleEscape(event: globalThis.KeyboardEvent) {
      if (event.key !== 'Escape') return
      setOpen(false)
      triggerRef.current?.focus()
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [open])

  function close() {
    setOpen(false)
    triggerRef.current?.focus()
  }

  return (
    <>
      {!open && (
        <button
          ref={triggerRef}
          type="button"
          aria-expanded={false}
          aria-controls="victor-radial-dock"
          aria-label={`Open Victor radial navigation. Current module: ${activeModule.label}`}
          onClick={() => setOpen(true)}
          className={cn(
            'fixed z-40 rounded-full p-0 outline-none transition-transform duration-300 hover:scale-105 focus-visible:ring-2 focus-visible:ring-primary',
            isLandscape
              ? 'left-0 top-1/2 size-40 -translate-x-1/2 -translate-y-1/2'
              : 'bottom-0 left-1/2 size-40 -translate-x-1/2 translate-y-1/2',
          )}
        >
          <OrbitRing {...props} compact roam />
        </button>
      )}

      {open && (
        <div
          aria-hidden="true"
          onClick={close}
          className="fixed inset-0 z-40 bg-background/75 backdrop-blur-md transition-opacity"
        />
      )}

      {open && (
        <div
          id="victor-radial-dock"
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label={`${WORKSPACES[workspace].label} radial navigation`}
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div className="pointer-events-auto flex flex-col items-center gap-3">
            <div className="w-[min(21rem,min(84vw,76dvh))]">
              <OrbitRing
                workspace={workspace}
                modules={modules}
                activeId={activeId}
                onSelect={(id) => {
                  setOpen(false)
                  onSelect(id)
                  triggerRef.current?.focus()
                }}
                onHub={() => {
                  setOpen(false)
                  onHub()
                  triggerRef.current?.focus()
                }}
              />
            </div>
            <button
              type="button"
              onClick={close}
              className="rounded-full border border-border bg-surface/90 px-3.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
            >
              Minimize Orbit
            </button>
          </div>
        </div>
      )}
    </>
  )
}

export const RadialLauncher = RadialDock
