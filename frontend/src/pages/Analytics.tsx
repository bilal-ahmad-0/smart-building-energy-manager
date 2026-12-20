import { useEffect, useState } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '../api'
import { Card, Empty, ErrorBox, PageHeader, Spinner, Stat, chartTooltip } from '../components/ui'
import { DEVICE_COLORS, ROOM_COLORS, clock, deviceLabel } from '../format'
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
  const activ = Object.entries(data.activations.by_room).map(([room, d]) => ({ room, lights: d.lights ?? 0, fan: d.fan ?? 0, ac: d.ac ?? 0 }))
  const total = data.requests.approved + data.requests.rejected
  const flat = series.map(s => ({ t: s.t, total: s.total_w, limit: s.limit_w, util: s.utilization, ...Object.fromEntries(rooms.map(r => [r, s.rooms[r] ?? 0])), ...Object.fromEntries(rooms.map(r => [`occ_${r}`, s.occupancy[r] ?? 0])) }))
  const xAxis = <XAxis dataKey="t" tickFormatter={clock} stroke="#5b6b88" fontSize={11} minTickGap={50} />
  const grid = <CartesianGrid stroke="#1b2740" vertical={false} />
  const noData = data.samples === 0

  return (
    <>
      <PageHeader title="Energy Analytics" description="Everything here is computed from the telemetry and events the backend has actually recorded."
        actions={<div className="flex gap-1 rounded-lg border border-line bg-panel p-0.5 text-sm">
          {RANGES.map(([k, l]) => <button key={k} onClick={() => setRange(k)} className={`rounded-md px-3 py-1 ${range === k ? 'bg-accent/15 text-accent' : 'text-muted hover:text-soft'}`}>{l}</button>)}
        </div>} />
      {noData ? <Card><Empty title="No samples in this range" hint={simulation.state === 'stopped' ? 'Start the simulation to record data.' : 'Data appears after the first tick.'} /></Card> : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Stat label="Energy used" value={`${(data.energy_wh.total / 1000).toFixed(2)} kWh`} hint={`${data.samples} samples`} />
            <Stat label="Peak power" value={`${Math.round(data.peak_w)} W`} />
            <Stat label="Average power" value={`${Math.round(data.average_w)} W`} />
            <Stat label="Requests approved" value={data.requests.approved} tone="ok" />
            <Stat label="Requests rejected" value={data.requests.rejected} tone={data.requests.rejected ? 'warn' : undefined} hint={total ? `${Math.round(data.requests.rejected / total * 100)}% of activations` : undefined} />
          </div>
          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            <Card title="Historical power consumption" subtitle="Stacked by room, against the limit">
              <div className="h-64"><ResponsiveContainer><AreaChart data={flat} margin={{ left: -10, right: 8 }}>
                {grid}{xAxis}<YAxis stroke="#5b6b88" fontSize={11} unit=" W" /><Tooltip {...chartTooltip} labelFormatter={(v: number) => clock(v)} formatter={(v: number) => `${Math.round(v)} W`} /><Legend wrapperStyle={{ fontSize: 12 }} />
                {series.length > 0 && <ReferenceLine y={series[series.length - 1].limit_w} stroke="#f87171" strokeDasharray="5 4" />}
                {rooms.map((r, i) => <Area key={r} type="monotone" stackId="1" dataKey={r} name={r} stroke={ROOM_COLORS[i % 6]} fill={ROOM_COLORS[i % 6]} fillOpacity={0.35} isAnimationActive={false} />)}
              </AreaChart></ResponsiveContainer></div>
            </Card>
            <Card title="Power budget utilisation" subtitle="Percentage of the limit in use">
              <div className="h-64"><ResponsiveContainer><LineChart data={flat} margin={{ left: -10, right: 8 }}>
                {grid}{xAxis}<YAxis stroke="#5b6b88" fontSize={11} unit="%" domain={[0, 100]} /><Tooltip {...chartTooltip} labelFormatter={(v: number) => clock(v)} formatter={(v: number) => `${v}%`} />
                <ReferenceLine y={95} stroke="#f87171" strokeDasharray="4 4" label={{ value: 'critical', fill: '#f87171', fontSize: 10, position: 'insideTopRight' }} />
                <ReferenceLine y={80} stroke="#fbbf24" strokeDasharray="4 4" label={{ value: 'warning', fill: '#fbbf24', fontSize: 10, position: 'insideTopRight' }} />
                <Line type="monotone" dataKey="util" name="Utilisation" stroke="#34d399" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart></ResponsiveContainer></div>
            </Card>
            <Card title="Consumption by room" subtitle="Energy in the selected range (Wh; 1 tick = 1 simulated minute)">
              <div className="h-56"><ResponsiveContainer><BarChart data={roomEnergy} margin={{ left: -10 }}>
                {grid}<XAxis dataKey="name" stroke="#8a9bb8" fontSize={12} /><YAxis stroke="#5b6b88" fontSize={11} unit=" Wh" /><Tooltip {...chartTooltip} formatter={(v: number) => `${v.toFixed(1)} Wh`} cursor={{ fill: '#16213a' }} />
                <Bar dataKey="wh" name="Energy" radius={[4, 4, 0, 0]} isAnimationActive={false}>{roomEnergy.map(r => <Cell key={r.name} fill={r.fill} />)}</Bar>
              </BarChart></ResponsiveContainer></div>
            </Card>
            <Card title="Consumption by device type" subtitle="Share of energy">
              <div className="flex h-56 items-center">
                <ResponsiveContainer width="55%" height="100%"><PieChart><Pie data={deviceEnergy} dataKey="wh" nameKey="name" innerRadius={45} outerRadius={78} stroke="none" paddingAngle={2} isAnimationActive={false}>{deviceEnergy.map(d => <Cell key={d.key} fill={DEVICE_COLORS[d.key]} />)}</Pie><Tooltip {...chartTooltip} formatter={(v: number) => `${v.toFixed(1)} Wh`} /></PieChart></ResponsiveContainer>
                <ul className="flex-1 space-y-2 text-sm">{deviceEnergy.map(d => <li key={d.key} className="flex justify-between"><span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: DEVICE_COLORS[d.key] }} />{d.name}</span><span className="tabular-nums text-white">{d.wh.toFixed(1)} Wh</span></li>)}</ul>
              </div>
            </Card>
            <Card title="Device activations" subtitle="Approved switch-ons per room">
              {activ.length === 0 ? <Empty title="No activations yet" /> : <div className="h-56"><ResponsiveContainer><BarChart data={activ} margin={{ left: -20 }}>
                {grid}<XAxis dataKey="room" stroke="#8a9bb8" fontSize={12} /><YAxis stroke="#5b6b88" fontSize={11} allowDecimals={false} /><Tooltip {...chartTooltip} cursor={{ fill: '#16213a' }} /><Legend wrapperStyle={{ fontSize: 12 }} />
                {['lights', 'fan', 'ac'].map(k => <Bar key={k} dataKey={k} name={deviceLabel(k)} stackId="a" fill={DEVICE_COLORS[k]} isAnimationActive={false} />)}
              </BarChart></ResponsiveContainer></div>}
            </Card>
            <Card title="Approved vs rejected requests" subtitle="Activation requests over time">
              <div className="h-56"><ResponsiveContainer><BarChart data={data.requests.buckets} margin={{ left: -20 }}>
                {grid}{xAxis}<YAxis stroke="#5b6b88" fontSize={11} allowDecimals={false} /><Tooltip {...chartTooltip} labelFormatter={(v: number) => clock(v)} cursor={{ fill: '#16213a' }} /><Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="approved" name="Approved" stackId="r" fill="#34d399" isAnimationActive={false} /><Bar dataKey="rejected" name="Rejected" stackId="r" fill="#f87171" isAnimationActive={false} />
              </BarChart></ResponsiveContainer></div>
            </Card>
            <Card title="Occupancy trends" subtitle={`Share of time occupied: ${rooms.map(r => `${r} ${Math.round(data.occupancy_pct[r] ?? 0)}%`).join(' · ')}`}>
              <div className="h-56"><ResponsiveContainer><LineChart data={flat} margin={{ left: -20, right: 8 }}>
                {grid}{xAxis}<YAxis stroke="#5b6b88" fontSize={11} unit="%" domain={[0, 100]} /><Tooltip {...chartTooltip} labelFormatter={(v: number) => clock(v)} formatter={(v: number) => `${v}%`} /><Legend wrapperStyle={{ fontSize: 12 }} />
                {rooms.map((r, i) => <Line key={r} type="stepAfter" dataKey={`occ_${r}`} name={r} stroke={ROOM_COLORS[i % 6]} strokeWidth={2} dot={false} isAnimationActive={false} />)}
              </LineChart></ResponsiveContainer></div>
            </Card>
          </div>
        </>
      )}
    </>
  )
}
