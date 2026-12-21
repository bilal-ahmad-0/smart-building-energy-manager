import { clock } from '../format'
import type { EventItem } from '../types'
import type { Tone } from './ui'

export function Occupancy({ occupied }: { occupied: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs ${occupied ? 'text-soft' : 'text-faint'}`}>
      <span className={`h-1.5 w-1.5 shrink-0 rounded-[1px] ${occupied ? 'bg-soft' : 'border border-faint'}`} />
      {occupied ? 'Occupied' : 'Empty'}
    </span>
  )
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
    <li className="flex items-start gap-2.5 py-1.5">
      <span className={`mt-[6px] h-1.5 w-1.5 shrink-0 rounded-[1px] ${s.dot}`} />
      <div className="min-w-0 flex-1">
        <div className={`text-sm leading-[18px] ${e.status === 'rejected' ? 'text-warn' : 'text-soft'}`}>{e.description}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-2xs text-muted">
          <span className="num">{clock(e.timestamp)}</span>
          <span>{categoryLabel(e.category)}</span>
          {e.room && <span>{e.room}</span>}
          {e.agent && <span className="num">{e.agent}</span>}
        </div>
      </div>
    </li>
  )
}
