import { useState } from 'react'
import { api } from '../api'
import { Empty, ErrorBox, PageHeader, Panel, Spinner, Status } from '../components/ui'
import type { Tone } from '../components/ui'
import { clock } from '../format'
import { useStore } from '../store'
import type { Agent } from '../types'

const workerTone = (s: Agent['worker_status']): Tone => (s === 'running' ? 'ok' : s === 'error' ? 'crit' : 'warn')
const phaseTone = (p: string): Tone => (p === 'idle' ? 'neutral' : p === 'error' ? 'crit' : 'accent')
const kindStyle = { info: 'text-muted', ok: 'text-ok', warn: 'text-warn', error: 'text-crit' } as const

function AgentDetail({ a }: { a: Agent }) {
  return (
    <Panel title={a.agent_id} meta={a.room} actions={<Status tone={workerTone(a.worker_status)}>{a.worker_status}</Status>} className="overflow-hidden">
      <div className="grid grid-cols-3 divide-x divide-line border-b border-line">
        <div className="px-3 py-2">
          <div className="text-2xs text-muted">Approved</div>
          <div className="num mt-0.5 text-lg leading-6 text-fg">{a.successful_requests}</div>
        </div>
        <div className="px-3 py-2">
          <div className="text-2xs text-muted">Rejected</div>
          <div className={`num mt-0.5 text-lg leading-6 ${a.rejected_requests > 0 ? 'text-warn' : 'text-fg'}`}>{a.rejected_requests}</div>
        </div>
        <div className="px-3 py-2">
          <div className="text-2xs text-muted">Cycles</div>
          <div className="num mt-0.5 text-lg leading-6 text-fg">{a.cycles}</div>
        </div>
      </div>

      <div className="space-y-3 p-3 text-sm">
        <div className="flex items-center justify-between gap-3 text-xs">
          <span className="text-muted">Phase</span>
          <span className="text-soft">{a.phase}</span>
        </div>
        <div>
          <div className="text-2xs text-muted">Latest observation</div>
          <div className="mt-0.5 text-soft">{a.latest_observation}</div>
        </div>
        <div>
          <div className="text-2xs text-muted">Latest decision</div>
          <div className="mt-0.5 text-soft">{a.latest_decision}</div>
        </div>
        {a.matched_rules.length > 0 && (
          <div>
            <div className="text-2xs text-muted">Matched rules</div>
            <div className="mt-0.5 flex flex-wrap gap-x-3 font-mono text-2xs text-accent">
              {a.matched_rules.map(r => <span key={r}>{r}</span>)}
            </div>
          </div>
        )}
        <div>
          <div className="text-2xs text-muted">Last action</div>
          <div className="mt-0.5 text-soft">
            {a.last_action}
            {a.last_action_at && <span className="num ml-2 text-2xs text-muted">{clock(a.last_action_at)}</span>}
          </div>
        </div>

        <div>
          <div className="text-2xs text-muted">Current cycle</div>
          <ol className="mt-1 space-y-1 border-l border-line pl-3 text-xs">
            {a.steps.length === 0 ? <li className="text-muted">Waiting for the first cycle…</li> : a.steps.map((s, i) => (
              <li key={i} className={`${/rejected/.test(s) ? 'text-warn' : /approved/.test(s) ? 'text-ok' : 'text-soft'}`}>{s}</li>
            ))}
          </ol>
        </div>

        <div>
          <div className="text-2xs text-muted">Recent activity</div>
          {a.recent_activity.length === 0 ? <div className="mt-1 text-xs text-muted">Nothing yet</div> : (
            <ul className="mt-1 max-h-40 space-y-1 overflow-y-auto pr-1 text-xs">
              {a.recent_activity.map((r, i) => (
                <li key={`${r.t}-${i}`} className="flex gap-2">
                  <span className="num shrink-0 text-muted">{clock(r.t)}</span>
                  <span className={kindStyle[r.kind]}>{r.text}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Panel>
  )
}

export default function Agents() {
  const { loaded, error, agents, refresh, toast } = useStore()
  const [busy, setBusy] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  if (error && !loaded) return <ErrorBox message={error} onRetry={refresh} />
  if (!loaded) return <Spinner />

  const run = async () => {
    setBusy(true)
    try {
      const r = await api<{ approved: number; rejected: number; total_w: number; limit_w: number; limit_respected: boolean }>('/api/scenarios/contention', { method: 'POST' })
      toast(r.limit_respected ? 'ok' : 'error', `${r.approved} approved, ${r.rejected} rejected — ${Math.round(r.total_w)}/${Math.round(r.limit_w)} W, limit ${r.limit_respected ? 'respected' : 'VIOLATED'}`)
    } catch (e) { toast('error', (e as Error).message) } finally { setBusy(false) }
  }

  const selected = agents.find(a => a.agent_id === selectedId) ?? agents[0]
  const running = agents.filter(a => a.worker_status === 'running').length

  return (
    <>
      <PageHeader title="Agent control" meta={agents.length ? `${running} of ${agents.length} running` : undefined}
        actions={<button className="btn btn-primary" disabled={busy} onClick={run} title="All agents request every device at the same instant">Run contention scenario</button>} />

      {agents.length === 0 || !selected ? <Panel><Empty title="No agents" /></Panel> : (
        <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,404px)]">
          <Panel title="Agents" meta="One worker per room" className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px]">
                <thead>
                  <tr>
                    <th className="th">Agent</th>
                    <th className="th">Room</th>
                    <th className="th">Worker</th>
                    <th className="th">Phase</th>
                    <th className="th text-right">Approved</th>
                    <th className="th text-right">Rejected</th>
                    <th className="th text-right">Cycles</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {agents.map(a => {
                    const active = a.agent_id === selected.agent_id
                    return (
                      <tr key={a.agent_id} onClick={() => setSelectedId(a.agent_id)} aria-selected={active}
                        className={`cursor-pointer transition-colors duration-150 ${active ? 'bg-accent/10' : 'hover:bg-raised/50'}`}>
                        <td className={`td num whitespace-nowrap text-xs font-medium ${active ? 'border-l-[3px] border-accent pl-[9px] text-accent' : 'border-l-[3px] border-transparent text-soft'}`}>{a.agent_id}</td>
                        <td className="td text-soft">{a.room}</td>
                        <td className="td"><Status tone={workerTone(a.worker_status)}>{a.worker_status}</Status></td>
                        <td className="td"><Status tone={phaseTone(a.phase)} marker={false}>{a.phase}</Status></td>
                        <td className="td num text-right text-soft">{a.successful_requests}</td>
                        <td className={`td num text-right ${a.rejected_requests > 0 ? 'text-warn' : 'text-muted'}`}>{a.rejected_requests}</td>
                        <td className="td num text-right text-soft">{a.cycles}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Panel>
          <AgentDetail a={selected} />
        </div>
      )}
    </>
  )
}
