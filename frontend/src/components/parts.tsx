import { Fan, Lightbulb, Snowflake, Users, UserX } from 'lucide-react'
import { clock, deviceLabel, temp, watts } from '../format'
import type { DeviceReading, EventItem } from '../types'
import { Badge } from './ui'

export const DEVICE_ICON = { lights: Lightbulb, fan: Fan, ac: Snowflake } as const
const DEVICE_ON_STYLE: Record<string, string> = {
  lights: 'border-warn/50 bg-warn/15 text-warn',
  fan: 'border-violet-400/50 bg-violet-400/15 text-violet-300',
  ac: 'border-accent/50 bg-accent/15 text-accent',
}

export function DeviceChip({ d, compact = false }: { d: DeviceReading; compact?: boolean }) {
  const Icon = DEVICE_ICON[d.device]
  return (
    <span title={`${deviceLabel(d.device)}: ${d.on ? `ON, ${d.watts} W` : 'OFF'}`}
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition-colors ${d.on ? DEVICE_ON_STYLE[d.device] : 'border-line bg-bg text-muted/60'}`}>
      <Icon className={`h-3.5 w-3.5 ${d.on && d.device === 'fan' ? 'animate-spin' : ''}`} style={d.on && d.device === 'fan' ? { animationDuration: '2s' } : undefined} />
      {!compact && deviceLabel(d.device)}
    </span>
  )
}

export function Occupancy({ occupied }: { occupied: boolean }) {
  return occupied
    ? <Badge tone="ok"><Users className="h-3 w-3" /> Occupied</Badge>
    : <Badge tone="neutral"><UserX className="h-3 w-3" /> Empty</Badge>
}

export const tempTone = (t: number, target: number) => (t > target + 5 ? 'text-crit' : t > target + 2 ? 'text-warn' : 'text-white')
export { temp, watts }

const SEV: Record<string, { tone: 'ok' | 'warn' | 'crit' | 'info' | 'neutral'; bar: string }> = {
  success: { tone: 'ok', bar: 'bg-ok' },
  info: { tone: 'info', bar: 'bg-accent/60' },
  warning: { tone: 'warn', bar: 'bg-warn' },
  critical: { tone: 'crit', bar: 'bg-crit' },
}
export const sevStyle = (s: string) => SEV[s] ?? SEV.info
export const categoryLabel = (c: string) => ({
  device_on: 'Activation', device_off: 'Deactivation', request_rejected: 'Rejected', warning: 'Warning', manual: 'Manual',
  rules: 'Rules', config: 'Config', occupancy: 'Occupancy', simulation: 'Simulation', scenario: 'Scenario', system: 'System',
} as Record<string, string>)[c] ?? c

export function EventRow({ e }: { e: EventItem }) {
  const s = sevStyle(e.severity)
  return (
    <li className="slide-in flex gap-3 py-2">
      <span className={`mt-0.5 w-1 shrink-0 rounded-full ${s.bar}`} />
      <div className="min-w-0 flex-1">
        <div className="text-sm text-soft">{e.description}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted">
          <span className="font-mono">{clock(e.timestamp)}</span>
          <Badge tone={s.tone}>{categoryLabel(e.category)}</Badge>
          {e.room && <span>{e.room}</span>}
          {e.agent && <span className="font-mono">{e.agent}</span>}
        </div>
      </div>
    </li>
  )
}
