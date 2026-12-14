const pad = (value: number) => String(value).padStart(2, '0')
const DAY_MS = 86_400_000
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/
const HAS_TIME = /[T ]\d{2}:\d{2}/

export function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function isoDaysFromToday(offsetDays: number, now: Date = new Date()): string {
  return toIsoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays))
}

export function todayIso(now: Date = new Date()): string {
  return isoDaysFromToday(0, now)
}

/** Formats a local timestamp as `YYYY-MM-DD HH:MM`, the shape used by prototype records. */
export function formatStamp(date: Date): string {
  return `${toIsoDate(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** Parses `YYYY-MM-DD`, `YYYY-MM-DDTHH:MM[:SS]` or `YYYY-MM-DD HH:MM` as local time. */
export function parseLocal(value: string): Date | null {
  const trimmed = value.trim()
  if (DATE_ONLY.test(trimmed)) {
    const [year, month, day] = trimmed.split('-').map(Number)
    return new Date(year, month - 1, day)
  }
  const date = new Date(trimmed.replace(' ', 'T'))
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatDisplayDate(value: string): string {
  const date = parseLocal(value)
  if (!date) return value
  return date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}

export function formatDisplayStamp(value: string): string {
  const date = parseLocal(value)
  if (!date) return value
  const datePart = formatDisplayDate(value)
  if (!HAS_TIME.test(value)) return datePart
  const time = date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  return `${datePart}, ${time}`
}

export function formatTime(value: string): string {
  const date = parseLocal(value)
  return date ? date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : value
}

/** Whole calendar days from `from` to `to` (positive when `to` is later). */
export function daysBetween(from: string, to: string): number | null {
  const start = parseLocal(from)
  const end = parseLocal(to)
  if (!start || !end) return null
  const startUtc = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())
  const endUtc = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate())
  return Math.round((endUtc - startUtc) / DAY_MS)
}

export type DueTone = 'overdue' | 'today' | 'soon' | 'later' | 'none'

export function dueStatus(dueIso: string, today: string = todayIso()): { label: string; tone: DueTone } {
  const difference = daysBetween(today, dueIso)
  if (difference === null) return { label: 'No due date', tone: 'none' }
  if (difference < 0) return { label: `Overdue by ${Math.abs(difference)}d`, tone: 'overdue' }
  if (difference === 0) return { label: 'Due today', tone: 'today' }
  if (difference === 1) return { label: 'Due tomorrow', tone: 'soon' }
  if (difference <= 3) return { label: `Due in ${difference} days`, tone: 'soon' }
  return { label: formatDisplayDate(dueIso), tone: 'later' }
}
