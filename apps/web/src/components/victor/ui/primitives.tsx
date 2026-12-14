import { useId } from 'react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type Tone = 'neutral' | 'cyan' | 'violet' | 'success' | 'warning' | 'danger'

const TONE_CLASS: Record<Tone, string> = {
  neutral: 'border-border bg-surface-2 text-muted-foreground',
  cyan: 'border-primary/30 bg-primary/10 text-primary',
  violet: 'border-violet/35 bg-violet/10 text-violet',
  success: 'border-success/30 bg-success/10 text-success',
  warning: 'border-warning/30 bg-warning/10 text-warning',
  danger: 'border-danger/30 bg-danger/10 text-danger',
}

export const INPUT_CLASS =
  'w-full min-h-11 rounded-lg border border-input bg-surface-2/80 px-3 py-2 text-sm text-foreground placeholder:text-subtle transition-colors focus-visible:border-primary disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-danger'

export const TEXTAREA_CLASS = `${INPUT_CLASS} min-h-28 resize-y leading-relaxed`

export const SELECT_CLASS = `${INPUT_CLASS} appearance-none pr-9`

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium',
        TONE_CLASS[tone],
      )}
    >
      {children}
    </span>
  )
}

export function StatusDot({ tone = 'neutral' }: { tone?: Tone }) {
  const color: Record<Tone, string> = {
    neutral: 'bg-subtle',
    cyan: 'bg-primary',
    violet: 'bg-violet',
    success: 'bg-success',
    warning: 'bg-warning',
    danger: 'bg-danger',
  }
  return <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', color[tone])} />
}

export function SampleBadge() {
  return <Badge tone="warning">Sample data</Badge>
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string
  description: string
  actions?: ReactNode
}) {
  return (
    <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground text-pretty">{description}</p>
      </div>
      {actions}
    </header>
  )
}

export function Panel({
  title,
  description,
  action,
  children,
  className,
}: {
  title?: string
  description?: string
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  const headingId = useId()
  return (
    <section
      aria-labelledby={title ? headingId : undefined}
      className={cn(
        'rounded-2xl border border-border bg-surface/85 p-5 shadow-[0_24px_48px_-32px_rgb(0_0_0/0.7)] backdrop-blur-sm',
        className,
      )}
    >
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          {title && (
            <div className="min-w-0">
              <h2 id={headingId} className="text-base font-semibold">
                {title}
              </h2>
              {description && <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>}
            </div>
          )}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function StatTile({
  label,
  value,
  hint,
  tone = 'neutral',
}: {
  label: string
  value: ReactNode
  hint?: string
  tone?: Tone
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-xl border border-border bg-surface-2/70 p-4">
      <span className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
        <StatusDot tone={tone} />
        {label}
      </span>
      <span className="text-2xl font-semibold tabular-nums">{value}</span>
      {hint && <span className="text-xs text-muted-foreground text-pretty">{hint}</span>}
    </div>
  )
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm leading-relaxed text-muted-foreground text-pretty">
      {children}
    </p>
  )
}

export function LoadingText({ children = 'Loading…' }: { children?: ReactNode }) {
  return (
    <p role="status" className="text-sm text-muted-foreground">
      {children}
    </p>
  )
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'

const BUTTON_VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-primary-foreground shadow-[0_8px_24px_-12px_var(--primary)] hover:bg-primary/90',
  secondary: 'border border-border bg-surface-2 text-foreground hover:border-primary/40 hover:bg-elevated',
  ghost: 'text-muted-foreground hover:bg-surface-2 hover:text-foreground',
  danger: 'border border-danger/40 text-danger hover:bg-danger/10',
}

export function Button({
  variant = 'secondary',
  className,
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-[background-color,color,border-color,box-shadow] disabled:cursor-not-allowed disabled:opacity-50',
        BUTTON_VARIANT[variant],
        className,
      )}
      {...props}
    />
  )
}

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string
  hint?: string
  error?: string
  children: (id: string, describedBy: string | undefined, invalid: boolean) => ReactNode
}) {
  const id = useId()
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const describedBy = [hint && !error ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children(id, describedBy, Boolean(error))}
      {error ? (
        <p id={errorId} className="text-xs text-danger text-pretty">
          {error}
        </p>
      ) : (
        hint && (
          <p id={hintId} className="text-xs text-muted-foreground text-pretty">
            {hint}
          </p>
        )
      )}
    </div>
  )
}

export function Toggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string
  description?: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  const id = useId()
  const descriptionId = useId()
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        {description && (
          <p id={descriptionId} className="mt-0.5 text-xs leading-relaxed text-muted-foreground text-pretty">
            {description}
          </p>
        )}
      </div>
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={checked}
        aria-describedby={description ? descriptionId : undefined}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 size-5 shrink-0 accent-primary"
      />
    </div>
  )
}

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  size = 'md',
}: {
  label: string
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  size?: 'sm' | 'md'
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex max-w-full flex-wrap gap-1 rounded-xl border border-border bg-surface-2/80 p-1"
    >
      {options.map((option) => {
        const selected = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              'rounded-lg px-3 text-sm transition-colors',
              size === 'sm' ? 'min-h-9' : 'min-h-10',
              selected
                ? 'bg-elevated text-foreground shadow-[inset_0_0_0_1px_var(--primary)]'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

export function FilterChip({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        'min-h-9 rounded-full border px-3 text-xs font-medium transition-colors',
        pressed
          ? 'border-primary/50 bg-primary/10 text-primary'
          : 'border-border bg-surface-2/60 text-muted-foreground hover:text-foreground',
      )}
    >
      {children}
    </button>
  )
}

export function SearchField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder: string
}) {
  return (
    <label className="relative block min-w-0 flex-1">
      <span className="sr-only">{label}</span>
      <input
        type="search"
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className={INPUT_CLASS}
      />
    </label>
  )
}

export function StatusMessage({ children, tone = 'neutral' }: { children: ReactNode; tone?: Tone }) {
  return (
    <p
      role="status"
      className={cn(
        'text-sm',
        tone === 'danger' ? 'text-danger' : tone === 'success' ? 'text-success' : tone === 'warning' ? 'text-warning' : 'text-muted-foreground',
      )}
    >
      {children}
    </p>
  )
}

export function SettingsFooter({
  dirty,
  status,
  onSave,
  onCancel,
  onReset,
}: {
  dirty: boolean
  status: 'idle' | 'saving' | 'saved' | 'error'
  onSave: () => void
  onCancel: () => void
  onReset?: () => void
}) {
  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
      <div className="min-h-6 text-sm" aria-live="polite">
        {dirty ? (
          <span className="inline-flex items-center gap-2 text-warning">
            <StatusDot tone="warning" />
            Unsaved changes
          </span>
        ) : status === 'saved' ? (
          <span className="inline-flex items-center gap-2 text-success">
            <StatusDot tone="success" />
            Saved on this screen. Prototype state only.
          </span>
        ) : status === 'error' ? (
          <span className="text-danger">Could not save. Try again.</span>
        ) : (
          <span className="text-muted-foreground">No unsaved changes</span>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {onReset && (
          <Button variant="ghost" onClick={onReset}>
            Reset to defaults
          </Button>
        )}
        <Button variant="secondary" disabled={!dirty || status === 'saving'} onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="primary" disabled={!dirty || status === 'saving'} onClick={onSave}>
          {status === 'saving' ? 'Saving…' : 'Save changes'}
        </Button>
      </div>
    </div>
  )
}
