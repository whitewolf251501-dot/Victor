import { cn } from '@/lib/utils'

export function PinDots({ length, filled }: { length: number; filled: number }) {
  return (
    <div role="img" aria-label={`${filled} of ${length} digits entered`} className="flex justify-center gap-3">
      {Array.from({ length }, (_, index) => (
        <span
          key={index}
          aria-hidden="true"
          className={cn(
            'size-3.5 rounded-full border transition-colors duration-200',
            index < filled ? 'border-primary bg-primary shadow-[0_0_14px_-2px_var(--primary)]' : 'border-border bg-surface-2',
          )}
        />
      ))}
    </div>
  )
}
