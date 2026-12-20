import { Filter, Inbox } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../api'
import { categoryLabel, sevStyle } from '../components/parts'
import { Badge, Card, Empty, ErrorBox, PageHeader, Spinner } from '../components/ui'
import { clock } from '../format'
import { useStore } from '../store'
import type { EventItem } from '../types'

const CATEGORIES = ['device_on', 'device_off', 'request_rejected', 'warning', 'occupancy', 'rules', 'config', 'simulation', 'scenario', 'system']
const SEVERITIES = ['info', 'success', 'warning', 'critical']

export default function Events() {
  const { events, building, agents } = useStore()
  const [f, setF] = useState({ room: '', category: '', severity: '', agent: '' })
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

  const sel = (key: keyof typeof f, label: string, opts: string[], fmt: (s: string) => string = s => s) => (
    <label className="min-w-[150px] flex-1"><span className="label">{label}</span>
      <select className="input" value={f[key]} onChange={e => setF({ ...f, [key]: e.target.value })}>
        <option value="">All</option>{opts.map(o => <option key={o} value={o}>{fmt(o)}</option>)}
      </select></label>
  )
  if (error && !rows) return <ErrorBox message={error} />
  if (!rows) return <Spinner />
  const active = Object.values(f).some(Boolean)

  return (
    <>
      <PageHeader title="Event Center" description="Chronological stream of everything that happened: activations, rejections, warnings, rule changes."
        actions={<Badge tone="neutral">{rows.length} event(s)</Badge>} />
      <Card className="mb-4">
        <div className="flex flex-wrap items-end gap-3">
          <Filter className="mb-2 h-4 w-4 text-muted" />
          {sel('room', 'Room', building?.rooms.map(r => r.name) ?? [])}
          {sel('category', 'Event type', CATEGORIES, categoryLabel)}
          {sel('severity', 'Severity', SEVERITIES, s => s[0].toUpperCase() + s.slice(1))}
          {sel('agent', 'Agent', agents.map(a => a.agent_id))}
          {active && <button className="btn" onClick={() => setF({ room: '', category: '', severity: '', agent: '' })}>Clear</button>}
        </div>
      </Card>
      <Card pad={false}>
        {rows.length === 0 ? <Empty icon={<Inbox className="h-8 w-8" />} title="No events match" hint={active ? 'Try clearing a filter.' : 'Events appear as the system runs.'} /> : (
          <div className="max-h-[70vh] overflow-auto">
            <table className="w-full min-w-[800px]">
              <thead className="sticky top-0 bg-panel"><tr className="border-b border-line"><th className="th">Time</th><th className="th">Type</th><th className="th">Severity</th><th className="th">Room</th><th className="th">Agent</th><th className="th">Description</th></tr></thead>
              <tbody className="divide-y divide-line/50">
                {rows.map(e => {
                  const s = sevStyle(e.severity)
                  const rejected = e.status === 'rejected'
                  return (
                    <tr key={e.id} className={`${rejected ? 'bg-warn/5' : e.severity === 'critical' ? 'bg-crit/10' : e.severity === 'warning' ? 'bg-warn/[0.03]' : ''} hover:bg-raised/50`}>
                      <td className="td whitespace-nowrap font-mono text-xs text-muted">{clock(e.timestamp)}</td>
                      <td className="td"><Badge tone={rejected ? 'warn' : s.tone}>{categoryLabel(e.category)}</Badge></td>
                      <td className="td"><Badge tone={s.tone} dot>{e.severity}</Badge></td>
                      <td className="td whitespace-nowrap">{e.room ?? <span className="text-muted">—</span>}</td>
                      <td className="td whitespace-nowrap font-mono text-xs">{e.agent ?? <span className="text-muted">{e.details.source ?? '—'}</span>}</td>
                      <td className={`td ${rejected ? 'text-warn' : ''}`}>{e.description}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}
