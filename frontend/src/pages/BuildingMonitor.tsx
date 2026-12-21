import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { EventRow, Occupancy, DeviceIcon, tempTone } from '../components/parts'
import { Empty, ErrorBox, PageHeader, Panel, Spinner, Status, Toggle } from '../components/ui'
import { deviceLabel, temp, watts } from '../format'
import { useStore } from '../store'
import type { PowerDecision, Room } from '../types'

// Floor-plan cells: wider main room, two smaller rooms below/beside it.
const TILE_SPAN = [
  'col-span-1 sm:col-span-5 sm:row-span-2',
  'col-span-1 sm:col-span-7 sm:row-span-3',
  'col-span-1 sm:col-span-5 sm:row-span-2',
  'col-span-1 sm:col-span-4 sm:row-span-2',
]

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
      <PageHeader title="Building monitor" meta={`${building.rooms.length} rooms · ${building.active_devices} devices on`} />

      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_352px]">
        <div className="min-w-0 space-y-3">
          <Panel title="Floor plan" meta="Select a room to inspect" pad>
            <div className="blueprint-grid rounded border border-line p-3">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 sm:auto-rows-[minmax(104px,1fr)]">
                {building.rooms.map((r, i) => {
                  const active = r.name === room.name
                  const ra = agents.find(a => a.room === r.name)
                  const warmRoom = r.temperature > r.target_temperature + 2
                  const roomTint = active
                    ? 'border-accent bg-panel ring-2 ring-accent/25 shadow-card-hover'
                    : warmRoom
                      ? 'border-amber/35 bg-panel hover:-translate-y-0.5 hover:border-amber/60 hover:shadow-card-hover'
                      : r.occupancy
                        ? 'border-accent/30 bg-panel hover:-translate-y-0.5 hover:border-accent/60 hover:shadow-card-hover'
                        : 'border-line bg-panel/90 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-card-hover'
                  return (
                    <button type="button" key={r.name} onClick={() => setParams({ room: r.name })}
                      className={`flex h-full flex-col justify-between rounded border p-3.5 text-left transition-all duration-200 ${TILE_SPAN[i % TILE_SPAN.length]} ${roomTint}`}>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-semibold text-fg">{r.name}</span>
                        <Occupancy occupied={r.occupancy} />
                      </div>
                      <div className="mt-3">
                        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                          <span className={`num text-xl font-semibold leading-6 ${tempTone(r.temperature, r.target_temperature)}`}>{temp(r.temperature)}</span>
                          <span className="text-2xs text-muted">target <span className="num text-soft">{r.target_temperature.toFixed(1)}°C</span></span>
                          <span className="num text-sm font-medium text-fg">{watts(r.power_w)}</span>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 border-t border-line/70 pt-2">
                          {r.devices.map(d => (
                            <span key={d.device} className={`inline-flex items-center gap-1.5 text-2xs transition-colors duration-150 ${d.on ? 'font-medium text-fg' : 'text-faint'}`}>
                              <DeviceIcon device={d.device} on={d.on} className="h-3.5 w-3.5" />
                              {deviceLabel(d.device)} {d.on ? `${d.watts} W` : 'off'}
                            </span>
                          ))}
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2 text-2xs text-muted">
                          <span className="num truncate">{ra?.agent_id ?? 'no agent'}</span>
                          {ra && <Status tone={ra.worker_status === 'running' ? 'ok' : ra.worker_status === 'error' ? 'crit' : 'warn'}>{ra.worker_status}</Status>}
                        </div>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>
          </Panel>

          <Panel title={`Recent activity — ${room.name}`} meta={`${roomEvents.length} shown`}>
            {roomEvents.length === 0 ? <Empty title="No events for this room yet" /> : (
              <ul className="divide-y divide-line/60 px-3 py-1">{roomEvents.map(e => <EventRow key={e.id} e={e} />)}</ul>
            )}
          </Panel>
        </div>

        <div className="min-w-0 space-y-3">
          <Panel title={room.name} meta="Room readings">
            <div className="p-3">
              <dl className="grid grid-cols-2 gap-x-5 gap-y-3">
                <div>
                  <dt className="text-2xs text-muted">Temperature</dt>
                  <dd className={`num mt-0.5 text-xl leading-6 ${tempTone(room.temperature, room.target_temperature)}`}>{temp(room.temperature)}</dd>
                </div>
                <div>
                  <dt className="text-2xs text-muted">Target</dt>
                  <dd className="num mt-0.5 text-xl leading-6 text-fg">{room.target_temperature.toFixed(1)}°C</dd>
                </div>
                <div>
                  <dt className="text-2xs text-muted">Room draw</dt>
                  <dd className="num mt-0.5 text-xl leading-6 text-fg">{watts(room.power_w)}</dd>
                </div>
                <div>
                  <dt className="text-2xs text-muted">Occupancy</dt>
                  <dd className="mt-1.5"><Occupancy occupied={room.occupancy} /></dd>
                </div>
              </dl>

              <div className="mt-4 border-t border-line pt-3">
                <div className="mb-1 text-xs font-medium text-soft">Manual device control</div>
                <ul className="divide-y divide-line/60 border-y border-line">
                  {room.devices.map(d => {
                    const hold = holdFor(d.device)
                    return (
                      <li key={d.device} className="flex items-center justify-between gap-3 py-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-sm font-medium text-fg">
                            <DeviceIcon device={d.device} on={d.on} className="h-4 w-4 shrink-0" />
                            <span>{deviceLabel(d.device)}</span>
                            {hold && <span className="rounded-full bg-raised px-2 py-0.5 text-2xs font-normal text-muted">held {Math.ceil(hold.remaining_s)} s</span>}
                          </div>
                          <div className="num pl-6 text-2xs text-muted">{d.on ? `On · ${d.watts} W` : 'Off · 0 W'}</div>
                        </div>
                        <Toggle on={d.on} disabled={busy === `${room.name}/${d.device}`} onChange={v => command(room, d.device, v)} label={`${deviceLabel(d.device)} power`} />
                      </li>
                    )
                  })}
                </ul>
                <p className="mt-2 text-2xs leading-[17px] text-muted">Manual changes are protected from the room agent for a short hold period. Turning a device on can be rejected when the power budget is exhausted.</p>
              </div>

              <div className="mt-4">
                <div className="mb-1.5 text-xs font-medium text-soft">Sensor overrides</div>
                <div className="flex flex-wrap gap-1.5">
                  <button className="btn btn-sm" onClick={() => override({ temperature: Math.min(45, room.temperature + 6) })}>Heat spike +6°C</button>
                  <button className="btn btn-sm" onClick={() => override({ temperature: room.target_temperature - 1 })}>Cool to target</button>
                  <button className="btn btn-sm" onClick={() => override({ occupancy: !room.occupancy })}>{room.occupancy ? 'Mark empty' : 'Mark occupied'}</button>
                </div>
                <p className="mt-1.5 text-2xs text-faint">Writes the sensor reading directly; no device is switched.</p>
              </div>
            </div>
          </Panel>

          <Panel title="Room agent" meta={agent?.agent_id}>
            {agent ? (
              <div className="space-y-2.5 p-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-muted">Worker</span>
                  <Status tone={agent.worker_status === 'running' ? 'ok' : agent.worker_status === 'error' ? 'crit' : 'warn'}>{agent.worker_status}</Status>
                </div>
                <div>
                  <div className="text-2xs text-muted">Observation</div>
                  <div className="mt-0.5 text-soft">{agent.latest_observation}</div>
                </div>
                <div>
                  <div className="text-2xs text-muted">Decision</div>
                  <div className="mt-0.5 text-soft">{agent.latest_decision}</div>
                </div>
                <div>
                  <div className="text-2xs text-muted">Last action</div>
                  <div className="mt-0.5 text-soft">{agent.last_action}</div>
                </div>
              </div>
            ) : <div className="p-3 text-sm text-muted">No agent</div>}
          </Panel>
        </div>
      </div>
    </>
  )
}
