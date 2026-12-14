'use client'

import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import type { ModuleDefinition } from '@/lib/victor/modules'
import { WORKSPACES } from '@/lib/victor/modules'
import { radialPoints } from '@/lib/victor/radial-layout'
import type { ModuleId, WorkspaceId } from '@/lib/victor/types'
import { cn } from '@/lib/utils'

/** Integrated orbit for landscape and desktop widths; the launcher covers everything else. */
export const ORBIT_QUERY = '(min-width: 720px) and (orientation: landscape)'

const ORBIT_RADIUS = 38
const ROTATION_EASE = 'transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]'

interface OrbitProps {
  workspace: WorkspaceId
  modules: ModuleDefinition[]
  activeId: ModuleId
  onSelect: (id: ModuleId) => void
  onHub: () => void
}

/**
 * The orbit rotates so the selected module always sits at twelve o'clock.
 * Each node counter-rotates so its icon and label stay upright.
 */
function OrbitRing({ workspace, modules, activeId, onSelect, onHub }: OrbitProps) {
  const points = radialPoints(modules.length, ORBIT_RADIUS)
  const activeIndex = Math.max(0, modules.findIndex((module) => module.id === activeId))
  const rotation = 270 - points[activeIndex].angle
  const activeModule = modules[activeIndex]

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
    <div className="relative aspect-square w-full">
      <div aria-hidden="true" className="absolute inset-[10%] rounded-full border border-border" />
      <div aria-hidden="true" className="absolute inset-[24%] rounded-full border border-primary/15 bg-primary/[0.03]" />
      <div
        role="group"
        aria-label={`${WORKSPACES[workspace].label} modules`}
        onKeyDown={moveFocus}
        className={cn('absolute inset-0', ROTATION_EASE)}
        style={{ transform: `rotate(${rotation}deg)` }}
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
              <div className={cn('group relative', ROTATION_EASE)} style={{ transform: `rotate(${-rotation}deg)` }}>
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
                      ? 'scale-110 border-primary bg-primary text-primary-foreground shadow-[0_0_28px_-6px_var(--primary)]'
                      : 'border-border bg-surface text-muted-foreground hover:border-primary/50 hover:text-foreground',
                  )}
                >
                  <Icon aria-hidden="true" className="size-[18px]" />
                </button>
                <span
                  aria-hidden="true"
                  className={cn(
                    'pointer-events-none absolute left-1/2 top-full mt-1.5 -translate-x-1/2 whitespace-nowrap rounded-md border border-border bg-elevated px-2 py-0.5 text-xs text-foreground transition-opacity duration-200',
                    active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100',
                  )}
                >
                  {module.label}
                </span>
              </div>
            </div>
          )
        })}
      </div>
      <button
        type="button"
        onClick={onHub}
        aria-label={`Victor Core, currently ${activeModule.label}. Return to ${WORKSPACES[workspace].label} overview`}
        className="absolute left-1/2 top-1/2 flex size-[34%] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center gap-1 rounded-full border border-primary/40 bg-elevated/90 p-2 text-center shadow-[0_0_40px_-12px_var(--primary)] transition-colors hover:border-primary"
      >
        <span className="text-[0.6rem] font-semibold uppercase tracking-[0.2em] text-primary">Victor Core</span>
        <span className="text-xs leading-tight font-semibold text-balance">{activeModule.label}</span>
      </button>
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

export function RadialLauncher(props: OrbitProps) {
  const { workspace, modules, activeId, onSelect, onHub } = props
  const [open, setOpen] = useState(false)
  const panelRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const activeModule = modules.find((module) => module.id === activeId) ?? modules[0]
  const ActiveIcon = activeModule.icon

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
      {open && (
        <div aria-hidden="true" onClick={close} className="fixed inset-0 z-40 bg-background/75 backdrop-blur-sm" />
      )}
      {open && (
        <div
          id="victor-launcher"
          ref={panelRef}
          className="fixed inset-x-0 bottom-24 z-50 flex justify-center px-4"
        >
          <div className="w-[min(20rem,82vw)]">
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
        </div>
      )}
      <div className="fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
        <button
          ref={triggerRef}
          type="button"
          aria-expanded={open}
          aria-controls="victor-launcher"
          onClick={() => setOpen((current) => !current)}
          className="glass-panel flex min-h-14 max-w-full items-center gap-3 rounded-full py-2 pl-2 pr-5 shadow-[0_18px_40px_-16px_rgb(0_0_0/0.8)]"
        >
          <span className="grid size-10 place-items-center rounded-full bg-primary text-primary-foreground">
            <ActiveIcon aria-hidden="true" className="size-5" />
          </span>
          <span className="flex min-w-0 flex-col items-start text-left">
            <span className="text-[0.6rem] font-semibold uppercase tracking-[0.2em] text-primary">Victor Core</span>
            <span className="truncate text-sm font-medium">{open ? 'Close navigation' : activeModule.label}</span>
          </span>
        </button>
      </div>
    </>
  )
}
