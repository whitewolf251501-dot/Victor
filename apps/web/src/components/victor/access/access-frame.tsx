import type { ReactNode } from 'react'
import { VictorMark } from '../victor-mark'

export function AccessFrame({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <main className="victor-atmosphere flex min-h-dvh items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md space-y-6">
        <VictorMark />
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight text-balance">{title}</h1>
          <p className="text-sm text-muted-foreground text-pretty">{description}</p>
        </div>
        {children}
        <p className="text-xs text-muted-foreground text-pretty">
          Prototype access only. Credentials stay in this browser tab and are not a secure authentication system.
        </p>
      </div>
    </main>
  )
}
