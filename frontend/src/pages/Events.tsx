import { useEffect, useState } from 'react'
import { api } from '../api'
import { categoryLabel, sevStyle } from '../components/parts'
import { Empty, ErrorBox, PageHeader, Panel, Spinner, Status } from '../components/ui'
import { clock } from '../format'
import { useStore } from '../store'
import type { EventItem } from '../types'

const CATEGORIES = ['device_on', 'device_off', 'request_rejected', 'warning', 'occupancy', 'rules', 'config', 'simulation', 'scenario', 'system']
const SEVERITIES = ['info', 'success', 'warning', 'critical']
const EMPTY_FILTERS = { room: '', category: '', severity: '', agent: '' }

export default function Events() {
  const { events, building, agents } = useStore()
  const [f, setF] = useState(EMPTY_FILTERS)
  const [rows, setRows] = useState<EventItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const newest = events[0]?.id ?? 0

  useEffect(() => {
    let alive = true
    const q = new URLSearchParams({ limit: '500' })
    Object.entries(f).forEach(([k, v]) => v && q.set(k, v))
    api<EventItem[]>(`/api/events?${q}`).then(r => { if (alive) { setRows(r); setError(null) } }).catch(e => alive && setError((e as Error).message))
    return () => { alive = false }
  }, [f, newest])

  const sel = (key: keyof typeof f, label: string, opts: string[], fmt: (s: string) => string = s => s, width = 'w-36') => (
    <label className={`block ${width}`}>
      <span className="mb-1 block text-2xs text-muted">{label}</span>
      <select className="input" value={f[key]} onChange={e => setF({ ...f, [key]: e.target.value })}>
        <option value="">All</option>{opts.map(o => <option key={o} value={o}>{fmt(o)}</option>)}
      </select>
    </label>
  )

  if (error && !rows) return <ErrorBox message={error} />
  if (!rows) return <Spinner />
  const active = Object.values(f).some(Boolean)

  return (
    <>
      <PageHeader title="Event log" meta={`${rows.length} events`} />

      <div className="mb-3 flex flex-wrap items-end gap-3 rounded border border-line bg-panel px-3.5 py-2.5 shadow-card">
        {sel('room', 'Room', building?.rooms.map(r => r.name) ?? [])}
        {sel('category', 'Event type', CATEGORIES, categoryLabel, 'w-40')}
        {sel('severity', 'Severity', SEVERITIES, s => s[0].toUpperCase() + s.slice(1), 'w-28')}
        {sel('agent', 'Agent', agents.map(a => a.agent_id), s => s, 'w-32')}
        {active && <button className="btn" onClick={() => setF(EMPTY_FILTERS)}>Clear filters</button>}
      </div>

      <Panel className="overflow-hidden">
        {rows.length === 0 ? (
          <Empty title="No events match these filters" hint={active ? 'Clear a filter to widen the result.' : 'Events appear as the system runs.'}
            action={active ? <button className="btn btn-sm" onClick={() => setF(EMPTY_FILTERS)}>Clear filters</button> : undefined} />
        ) : (
          <div className="max-h-[calc(100vh-200px)] min-h-[200px] overflow-auto">
            <table className="w-full min-w-[820px]">
              <thead className="sticky top-0 z-10">
                <tr>
                  <th className="th w-[88px]">Time</th>
                  <th className="th w-[124px]">Type</th>
                  <th className="th w-[92px]">Severity</th>
                  <th className="th w-[124px]">Room</th>
                  <th className="th w-[120px]">Agent</th>
                  <th className="th">Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/50">
                {rows.map(e => {
                  const s = sevStyle(e.severity)
                  const rejected = e.status === 'rejected'
                  const rowBg = rejected ? 'bg-warn/[0.04]' : e.severity === 'critical' ? 'bg-crit/[0.05]' : ''
                  return (
                    <tr key={e.id} className={`${rowBg} hover:bg-raised/50`}>
                      <td className="td num whitespace-nowrap text-xs text-muted">{clock(e.timestamp)}</td>
                      <td className={`td whitespace-nowrap text-xs ${rejected ? 'text-warn' : 'text-soft'}`}>{categoryLabel(e.category)}</td>
                      <td className="td whitespace-nowrap"><Status tone={s.tone}>{e.severity}</Status></td>
                      <td className="td whitespace-nowrap text-soft">{e.room ?? <span className="text-muted">—</span>}</td>
                      <td className="td whitespace-nowrap">
                        {e.agent ? <span className="num text-xs text-soft">{e.agent}</span> : <span className="text-xs text-muted">{e.details.source ?? '—'}</span>}
                      </td>
                      <td className={`td ${rejected ? 'text-warn' : 'text-soft'}`}>{e.description}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  )
}
