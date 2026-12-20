import { Flame, Thermometer, UserCheck, UserX } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { DEVICE_ICON, EventRow, Occupancy, tempTone } from '../components/parts'
import { Badge, Card, ErrorBox, PageHeader, Spinner, Toggle } from '../components/ui'
import { deviceLabel, temp, watts } from '../format'
import { useStore } from '../store'
import type { PowerDecision, Room } from '../types'

const LAYOUT = ['col-span-1', 'col-span-1', 'col-span-2 md:col-span-1']

export default function BuildingMonitor() {
  const { loaded, error, building, agents, events, holds, refresh, toast } = useStore()
  const [params, setParams] = useSearchParams()
  const [busy, setBusy] = useState<string | null>(null)
  if (error && !loaded) return <ErrorBox message={error} onRetry={refresh} />
  if (!loaded || !building) return <Spinner />

  const selectedName = params.get('room') ?? building.rooms[0]?.name
  const room = building.rooms.find(r => r.name === selectedName) ?? building.rooms[0]
  const agent = agents.find(a => a.room === room.name)
  const roomEvents = events.filter(e => e.room === room.name).slice(0, 12)
  const holdFor = (device: string) => holds.find(h => h.room === room.name && h.device === device)

  const command = async (r: Room, device: string, on: boolean) => {
    const key = `${r.name}/${device}`
    setBusy(key)
    try {
      const d = await api<PowerDecision>(`/api/rooms/${encodeURIComponent(r.name)}/devices/${device}`, { method: 'POST', json: { on } })
      toast(d.approved ? 'ok' : 'warn', d.reason)
    } catch (e) { toast('error', (e as Error).message) } finally { setBusy(null) }
  }
  const override = async (body: { temperature?: number; occupancy?: boolean }) => {
    try { await api(`/api/rooms/${encodeURIComponent(room.name)}/environment`, { method: 'POST', json: body }); toast('ok', 'Sensor reading overridden') }
    catch (e) { toast('error', (e as Error).message) }
  }

  return (
    <>
      <PageHeader title="Building Monitor" description="Floor plan with live room readings. Manual controls go through the central power controller and can be rejected." />
      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2" title="Floor plan" subtitle="Select a room to inspect it" pad>
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-dashed border-line bg-bg/60 p-3">
            {building.rooms.map((r, i) => {
              const active = r.name === room.name
              return (
                <button key={r.name} onClick={() => setParams({ room: r.name })}
                  className={`${LAYOUT[i % 3]} rounded-lg border p-4 text-left transition-all ${active ? 'border-accent/60 bg-accent/5 ring-1 ring-accent/30' : 'border-line bg-panel hover:border-accent/30'} ${r.occupancy ? '' : 'opacity-90'}`}>
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-white">{r.name}</span>
                    <Occupancy occupied={r.occupancy} />
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-xs text-muted">
                    <div><div className={`text-xl font-semibold tabular-nums ${tempTone(r.temperature, r.target_temperature)}`}>{temp(r.temperature)}</div>temperature</div>
                    <div><div className="text-xl font-semibold tabular-nums text-soft">{r.target_temperature}°C</div>target</div>
                    <div><div className="text-xl font-semibold tabular-nums text-white">{watts(r.power_w)}</div>draw</div>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {r.devices.map(d => {
                      const Icon = DEVICE_ICON[d.device]
                      return (
                        <div key={d.device} className={`flex flex-col items-center gap-1 rounded-md border py-2 text-[11px] transition-colors ${d.on ? (d.device === 'ac' ? 'border-accent/50 bg-accent/15 text-accent' : d.device === 'fan' ? 'border-violet-400/50 bg-violet-400/15 text-violet-300' : 'border-warn/50 bg-warn/15 text-warn') : 'border-line bg-bg text-muted/50'}`}>
                          <Icon className="h-4 w-4" />{deviceLabel(d.device)}<span className="font-mono">{d.on ? `${d.watts} W` : 'off'}</span>
                        </div>
                      )
                    })}
                  </div>
                  <div className="mt-3 flex items-center justify-between text-[11px] text-muted">
                    <span>{agents.find(a => a.room === r.name)?.agent_id ?? 'agent'}</span>
                    <Badge tone={agents.find(a => a.room === r.name)?.worker_status === 'running' ? 'ok' : 'warn'} dot>{agents.find(a => a.room === r.name)?.worker_status ?? '—'}</Badge>
                  </div>
                </button>
              )
            })}
          </div>
        </Card>

        <div className="space-y-4">
          <Card title={`${room.name} — details`} subtitle="Current readings and manual control">
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div><dt className="label">Temperature</dt><dd className={`text-lg font-semibold ${tempTone(room.temperature, room.target_temperature)}`}>{temp(room.temperature)}</dd></div>
              <div><dt className="label">Target</dt><dd className="text-lg font-semibold text-white">{room.target_temperature}°C</dd></div>
              <div><dt className="label">Occupancy</dt><dd><Occupancy occupied={room.occupancy} /></dd></div>
              <div><dt className="label">Room draw</dt><dd className="text-lg font-semibold text-white">{watts(room.power_w)}</dd></div>
            </dl>

            <div className="label mt-4">Manual device control</div>
            <ul className="space-y-2">
              {room.devices.map(d => {
                const Icon = DEVICE_ICON[d.device]
                const hold = holdFor(d.device)
                return (
                  <li key={d.device} className="flex items-center justify-between rounded-lg border border-line bg-bg/60 px-3 py-2">
                    <span className="flex items-center gap-2 text-sm"><Icon className="h-4 w-4 text-muted" />{deviceLabel(d.device)}
                      {hold && <Badge tone="info">held {Math.ceil(hold.remaining_s)}s</Badge>}
                    </span>
                    <span className="flex items-center gap-3">
                      <span className="font-mono text-xs text-muted">{d.on ? `${d.watts} W` : '0 W'}</span>
                      <Toggle on={d.on} disabled={busy === `${room.name}/${d.device}`} onChange={v => command(room, d.device, v)} label={`${deviceLabel(d.device)} power`} />
                    </span>
                  </li>
                )
              })}
            </ul>
            <p className="mt-2 text-xs text-muted">Manual changes are protected from the room agent for a short hold period (see Settings). Turning ON can be rejected when the power budget is exhausted.</p>

            <div className="label mt-4">Sensor overrides (demo)</div>
            <div className="flex flex-wrap gap-2">
              <button className="btn" onClick={() => override({ temperature: Math.min(45, room.temperature + 6) })}><Flame className="h-3.5 w-3.5" /> Heat spike +6°C</button>
              <button className="btn" onClick={() => override({ temperature: room.target_temperature - 1 })}><Thermometer className="h-3.5 w-3.5" /> Cool to target</button>
              <button className="btn" onClick={() => override({ occupancy: !room.occupancy })}>{room.occupancy ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />} {room.occupancy ? 'Mark empty' : 'Mark occupied'}</button>
            </div>
          </Card>

          <Card title="Room agent" subtitle={agent?.agent_id}>
            {agent ? (
              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between"><span className="text-muted">Status</span><Badge tone={agent.worker_status === 'running' ? 'ok' : 'warn'} dot>{agent.worker_status}</Badge></div>
                <div><span className="text-muted">Observation: </span>{agent.latest_observation}</div>
                <div><span className="text-muted">Decision: </span>{agent.latest_decision}</div>
                <div><span className="text-muted">Last action: </span>{agent.last_action}</div>
              </div>
            ) : <span className="text-sm text-muted">No agent</span>}
          </Card>
        </div>
      </div>

      <Card className="mt-4" title={`Recent activity — ${room.name}`}>
        {roomEvents.length === 0 ? <p className="text-sm text-muted">No events for this room yet.</p> : <ul className="divide-y divide-line/60">{roomEvents.map(e => <EventRow key={e.id} e={e} />)}</ul>}
      </Card>
    </>
  )
}
