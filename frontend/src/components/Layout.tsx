import { Activity, BarChart3, Bot, Building2, Code2, LayoutDashboard, Settings } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { api } from '../api'
import { useStore } from '../store'
import { Status } from './ui'

const NAV = [
  { to: '/', label: 'Overview', end: true, icon: LayoutDashboard },
  { to: '/building', label: 'Building monitor', icon: Building2 },
  { to: '/agents', label: 'Agents', icon: Bot },
  { to: '/studio', label: 'Automation studio', icon: Code2 },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/events', label: 'Events', icon: Activity },
  { to: '/settings', label: 'Settings', icon: Settings },
]

const SIM_LABEL: Record<string, string> = { running: 'Running', paused: 'Paused', stopped: 'Stopped' }

function BuildingMark({ running }: { running: boolean }) {
  return (
    <svg viewBox="0 0 28 28" className="h-7 w-7 shrink-0" aria-hidden="true">
      <rect width="28" height="28" rx="7" className="fill-fg" />
      <path d="M6 22V10l8-4 8 4v12h-5v-5h-6v5H6z" className="fill-accent" />
      <rect x="9" y="11.5" width="2.5" height="2.5" rx="0.5" className={running ? 'fill-amber soft-glow' : 'fill-amber/70'} />
      <rect x="16.5" y="11.5" width="2.5" height="2.5" rx="0.5" className={running ? 'fill-amber soft-glow' : 'fill-amber/70'} />
      <rect x="12.75" y="9" width="2.5" height="2.5" rx="0.5" className="fill-panel/90" />
    </svg>
  )
}

export function Layout({ children }: { children: ReactNode }) {
  const { connected, simulation, building, toasts, health, settings } = useStore()
  const location = useLocation()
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
  const studio = location.pathname.startsWith('/studio')

  return (
    <div className="flex h-full">
      <aside className="hidden w-52 shrink-0 flex-col border-r border-line bg-panel/90 backdrop-blur-sm md:flex">
        <div className="border-b border-line bg-raised/40 px-4 py-3.5">
          <div className="flex items-center gap-2.5 text-sm font-semibold tracking-[-0.015em] text-fg">
            <BuildingMark running={simulation.state === 'running'} />
            <div>
              <div>Energy Manager</div>
              <div className="text-2xs font-normal text-muted">Smart Building OS</div>
            </div>
          </div>
        </div>
        <nav className="flex-1 space-y-0.5 px-2.5 py-3" aria-label="Main">
          {NAV.map(({ to, label, end, icon: Icon }) => (
            <NavLink key={to} to={to} end={end}
              className={({ isActive }) => `group flex items-center gap-2.5 rounded-sm px-2.5 py-2 text-sm transition-all duration-150 ${isActive ? 'bg-accent/12 font-semibold text-accent shadow-[inset_3px_0_0_rgb(var(--c-accent))]' : 'text-muted hover:translate-x-0.5 hover:bg-raised/70 hover:text-fg'}`}>
              {({ isActive }) => (
                <>
                  <Icon className={`h-4 w-4 shrink-0 transition-colors duration-150 ${isActive ? 'text-accent' : 'text-muted group-hover:text-soft'}`} />
                  <span>{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="m-2.5 rounded border border-line bg-raised/55 px-3 py-2.5 text-2xs text-muted">
          <div className="flex items-center justify-between"><span>Tick</span><span className="num font-medium text-fg">{simulation.tick}</span></div>
          <div className="mt-1 flex items-center justify-between"><span>Speed</span><span className="num font-medium text-fg">{simulation.speed}×</span></div>
          <div className="mt-1.5 text-faint">1 tick = 1 simulated min</div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-line bg-panel/95 px-4 py-1.5 backdrop-blur-sm md:flex-nowrap md:py-0">
          <nav className="flex w-full min-w-0 gap-3 overflow-x-auto md:hidden" aria-label="Main">
            {NAV.map(({ to, end, label }) => (
              <NavLink key={to} to={to} end={end}
                className={({ isActive }) => `whitespace-nowrap py-1 text-xs transition-colors ${isActive ? 'font-medium text-accent underline decoration-accent decoration-2 underline-offset-4' : 'text-muted'}`}>
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden items-center gap-3 text-xs md:flex">
            <Status tone={simTone} pulse={simulation.state === 'running'}>{SIM_LABEL[simulation.state] ?? simulation.state}</Status>
            <span className="text-muted">Tick <span className="num font-medium text-soft">{simulation.tick}</span></span>
            <span className="text-muted">Speed <span className="num font-medium text-soft">{simulation.speed}×</span></span>
            <span className="h-3.5 w-px bg-line" />
            <Status tone={system.tone}>{system.text}</Status>
          </div>

          <div className="ml-auto flex items-center gap-2">
            {simulation.state === 'running' && <button className="btn" disabled={busy} onClick={() => act('pause')}>Pause</button>}
            {simulation.state === 'paused' && <button className="btn btn-primary" disabled={busy} onClick={() => act('resume')}>Resume</button>}
            {simulation.state === 'stopped' && <button className="btn btn-primary" disabled={busy} onClick={() => act('start')}>Start</button>}
            <button className="btn" disabled={busy} title="Reset to the initial scenario" onClick={() => act('reset')}>Reset</button>
            <span className="mx-0.5 h-4 w-px bg-line" />
            <Status tone={connected ? 'ok' : 'crit'} pulse={connected}>{connected ? 'Connected' : 'Reconnecting…'}</Status>
          </div>
        </header>
        <main className={`min-h-0 flex-1 overflow-y-auto ${studio ? '' : 'px-4 py-4 md:px-6 md:py-5'}`}>
          <div key={location.pathname} className={studio ? 'page-enter h-full' : 'page-enter'}>{children}</div>
        </main>
      </div>

      <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2">
        {toasts.map(t => (
          <div key={t.id} className="toast-in pointer-events-auto flex items-start gap-2.5 rounded border border-line-strong bg-panel px-3.5 py-2.5 text-sm text-fg shadow-card-hover">
            <span className={`mt-[7px] h-2 w-2 shrink-0 rounded-full ${t.kind === 'ok' ? 'bg-ok' : t.kind === 'warn' ? 'bg-warn' : 'bg-crit'}`} />
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
