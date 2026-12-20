import { Activity, BarChart3, Bell, Bot, Building2, Code2, LayoutDashboard, Pause, Play, RotateCcw, Settings as Cog, Wifi, WifiOff, Zap } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { api } from '../api'
import { useStore } from '../store'
import { Badge } from './ui'

const NAV = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/building', label: 'Building Monitor', icon: Building2 },
  { to: '/agents', label: 'Agent Control', icon: Bot },
  { to: '/studio', label: 'Automation Studio', icon: Code2 },
  { to: '/analytics', label: 'Energy Analytics', icon: BarChart3 },
  { to: '/events', label: 'Event Center', icon: Bell },
  { to: '/settings', label: 'System Settings', icon: Cog },
]

export function Layout({ children }: { children: ReactNode }) {
  const { connected, simulation, building, toasts, health, settings } = useStore()
  const [busy, setBusy] = useState(false)
  const act = async (a: string) => {
    setBusy(true)
    try { await api(`/api/simulation/${a}`, { method: 'POST' }) } catch { /* state arrives via websocket / toast in settings */ } finally { setBusy(false) }
  }
  const util = building ? building.utilization * 100 : 0
  const warn = settings?.warning_threshold_pct ?? 80
  const crit = settings?.critical_threshold_pct ?? 95
  const system = !health ? { tone: 'crit' as const, text: 'Invariant error' } : util >= crit ? { tone: 'crit' as const, text: 'Critical load' } : util >= warn ? { tone: 'warn' as const, text: 'High load' } : { tone: 'ok' as const, text: 'Healthy' }
  const simTone = simulation.state === 'running' ? 'ok' : simulation.state === 'paused' ? 'warn' : 'neutral'

  return (
    <div className="flex h-full">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-line bg-[#0c1423] md:flex">
        <div className="flex items-center gap-2.5 px-5 py-5">
          <div className="grid h-9 w-9 place-items-center rounded-lg border border-accent/40 bg-accent/10 text-accent"><Zap className="h-5 w-5" /></div>
          <div className="leading-tight">
            <div className="text-sm font-semibold text-white">EnergyManager</div>
            <div className="text-[11px] text-muted">Smart Building Platform</div>
          </div>
        </div>
        <nav className="flex-1 space-y-0.5 px-3">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end}
              className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${isActive ? 'bg-accent/10 text-white ring-1 ring-inset ring-accent/30' : 'text-muted hover:bg-raised hover:text-soft'}`}>
              <Icon className="h-4 w-4" /> {label}
            </NavLink>
          ))}
        </nav>
        <div className="m-3 rounded-lg border border-line bg-panel p-3 text-xs text-muted">
          <div className="flex items-center gap-2 text-soft"><Activity className="h-3.5 w-3.5" /> Simulation tick</div>
          <div className="mt-1 font-mono text-lg text-white">{simulation.tick}</div>
          <div>1 tick = 1 simulated minute</div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-[#0c1423]/80 px-4 py-2.5 backdrop-blur md:px-6">
          <nav className="flex gap-1 overflow-x-auto md:hidden">
            {NAV.map(({ to, icon: Icon, end, label }) => (
              <NavLink key={to} to={to} end={end} title={label} className={({ isActive }) => `rounded-md p-2 ${isActive ? 'bg-accent/15 text-accent' : 'text-muted'}`}><Icon className="h-4 w-4" /></NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Badge tone={simTone} dot>Simulation {simulation.state}</Badge>
            <Badge tone="neutral">x{simulation.speed}</Badge>
            <Badge tone={system.tone} dot>{system.text}</Badge>
          </div>
          <div className="flex items-center gap-2">
            {simulation.state === 'running' && <button className="btn" disabled={busy} onClick={() => act('pause')}><Pause className="h-3.5 w-3.5" /> Pause</button>}
            {simulation.state === 'paused' && <button className="btn btn-primary" disabled={busy} onClick={() => act('resume')}><Play className="h-3.5 w-3.5" /> Resume</button>}
            {simulation.state === 'stopped' && <button className="btn btn-primary" disabled={busy} onClick={() => act('start')}><Play className="h-3.5 w-3.5" /> Start</button>}
            <button className="btn" disabled={busy} title="Reset to the initial scenario" onClick={() => act('reset')}><RotateCcw className="h-3.5 w-3.5" /></button>
            <span className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${connected ? 'border-ok/30 text-ok' : 'border-crit/40 text-crit'}`}>
              {connected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5 pulse-dot" />}
              {connected ? 'Live' : 'Reconnecting…'}
            </span>
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto px-4 py-5 md:px-6">{children}</main>
      </div>

      <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex flex-col gap-2">
        {toasts.map(t => (
          <div key={t.id} className={`slide-in pointer-events-auto max-w-sm rounded-lg border px-3 py-2 text-sm shadow-card ${t.kind === 'ok' ? 'border-ok/40 bg-[#0d2a24] text-ok' : t.kind === 'warn' ? 'border-warn/40 bg-[#2a2410] text-warn' : 'border-crit/40 bg-[#2c1416] text-crit'}`}>{t.text}</div>
        ))}
      </div>
    </div>
  )
}
