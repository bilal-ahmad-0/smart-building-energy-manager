import { Bot, Building2, Cpu, Gauge, Plug, ShieldCheck, Users } from 'lucide-react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Link } from 'react-router-dom'
import { DeviceChip, EventRow, Occupancy, tempTone } from '../components/parts'
import { Badge, Card, Empty, ErrorBox, PageHeader, Progress, Spinner, Stat, chartTooltip } from '../components/ui'
import { DEVICE_COLORS, ROOM_COLORS, clock, deviceLabel, levelColor, temp, watts } from '../format'
import { useStore } from '../store'

export default function Overview() {
  const { loaded, error, building, history, events, agents, settings, health, refresh } = useStore()
  if (error && !loaded) return <ErrorBox message={error} onRetry={refresh} />
  if (!loaded || !building) return <Spinner label="Connecting to the building…" />
  const util = building.utilization * 100
  const warn = settings?.warning_threshold_pct ?? 80, crit = settings?.critical_threshold_pct ?? 95
  const color = levelColor(util, warn, crit)
  const chart = history.map(s => ({ t: s.t, total: s.total_w, limit: s.limit_w }))
  const activeAgents = agents.filter(a => a.worker_status === 'running').length
  const byRoom = building.rooms.map(r => ({ name: r.name, watts: r.power_w }))
  const byDevice = Object.entries(building.power_by_device).map(([k, v]) => ({ name: deviceLabel(k), key: k, watts: v }))
  const nothingOn = byDevice.every(d => d.watts === 0)

  return (
    <>
      <PageHeader title="Overview" description="Live electricity use, room status and agent activity for the whole building." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Consumption" value={watts(building.total_w)} icon={<Plug className="h-4 w-4" />} tone={util >= crit ? 'crit' : util >= warn ? 'warn' : undefined} hint="Total building draw now" />
        <Stat label="Power limit" value={watts(building.limit_w)} icon={<Gauge className="h-4 w-4" />} hint="Shared budget enforced by the controller" />
        <Stat label="Available" value={watts(building.available_w)} icon={<Cpu className="h-4 w-4" />} hint="Headroom for new devices" />
        <Stat label="Budget utilisation" value={`${util.toFixed(0)}%`} icon={<Gauge className="h-4 w-4" />} tone={util >= crit ? 'crit' : util >= warn ? 'warn' : 'ok'}>
          <div className="mt-2"><Progress value={util} color={color} /></div>
        </Stat>
        <Stat label="Occupied rooms" value={`${building.occupied_rooms} / ${building.rooms.length}`} icon={<Users className="h-4 w-4" />} />
        <Stat label="Active devices" value={building.active_devices} icon={<Building2 className="h-4 w-4" />} hint={`of ${building.rooms.length * 3} installed`} />
        <Stat label="Active agents" value={`${activeAgents} / ${agents.length}`} icon={<Bot className="h-4 w-4" />} hint="Autonomous room workers" />
        <Stat label="System health" value={health ? 'Healthy' : 'Fault'} icon={<ShieldCheck className="h-4 w-4" />} tone={health ? (util >= crit ? 'crit' : util >= warn ? 'warn' : 'ok') : 'crit'}
          hint={health ? 'Power invariant 0 ≤ P ≤ limit holds' : 'Invariant check failed'} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2" title="Live power consumption" subtitle="Total building load against the configured limit"
          actions={<Badge tone={util >= crit ? 'crit' : util >= warn ? 'warn' : 'ok'} dot>{util.toFixed(0)}% of limit</Badge>}>
          {chart.length < 2 ? <Empty title="Waiting for telemetry" hint="Start the simulation to see live data." /> : (
            <div className="h-64">
              <ResponsiveContainer>
                <AreaChart data={chart} margin={{ left: -10, right: 8, top: 8 }}>
                  <defs><linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#38bdf8" stopOpacity={0.35} /><stop offset="100%" stopColor="#38bdf8" stopOpacity={0} /></linearGradient></defs>
                  <CartesianGrid stroke="#1b2740" vertical={false} />
                  <XAxis dataKey="t" tickFormatter={clock} stroke="#5b6b88" fontSize={11} minTickGap={40} />
                  <YAxis stroke="#5b6b88" fontSize={11} domain={[0, (max: number) => Math.max(max, building.limit_w) * 1.08]} unit=" W" />
                  <Tooltip {...chartTooltip} labelFormatter={(v: number) => clock(v)} formatter={(v: number) => `${Math.round(v)} W`} />
                  <ReferenceLine y={building.limit_w} stroke="#f87171" strokeDasharray="5 4" label={{ value: 'Power limit', fill: '#f87171', fontSize: 11, position: 'insideTopRight' }} />
                  <Area type="monotone" dataKey="total" name="Consumption" stroke="#38bdf8" strokeWidth={2} fill="url(#g1)" isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card title="Live activity" subtitle="Agent decisions, power requests, warnings" actions={<Link to="/events" className="text-xs text-accent hover:underline">Event Center →</Link>}>
          {events.length === 0 ? <Empty title="No events yet" /> : (
            <ul className="-my-2 max-h-64 divide-y divide-line/60 overflow-y-auto pr-1">
              {events.slice(0, 14).map(e => <EventRow key={e.id} e={e} />)}
            </ul>
          )}
        </Card>
      </div>

      <h2 className="mb-2 mt-6 text-sm font-semibold text-white">Rooms</h2>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {building.rooms.map(r => {
          const agent = agents.find(a => a.room === r.name)
          return (
            <Link to={`/building?room=${encodeURIComponent(r.name)}`} key={r.name} className="card card-pad block transition-colors hover:border-accent/40">
              <div className="flex items-center justify-between">
                <div className="font-medium text-white">{r.name}</div>
                <Occupancy occupied={r.occupancy} />
              </div>
              <div className="mt-3 flex items-end justify-between">
                <div>
                  <div className={`text-3xl font-semibold tabular-nums ${tempTone(r.temperature, r.target_temperature)}`}>{temp(r.temperature)}</div>
                  <div className="text-xs text-muted">target {r.target_temperature}°C</div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-semibold tabular-nums text-white">{watts(r.power_w)}</div>
                  <div className="text-xs text-muted">room draw</div>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between">
                <div className="flex gap-1.5">{r.devices.map(d => <DeviceChip key={d.device} d={d} compact />)}</div>
                {agent && <Badge tone={agent.worker_status === 'running' ? 'ok' : agent.worker_status === 'error' ? 'crit' : 'warn'} dot>{agent.worker_status}</Badge>}
              </div>
            </Link>
          )
        })}
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Card title="Energy distribution — by room" subtitle="Current draw">
          <div className="h-48">
            <ResponsiveContainer>
              <BarChart data={byRoom} layout="vertical" margin={{ left: 20, right: 12 }}>
                <CartesianGrid stroke="#1b2740" horizontal={false} />
                <XAxis type="number" stroke="#5b6b88" fontSize={11} unit=" W" />
                <YAxis type="category" dataKey="name" stroke="#8a9bb8" fontSize={12} width={110} />
                <Tooltip {...chartTooltip} formatter={(v: number) => `${Math.round(v)} W`} cursor={{ fill: '#16213a' }} />
                <Bar dataKey="watts" name="Power" radius={[0, 4, 4, 0]} isAnimationActive={false}>
                  {byRoom.map((_, i) => <Cell key={i} fill={ROOM_COLORS[i % ROOM_COLORS.length]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Energy distribution — by device type" subtitle="Current draw">
          {nothingOn ? <Empty title="All devices are off" /> : (
            <div className="flex h-48 items-center">
              <ResponsiveContainer width="55%" height="100%">
                <PieChart>
                  <Pie data={byDevice.filter(d => d.watts > 0)} dataKey="watts" nameKey="name" innerRadius={42} outerRadius={70} paddingAngle={2} stroke="none" isAnimationActive={false}>
                    {byDevice.filter(d => d.watts > 0).map(d => <Cell key={d.key} fill={DEVICE_COLORS[d.key]} />)}
                  </Pie>
                  <Tooltip {...chartTooltip} formatter={(v: number) => `${Math.round(v)} W`} />
                </PieChart>
              </ResponsiveContainer>
              <ul className="flex-1 space-y-2 text-sm">
                {byDevice.map(d => (
                  <li key={d.key} className="flex items-center justify-between">
                    <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: DEVICE_COLORS[d.key] }} />{d.name}</span>
                    <span className="tabular-nums text-white">{watts(d.watts)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      </div>
    </>
  )
}
