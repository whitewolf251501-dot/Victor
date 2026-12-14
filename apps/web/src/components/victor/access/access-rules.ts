export const PASSWORD_MIN_LENGTH = 10
export const PIN_LENGTH = 6
export const LOCKOUT_SECONDS = 30

const PIN_PATTERN = new RegExp(`^\\d{${PIN_LENGTH}}$`)

export interface SetupValues {
  password: string
  confirmPassword: string
  pin: string
  confirmPin: string
}

export type SetupErrors = Partial<Record<keyof SetupValues, string>>

export function validateSetup(values: SetupValues): SetupErrors {
  const errors: SetupErrors = {}
  if (values.password.length < PASSWORD_MIN_LENGTH) {
    errors.password = `Use at least ${PASSWORD_MIN_LENGTH} characters.`
  }
  if (!values.confirmPassword) {
    errors.confirmPassword = 'Type the password again to confirm it.'
  } else if (values.confirmPassword !== values.password) {
    errors.confirmPassword = 'Passwords do not match.'
  }
  if (!PIN_PATTERN.test(values.pin)) {
    errors.pin = `Enter exactly ${PIN_LENGTH} digits.`
  }
  if (!values.confirmPin) {
    errors.confirmPin = 'Enter the PIN again to confirm it.'
  } else if (values.confirmPin !== values.pin) {
    errors.confirmPin = 'PINs do not match.'
  }
  return errors
}

export function hasErrors(errors: SetupErrors): boolean {
  return Object.keys(errors).length > 0
}

const STRENGTH_LABELS = ['Too weak', 'Weak', 'Fair', 'Good', 'Strong'] as const

/** Local heuristic for feedback only. It is not a security control. */
export function passwordStrength(password: string): { score: 0 | 1 | 2 | 3 | 4; label: string } {
  if (!password) return { score: 0, label: 'Enter a password' }
  let score = 0
  if (password.length >= PASSWORD_MIN_LENGTH) score += 1
  if (password.length >= 14) score += 1
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1
  if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1
  const bounded = Math.min(score, 4) as 0 | 1 | 2 | 3 | 4
  return { score: bounded, label: STRENGTH_LABELS[bounded] }
}

export function remainingSeconds(lockedUntil: number, now: number): number {
  return Math.max(0, Math.ceil((lockedUntil - now) / 1000))
}
