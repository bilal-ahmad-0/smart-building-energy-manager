import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Link } from 'react-router-dom'
import { DeviceIcon, EventRow, Occupancy, tempTone } from '../components/parts'
import { Empty, ErrorBox, Figure, PageHeader, Panel, Progress, Spinner, StatStrip, Status, chartTooltip } from '../components/ui'
import type { Tone } from '../components/ui'
import { DEVICE_COLORS, ROOM_COLORS, clock, deviceLabel, levelColor, temp, watts } from '../format'
import { C } from '../lib/theme'
import { useStore } from '../store'

export default function Overview() {
  const { loaded, error, building, history, events, agents, settings, health, refresh } = useStore()
  if (error && !loaded) return <ErrorBox message={error} onRetry={refresh} />
  if (!loaded || !building) return <Spinner label="Connecting to the building…" />
  const util = building.utilization * 100
  const warn = settings?.warning_threshold_pct ?? 80, crit = settings?.critical_threshold_pct ?? 95
  const color = levelColor(util, warn, crit)
  const utilTone: Tone | undefined = util >= crit ? 'crit' : util >= warn ? 'warn' : undefined
  const chart = history.map(s => ({ t: s.t, total: s.total_w, limit: s.limit_w }))
  const activeAgents = agents.filter(a => a.worker_status === 'running').length
  const byRoom = building.rooms.map(r => ({ name: r.name, watts: r.power_w }))
  const byDevice = Object.entries(building.power_by_device).map(([k, v]) => ({ name: deviceLabel(k), key: k, watts: v }))
  const nothingOn = byDevice.every(d => d.watts === 0)
  const maxDevice = Math.max(...byDevice.map(d => d.watts), 1)
  const tickProps = { fill: C.muted, fontSize: 11, fontFamily: '"IBM Plex Mono", monospace' }
  // Round the chart top to a readable step so the limit stays visible and ticks are round numbers.
  const chartPeak = Math.max(building.limit_w, ...chart.map(c => c.total), 1)
  const yStep = chartPeak > 4000 ? 2000 : chartPeak > 2000 ? 1000 : 500
  const yTop = Math.ceil((chartPeak * 1.1) / yStep) * yStep
  const yTicks = Array.from({ length: Math.round(yTop / yStep) + 1 }, (_, i) => i * yStep)

  return (
    <>
      <PageHeader title="Overview" meta={`Last sample ${clock(building.timestamp)}`} />

      <StatStrip>
        <Figure label="Consumption" value={watts(building.total_w)} tone={utilTone} />
        <Figure label="Power limit" value={watts(building.limit_w)} />
        <Figure label="Available" value={watts(building.available_w)} />
        <Figure label="Budget utilisation" value={`${util.toFixed(0)}%`} tone={utilTone}>
          <div className="mt-1.5"><Progress value={util} color={color} /></div>
        </Figure>
        <Figure label="Rooms occupied" value={`${building.occupied_rooms} / ${building.rooms.length}`} />
        <Figure label="Devices on" value={`${building.active_devices} / ${building.rooms.length * 3}`} />
        <Figure label="Agents running" value={`${activeAgents} / ${agents.length}`} />
        <Figure label="System health" value={health ? 'Healthy' : 'Fault'} tone={health ? (util >= crit ? 'crit' : util >= warn ? 'warn' : 'ok') : 'crit'} />
      </StatStrip>

      <div className="mt-3 grid gap-3 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Panel title="Live power consumption" meta="Building total, W"
          actions={<Status tone={util >= crit ? 'crit' : util >= warn ? 'warn' : 'ok'}>{util.toFixed(0)}% of limit</Status>}>
          {chart.length < 2 ? (
            <div className="flex h-[320px] items-center justify-center"><Empty title="Waiting for telemetry" hint="Start the simulation to see live data." /></div>
          ) : (
            <div className="h-[320px] px-1.5 pb-2 pt-3">
              <ResponsiveContainer>
                <LineChart data={chart} margin={{ left: 4, right: 30, top: 6, bottom: 0 }}>
                  <CartesianGrid stroke={C.grid} vertical={false} />
                  <XAxis dataKey="t" tickFormatter={clock} tick={tickProps} tickLine={false} axisLine={{ stroke: C.line }} minTickGap={52} />
                  <YAxis tick={tickProps} tickLine={false} axisLine={false} width={62} domain={[0, yTop]} ticks={yTicks}
                    tickFormatter={(v: number) => `${v} W`} />
                  <Tooltip {...chartTooltip} labelFormatter={(v: number) => clock(v)} formatter={(v: number) => [`${Math.round(v)} W`, 'Consumption']} />
                  <ReferenceLine y={building.limit_w} stroke={C.crit} strokeDasharray="4 4" strokeWidth={1}
                    label={{ value: `Limit ${Math.round(building.limit_w)} W`, fill: C.crit, fontSize: 11, position: 'insideTopRight' }} />
                  <Line type="monotone" dataKey="total" name="Consumption" stroke={C.accent} strokeWidth={2} dot={false}
                    activeDot={{ r: 3.5, strokeWidth: 2, stroke: C.surface, fill: C.accent }} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>

        <Panel title="Live activity" meta="Newest first" actions={<Link to="/events" className="link text-xs">All events</Link>}>
          {events.length === 0 ? (
            <div className="flex h-[320px] items-center justify-center"><Empty title="No events yet" /></div>
          ) : (
            <ul className="h-[320px] divide-y divide-line/60 overflow-y-auto px-3 py-1">
              {events.slice(0, 14).map(e => <EventRow key={e.id} e={e} />)}
            </ul>
          )}
        </Panel>
      </div>

      <div className="mb-1.5 mt-4 flex items-baseline justify-between">
        <h2 className="text-sm font-medium text-fg">Rooms</h2>
        <span className="text-2xs text-muted">{building.rooms.length} rooms</span>
      </div>
      <div className="overflow-x-auto rounded border border-line bg-panel shadow-card">
        <table className="w-full min-w-[760px]">
          <thead>
            <tr>
              <th className="th">Room</th>
              <th className="th">Occupancy</th>
              <th className="th text-right">Temperature</th>
              <th className="th text-right">Target</th>
              <th className="th text-right">Draw</th>
              <th className="th">Devices</th>
              <th className="th">Agent</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/60">
            {building.rooms.map(r => {
              const agent = agents.find(a => a.room === r.name)
              return (
                <tr key={r.name} className="transition-colors duration-150 hover:bg-raised/45">
                  <td className="td"><Link to={`/building?room=${encodeURIComponent(r.name)}`} className="link font-medium">{r.name}</Link></td>
                  <td className="td"><Occupancy occupied={r.occupancy} /></td>
                  <td className={`td num text-right ${tempTone(r.temperature, r.target_temperature)}`}>{temp(r.temperature)}</td>
                  <td className="td num text-right text-muted">{r.target_temperature.toFixed(1)}°C</td>
                  <td className="td num text-right font-medium text-fg">{watts(r.power_w)}</td>
                  <td className="td">
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                      {r.devices.map(d => (
                        <span key={d.device} className={`inline-flex items-center gap-1.5 ${d.on ? 'font-medium text-fg' : 'text-faint'}`}>
                          <DeviceIcon device={d.device} on={d.on} className="h-3.5 w-3.5" />
                          {deviceLabel(d.device)}{d.on ? ` on, ${d.watts} W` : ' off'}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="td">
                    {agent
                      ? <Status tone={agent.worker_status === 'running' ? 'ok' : agent.worker_status === 'error' ? 'crit' : 'warn'}>{agent.worker_status}</Status>
                      : <span className="text-muted">—</span>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel title="Consumption by room" meta="Current draw, W">
          <div className="h-[184px] px-1 pb-1 pt-3">
            <ResponsiveContainer>
              <BarChart data={byRoom} layout="vertical" margin={{ left: 4, right: 16, top: 0, bottom: 0 }}>
                <CartesianGrid stroke={C.grid} horizontal={false} />
                <XAxis type="number" tick={tickProps} tickLine={false} axisLine={{ stroke: C.line }} unit=" W" />
                <YAxis type="category" dataKey="name" width={92} tick={{ fill: C.soft, fontSize: 12 }} tickLine={false} axisLine={false} />
                <Tooltip {...chartTooltip} formatter={(v: number) => [`${Math.round(v)} W`, 'Draw']} cursor={{ fill: C.raised, fillOpacity: 0.6 }} />
                <Bar dataKey="watts" name="Draw" barSize={14} radius={[0, 6, 6, 0]} animationDuration={450}>
                  {byRoom.map((_, i) => <Cell key={i} fill={ROOM_COLORS[i % ROOM_COLORS.length]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Consumption by device type" meta="Current draw, W" pad>
          {nothingOn ? <div className="flex h-[160px] items-center justify-center"><Empty title="All devices are off" /></div> : (
            <ul className="divide-y divide-line/60">
              {byDevice.map(d => (
                <li key={d.key} className="flex items-center gap-3 py-2.5 first:pt-0.5 last:pb-0.5">
                  <span className="flex w-16 shrink-0 items-center gap-1.5 text-xs font-medium text-soft">
                    <DeviceIcon device={d.key} on={d.watts > 0} className="h-3.5 w-3.5" />
                    {d.name}
                  </span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-raised">
                    <div className="h-full rounded-full transition-[width] duration-500 ease-out" style={{ width: `${(d.watts / maxDevice) * 100}%`, background: DEVICE_COLORS[d.key] }} />
                  </div>
                  <span className="num w-16 shrink-0 text-right text-xs font-medium text-fg">{watts(d.watts)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  )
}
