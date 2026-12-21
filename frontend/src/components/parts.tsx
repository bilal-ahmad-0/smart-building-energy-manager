import { Fan, Lightbulb, Snowflake, UserCheck, UserMinus } from 'lucide-react'
import { clock } from '../format'
import type { EventItem } from '../types'
import type { Tone } from './ui'

export function Occupancy({ occupied }: { occupied: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-2xs font-medium transition-colors duration-200 ${occupied ? 'border-accent/25 bg-accent/10 text-accent' : 'border-line bg-raised/70 text-faint'}`}>
      {occupied ? <UserCheck className="h-3 w-3 shrink-0" /> : <UserMinus className="h-3 w-3 shrink-0" />}
      {occupied ? 'Occupied' : 'Empty'}
    </span>
  )
}

export function DeviceIcon({ device, on, className = 'h-3.5 w-3.5' }: { device: string; on: boolean; className?: string }) {
  if (device === 'lights') {
    return <Lightbulb className={`${className} transition-colors duration-200 ${on ? 'text-amber fill-amber/25 soft-glow' : 'text-faint'}`} />
  }
  if (device === 'fan') {
    return <Fan className={`${className} transition-colors duration-200 ${on ? 'text-accent fan-spin' : 'text-faint'}`} />
  }
  return <Snowflake className={`${className} transition-colors duration-200 ${on ? 'text-cobalt soft-glow' : 'text-faint'}`} />
}

export const tempTone = (t: number, target: number) => (t > target + 5 ? 'text-crit' : t > target + 2 ? 'text-warn' : 'text-fg')

const SEV: Record<string, { tone: Tone; dot: string }> = {
  success: { tone: 'ok', dot: 'bg-ok' },
  info: { tone: 'accent', dot: 'bg-accent' },
  warning: { tone: 'warn', dot: 'bg-warn' },
  critical: { tone: 'crit', dot: 'bg-crit' },
}
export const sevStyle = (s: string) => SEV[s] ?? SEV.info

export const categoryLabel = (c: string) => ({
  device_on: 'Activation', device_off: 'Deactivation', request_rejected: 'Rejected', warning: 'Warning', manual: 'Manual',
  rules: 'Rules', config: 'Config', occupancy: 'Occupancy', simulation: 'Simulation', scenario: 'Scenario', system: 'System',
} as Record<string, string>)[c] ?? c

export function EventRow({ e }: { e: EventItem }) {
  const s = sevStyle(e.severity)
  return (
    <li className="fade-in flex items-start gap-2.5 rounded-sm px-1.5 py-2 transition-colors duration-150 hover:bg-raised/45">
      <span className={`mt-[6px] h-2 w-2 shrink-0 rounded-full ${s.dot}`} />
      <div className="min-w-0 flex-1">
        <div className={`text-sm leading-[18px] ${e.status === 'rejected' ? 'text-warn' : 'text-soft'}`}>{e.description}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-2xs text-muted">
          <span className="num">{clock(e.timestamp)}</span>
          <span>{categoryLabel(e.category)}</span>
          {e.room && <span className="font-medium text-soft">{e.room}</span>}
          {e.agent && <span className="num">{e.agent}</span>}
        </div>
      </div>
    </li>
  )
}
