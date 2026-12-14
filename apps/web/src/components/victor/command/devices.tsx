'use client'

import { Smartphone, Laptop, Tablet, Speaker } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { formatDisplayStamp } from '@/lib/victor/dates'
import type { Device, DeviceState } from '@/lib/victor/types'
import { useDevices } from '@/lib/victor/use-victor-data'
import { Badge, EmptyState, LoadingText, Panel, StatTile, StatusDot, StatusMessage, Tone } from '../ui/primitives'

const TYPE_ICON: Record<Device['type'], LucideIcon> = {
  phone: Smartphone,
  laptop: Laptop,
  tablet: Tablet,
  speaker: Speaker,
}

const STATE_META: Record<DeviceState, { label: string; tone: Tone }> = {
  online: { label: 'Online', tone: 'success' },
  offline: { label: 'Offline', tone: 'neutral' },
  revoked: { label: 'Revoked', tone: 'danger' },
  sample_online: { label: 'Online (sample)', tone: 'success' },
  sample_offline: { label: 'Offline (sample)', tone: 'neutral' },
  never_connected: { label: 'Never connected', tone: 'warning' },
}

export function CommandDevices() {
  const { data: devices } = useDevices()

  if (!devices) return <LoadingText>Loading devices…</LoadingText>

  const online = devices.filter((device) => device.state === 'online' || device.state === 'sample_online').length
  const offline = devices.filter((device) => device.state === 'offline' || device.state === 'sample_offline').length
  const neverConnected = devices.filter((device) => device.state === 'never_connected' || device.state === 'revoked').length

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-3 gap-3">
        <StatTile label="Online" value={online} tone="success" />
        <StatTile label="Offline" value={offline} />
        <StatTile label="Never connected" value={neverConnected} tone="warning" />
      </div>

      <Panel title="Registered devices" description="Live device records from Supabase. Pair additional devices from Settings or Android.">
        {devices.length === 0 ? (
          <EmptyState>No devices are registered.</EmptyState>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {devices.map((device) => {
              const Icon = TYPE_ICON[device.type]
              const meta = STATE_META[device.state]
              return (
                <li key={device.id} className="flex flex-col gap-4 rounded-xl border border-border bg-surface-2/60 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-surface text-primary">
                        <Icon aria-hidden="true" className="size-5" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-medium">{device.name}</p>
                        <p className="text-xs capitalize text-muted-foreground">{device.type}</p>
                      </div>
                    </div>
                    <Badge tone={meta.tone}>
                      <StatusDot tone={meta.tone} />
                      {meta.label}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Last seen:{' '}
                    {device.lastSeen === 'Never' ? 'never' : formatDisplayStamp(device.lastSeen)}
                  </p>
                  <div>
                    <p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">Permissions</p>
                    {device.permissions.length === 0 ? (
                      <StatusMessage>No permissions granted.</StatusMessage>
                    ) : (
                      <ul className="flex flex-wrap gap-2">
                        {device.permissions.map((permission) => (
                          <li key={permission}>
                            <Badge>{permission}</Badge>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Panel>
    </div>
  )
}
