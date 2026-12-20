import { Bot, CheckCircle2, Eye, ListChecks, Swords, XCircle, Zap } from 'lucide-react'
import { useState } from 'react'
import { api } from '../api'
import { Badge, Empty, ErrorBox, PageHeader, Spinner } from '../components/ui'
import { clock } from '../format'
import { useStore } from '../store'
import type { Agent } from '../types'

const phaseTone = (p: string) => (p === 'idle' ? 'neutral' : p === 'error' ? 'crit' : 'info') as 'neutral' | 'crit' | 'info'
const kindStyle = { info: 'text-muted', ok: 'text-ok', warn: 'text-warn', error: 'text-crit' } as const

function AgentCard({ a }: { a: Agent }) {
  const tone = a.worker_status === 'running' ? 'ok' : a.worker_status === 'error' ? 'crit' : 'warn'
  return (
    <section className="card flex flex-col">
      <header className="flex items-start justify-between border-b border-line px-4 py-3">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-white"><Bot className="h-4 w-4 text-accent" />{a.agent_id}</div>
          <div className="text-xs text-muted">Assigned room: <span className="text-soft">{a.room}</span></div>
        </div>
        <div className="flex flex-col items-end gap-1">
          <Badge tone={tone} dot>worker {a.worker_status}</Badge>
          <Badge tone={phaseTone(a.phase)}>{a.phase}</Badge>
        </div>
      </header>
      <div className="grid grid-cols-3 divide-x divide-line border-b border-line text-center">
        <div className="py-2"><div className="flex items-center justify-center gap-1 text-lg font-semibold text-ok"><CheckCircle2 className="h-4 w-4" />{a.successful_requests}</div><div className="text-[11px] text-muted">successful</div></div>
        <div className="py-2"><div className="flex items-center justify-center gap-1 text-lg font-semibold text-warn"><XCircle className="h-4 w-4" />{a.rejected_requests}</div><div className="text-[11px] text-muted">rejected</div></div>
        <div className="py-2"><div className="text-lg font-semibold text-white">{a.cycles}</div><div className="text-[11px] text-muted">cycles</div></div>
      </div>
      <div className="space-y-3 p-4 text-sm">
        <div><div className="label flex items-center gap-1"><Eye className="h-3 w-3" /> Latest observation</div>{a.latest_observation}</div>
        <div><div className="label flex items-center gap-1"><ListChecks className="h-3 w-3" /> Latest decision</div>{a.latest_decision}
          {a.matched_rules.length > 0 && <div className="mt-1 flex flex-wrap gap-1">{a.matched_rules.map(r => <Badge key={r} tone="info">{r}</Badge>)}</div>}
        </div>
        <div><div className="label flex items-center gap-1"><Zap className="h-3 w-3" /> Last action</div>{a.last_action}{a.last_action_at && <span className="ml-2 font-mono text-xs text-muted">{clock(a.last_action_at)}</span>}</div>
        <div>
          <div className="label">Current cycle</div>
          <ol className="space-y-1 border-l border-line pl-3 text-xs">
            {a.steps.length === 0 ? <li className="text-muted">Waiting for the first cycle…</li> : a.steps.map((s, i) => (
              <li key={i} className={`${/rejected/.test(s) ? 'text-warn' : /approved/.test(s) ? 'text-ok' : 'text-soft'}`}>{s}</li>
            ))}
          </ol>
        </div>
        <div>
          <div className="label">Recent activity</div>
          {a.recent_activity.length === 0 ? <div className="text-xs text-muted">Nothing yet</div> : (
            <ul className="max-h-40 space-y-1 overflow-y-auto pr-1 text-xs">
              {a.recent_activity.map((r, i) => (
                <li key={`${r.t}-${i}`} className="flex gap-2"><span className="shrink-0 font-mono text-muted">{clock(r.t)}</span><span className={kindStyle[r.kind]}>{r.text}</span></li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  )
}

export default function Agents() {
  const { loaded, error, agents, refresh, toast } = useStore()
  const [busy, setBusy] = useState(false)
  if (error && !loaded) return <ErrorBox message={error} onRetry={refresh} />
  if (!loaded) return <Spinner />
  const run = async () => {
    setBusy(true)
    try {
      const r = await api<{ approved: number; rejected: number; total_w: number; limit_w: number; limit_respected: boolean }>('/api/scenarios/contention', { method: 'POST' })
      toast(r.limit_respected ? 'ok' : 'error', `${r.approved} approved, ${r.rejected} rejected — ${Math.round(r.total_w)}/${Math.round(r.limit_w)} W, limit ${r.limit_respected ? 'respected' : 'VIOLATED'}`)
    } catch (e) { toast('error', (e as Error).message) } finally { setBusy(false) }
  }
  return (
    <>
      <PageHeader title="Agent Control Center" description="One autonomous worker per room: observe, evaluate the rules, request power, record the outcome."
        actions={<button className="btn btn-primary" disabled={busy} onClick={run} title="All agents request every device at the same instant"><Swords className="h-4 w-4" /> Run contention scenario</button>} />
      {agents.length === 0 ? <Empty title="No agents" /> : <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">{agents.map(a => <AgentCard key={a.agent_id} a={a} />)}</div>}
    </>
  )
}
