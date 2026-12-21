import { useEffect, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '../api'
import { DeviceIcon } from '../components/parts'
import { Empty, ErrorBox, Figure, PageHeader, Panel, Spinner, StatStrip, chartTooltip } from '../components/ui'
import { DEVICE_COLORS, ROOM_COLORS, clock, deviceLabel } from '../format'
import { C } from '../lib/theme'
import { useStore } from '../store'
import type { Analytics as A } from '../types'

const RANGES = [['5m', '5 min'], ['15m', '15 min'], ['1h', '1 hour'], ['all', 'All']] as const

export default function Analytics() {
  const { simulation } = useStore()
  const [range, setRange] = useState<string>('15m')
  const [data, setData] = useState<A | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    const load = async () => {
      try { const d = await api<A>(`/api/analytics?range=${range}`); if (alive) { setData(d); setError(null) } }
      catch (e) { if (alive) setError((e as Error).message) }
    }
    load()
    const t = setInterval(load, 4000)
    return () => { alive = false; clearInterval(t) }
  }, [range])

  if (error && !data) return <ErrorBox message={error} />
  if (!data) return <Spinner />

  const rooms = Object.keys(data.energy_wh.rooms)
  const series = data.series
  const roomEnergy = rooms.map((r, i) => ({ name: r, wh: data.energy_wh.rooms[r], fill: ROOM_COLORS[i % ROOM_COLORS.length] }))
  const deviceEnergy = Object.entries(data.energy_wh.devices).map(([k, v]) => ({ name: deviceLabel(k), key: k, wh: v }))
  const maxDeviceWh = Math.max(...deviceEnergy.map(d => d.wh), 1)
  const activ = Object.entries(data.activations.by_room).map(([room, d]) => ({ room, lights: d.lights ?? 0, fan: d.fan ?? 0, ac: d.ac ?? 0 }))
  const total = data.requests.approved + data.requests.rejected
  const flat = series.map(s => ({ t: s.t, total: s.total_w, limit: s.limit_w, util: s.utilization, ...Object.fromEntries(rooms.map(r => [r, s.rooms[r] ?? 0])), ...Object.fromEntries(rooms.map(r => [`occ_${r}`, s.occupancy[r] ?? 0])) }))
  const noData = data.samples === 0
  const limitW = series.length ? series[series.length - 1].limit_w : 0
  const tickProps = { fill: C.muted, fontSize: 11, fontFamily: '"IBM Plex Mono", monospace' }
  const legendStyle = { fontSize: 11, color: C.soft, paddingTop: 2 }
  const xAxis = <XAxis dataKey="t" tickFormatter={clock} tick={tickProps} tickLine={false} axisLine={{ stroke: C.line }} minTickGap={50} />
  const grid = <CartesianGrid stroke={C.grid} vertical={false} />

  return (
    <>
      <PageHeader title="Energy analytics"
        actions={
          <div className="inline-flex items-center rounded border border-line bg-panel p-0.5 shadow-card" role="group" aria-label="Time range">
            {RANGES.map(([k, l]) => (
              <button key={k} onClick={() => setRange(k)} aria-pressed={range === k}
                className={`h-7 rounded-sm px-2.5 text-xs font-medium transition-all duration-150 ${range === k ? 'bg-accent text-white shadow-sm' : 'text-muted hover:text-fg'}`}>{l}</button>
            ))}
          </div>
        } />

      {noData ? (
        <Panel><Empty title="No samples in this range" hint={simulation.state === 'stopped' ? 'Start the simulation to record data.' : 'Data appears after the first tick.'} /></Panel>
      ) : (
        <>
          <StatStrip>
            <Figure label="Energy used" value={`${(data.energy_wh.total / 1000).toFixed(2)} kWh`} hint={`${data.samples} samples`} />
            <Figure label="Peak power" value={`${Math.round(data.peak_w)} W`} />
            <Figure label="Average power" value={`${Math.round(data.average_w)} W`} />
            <Figure label="Requests approved" value={data.requests.approved} />
            <Figure label="Requests rejected" value={data.requests.rejected}
              hint={total ? `${Math.round(data.requests.rejected / total * 100)}% of activations` : undefined} />
          </StatStrip>

          <div className="mt-3">
            <Panel title="Historical power consumption" meta={`Per room, W · limit ${Math.round(limitW)} W`}>
              <div className="h-[260px] px-1.5 pb-2 pt-3">
                <ResponsiveContainer>
                  <LineChart data={flat} margin={{ left: 4, right: 30, top: 4 }}>
                    {grid}{xAxis}
                    <YAxis tick={tickProps} tickLine={false} axisLine={false} width={60} unit=" W" />
                    <Tooltip {...chartTooltip} labelFormatter={(v: number) => clock(v)} formatter={(v: number) => `${Math.round(v)} W`} />
                    <Legend wrapperStyle={legendStyle} iconType="plainline" iconSize={14} />
                    {limitW > 0 && <ReferenceLine y={limitW} stroke={C.crit} strokeDasharray="4 4" strokeWidth={1}
                      label={{ value: `Limit ${Math.round(limitW)} W`, fill: C.crit, fontSize: 11, position: 'insideTopRight' }} />}
                    {rooms.map((r, i) => <Line key={r} type="monotone" dataKey={r} name={r} stroke={ROOM_COLORS[i % ROOM_COLORS.length]} strokeWidth={1.5} dot={false} activeDot={{ r: 2.5, strokeWidth: 0 }} isAnimationActive={false} />)}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>

          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <Panel title="Power budget utilisation" meta="Percent of limit">
              <div className="h-[212px] px-1.5 pb-2 pt-3">
                <ResponsiveContainer>
                  <LineChart data={flat} margin={{ left: 4, right: 30, top: 4 }}>
                    {grid}{xAxis}
                    <YAxis tick={tickProps} tickLine={false} axisLine={false} width={42} unit="%" domain={[0, 100]} />
                    <Tooltip {...chartTooltip} labelFormatter={(v: number) => clock(v)} formatter={(v: number) => `${Math.round(v)}%`} />
                    <ReferenceLine y={95} stroke={C.crit} strokeDasharray="4 4" strokeWidth={1} label={{ value: 'Critical 95%', fill: C.crit, fontSize: 10, position: 'insideTopRight' }} />
                    <ReferenceLine y={80} stroke={C.warn} strokeDasharray="4 4" strokeWidth={1} label={{ value: 'Warning 80%', fill: C.warn, fontSize: 10, position: 'insideTopRight' }} />
                    <Line type="monotone" dataKey="util" name="Utilisation" stroke={C.accent} strokeWidth={1.5} dot={false} activeDot={{ r: 2.5, strokeWidth: 0 }} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel title="Consumption by room" meta="Energy in range, Wh">
              <div className="h-[212px] px-1.5 pb-2 pt-3">
                <ResponsiveContainer>
                  <BarChart data={roomEnergy} margin={{ left: 4, right: 14, top: 4 }}>
                    {grid}
                    <XAxis dataKey="name" tick={{ fill: C.soft, fontSize: 11 }} tickLine={false} axisLine={{ stroke: C.line }} interval={0} />
                    <YAxis tick={tickProps} tickLine={false} axisLine={false} width={60} unit=" Wh" />
                    <Tooltip {...chartTooltip} formatter={(v: number) => `${v.toFixed(1)} Wh`} cursor={{ fill: C.raised, fillOpacity: 0.6 }} />
                    <Bar dataKey="wh" name="Energy" barSize={26} radius={[6, 6, 0, 0]} animationDuration={450}>
                      {roomEnergy.map(r => <Cell key={r.name} fill={r.fill} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>

          <div className="mt-3 grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
            <Panel title="Consumption by device type" meta="Energy in range, Wh" pad>
              {deviceEnergy.length === 0 ? <Empty title="No energy recorded" /> : (
                <ul className="divide-y divide-line/60">
                  {deviceEnergy.map(d => (
                    <li key={d.key} className="flex items-center gap-3 py-2.5 first:pt-0.5 last:pb-0.5">
                      <span className="flex w-16 shrink-0 items-center gap-1.5 text-xs font-medium text-soft">
                        <DeviceIcon device={d.key} on={d.wh > 0} className="h-3.5 w-3.5" />
                        {d.name}
                      </span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-raised">
                        <div className="h-full rounded-full transition-[width] duration-500 ease-out" style={{ width: `${(d.wh / maxDeviceWh) * 100}%`, background: DEVICE_COLORS[d.key] }} />
                      </div>
                      <span className="num w-20 shrink-0 text-right text-xs font-medium text-fg">{d.wh.toFixed(1)} Wh</span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <Panel title="Device activations" meta="Approved switch-ons per room">
              {activ.length === 0 ? <Empty title="No activations yet" /> : (
                <div className="h-[212px] px-1.5 pb-2 pt-3">
                  <ResponsiveContainer>
                    <BarChart data={activ} layout="vertical" margin={{ left: 4, right: 14, top: 2 }}>
                      <CartesianGrid stroke={C.grid} horizontal={false} />
                      <XAxis type="number" tick={tickProps} tickLine={false} axisLine={{ stroke: C.line }} allowDecimals={false} />
                      <YAxis type="category" dataKey="room" width={96} tick={{ fill: C.soft, fontSize: 11 }} tickLine={false} axisLine={false} />
                      <Tooltip {...chartTooltip} cursor={{ fill: C.raised, fillOpacity: 0.6 }} />
                      <Legend wrapperStyle={legendStyle} iconType="square" iconSize={8} />
                      {['lights', 'fan', 'ac'].map(k => <Bar key={k} dataKey={k} name={deviceLabel(k)} stackId="a" fill={DEVICE_COLORS[k]} barSize={12} isAnimationActive={false} />)}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Panel>

            <Panel title="Approved vs rejected requests" meta="Activations over time">
              <div className="h-[212px] px-1.5 pb-2 pt-3">
                <ResponsiveContainer>
                  <BarChart data={data.requests.buckets} margin={{ left: 4, right: 30, top: 4 }}>
                    {grid}{xAxis}
                    <YAxis tick={tickProps} tickLine={false} axisLine={false} width={32} allowDecimals={false} />
                    <Tooltip {...chartTooltip} labelFormatter={(v: number) => clock(v)} cursor={{ fill: C.raised, fillOpacity: 0.6 }} />
                    <Legend wrapperStyle={legendStyle} iconType="square" iconSize={8} />
                    <Bar dataKey="approved" name="Approved" stackId="r" fill={C.ok} barSize={14} isAnimationActive={false} />
                    <Bar dataKey="rejected" name="Rejected" stackId="r" fill={C.crit} barSize={14} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>

          <div className="mt-3">
            <Panel title="Occupancy trends" meta={`Occupied share: ${rooms.map(r => `${r} ${Math.round(data.occupancy_pct[r] ?? 0)}%`).join(' · ')}`}>
              <div className="h-[188px] px-1.5 pb-2 pt-3">
                <ResponsiveContainer>
                  <LineChart data={flat} margin={{ left: 4, right: 30, top: 4 }}>
                    {grid}{xAxis}
                    <YAxis tick={tickProps} tickLine={false} axisLine={false} width={42} unit="%" domain={[0, 100]} />
                    <Tooltip {...chartTooltip} labelFormatter={(v: number) => clock(v)} formatter={(v: number) => `${Math.round(v)}%`} />
                    <Legend wrapperStyle={legendStyle} iconType="plainline" iconSize={14} />
                    {rooms.map((r, i) => <Line key={r} type="stepAfter" dataKey={`occ_${r}`} name={r} stroke={ROOM_COLORS[i % ROOM_COLORS.length]} strokeWidth={1.5} dot={false} isAnimationActive={false} />)}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>
        </>
      )}
    </>
  )
}
