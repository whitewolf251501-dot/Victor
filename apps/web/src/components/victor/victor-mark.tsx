import { cn } from '@/lib/utils'

export function VictorMark({ className }: { className?: string }) {
  return (
    <span className={cn('flex items-center gap-3', className)}>
      <span aria-hidden="true" className="victor-orbit-ring relative size-9 shrink-0">
        <span className="absolute left-1/2 top-0 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary" />
      </span>
      <span className="flex flex-col leading-tight">
        <span className="text-lg font-semibold tracking-tight">Victor</span>
        <span className="text-xs text-muted-foreground">Personal intelligence</span>
      </span>
    </span>
  )
}
