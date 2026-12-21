import { useState, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { api } from '../api'
import { useStore } from '../store'
import { Status } from './ui'

const NAV = [
  { to: '/', label: 'Overview', end: true },
  { to: '/building', label: 'Building monitor' },
  { to: '/agents', label: 'Agents' },
  { to: '/studio', label: 'Automation studio' },
  { to: '/analytics', label: 'Analytics' },
  { to: '/events', label: 'Events' },
  { to: '/settings', label: 'Settings' },
]

const SIM_LABEL: Record<string, string> = { running: 'Running', paused: 'Paused', stopped: 'Stopped' }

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
      <aside className="hidden w-44 shrink-0 flex-col border-r border-line bg-panel md:flex">
        <div className="border-b border-line px-4 py-3">
          <div className="text-sm font-semibold tracking-[-0.01em] text-fg">Energy Manager</div>
          <div className="text-2xs text-muted">Building operations</div>
        </div>
        <nav className="flex-1 py-2" aria-label="Main">
          {NAV.map(({ to, label, end }) => (
            <NavLink key={to} to={to} end={end}
              className={({ isActive }) => `block border-l-2 px-4 py-1.5 text-sm transition-colors duration-100 ${isActive ? 'border-accent bg-raised text-fg' : 'border-transparent text-muted hover:bg-raised/50 hover:text-soft'}`}>
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-line px-4 py-3 text-2xs text-muted">
          <div className="flex items-center justify-between"><span>Tick</span><span className="num text-fg">{simulation.tick}</span></div>
          <div className="mt-1 flex items-center justify-between"><span>Speed</span><span className="num text-fg">{simulation.speed}×</span></div>
          <div className="mt-1.5 text-faint">1 tick = 1 simulated minute</div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex min-h-11 shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-line bg-panel px-4 py-1.5 md:flex-nowrap md:py-0">
          <nav className="flex w-full min-w-0 gap-3 overflow-x-auto md:hidden" aria-label="Main">
            {NAV.map(({ to, end, label }) => (
              <NavLink key={to} to={to} end={end}
                className={({ isActive }) => `whitespace-nowrap py-1 text-xs ${isActive ? 'text-fg underline decoration-accent decoration-2 underline-offset-4' : 'text-muted'}`}>
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden items-center gap-3 text-xs md:flex">
            <Status tone={simTone}>{SIM_LABEL[simulation.state] ?? simulation.state}</Status>
            <span className="text-muted">Tick <span className="num text-soft">{simulation.tick}</span></span>
            <span className="text-muted">Speed <span className="num text-soft">{simulation.speed}×</span></span>
            <span className="h-3 w-px bg-line" />
            <Status tone={system.tone}>{system.text}</Status>
          </div>

          <div className="ml-auto flex items-center gap-1.5">
            {simulation.state === 'running' && <button className="btn" disabled={busy} onClick={() => act('pause')}>Pause</button>}
            {simulation.state === 'paused' && <button className="btn btn-primary" disabled={busy} onClick={() => act('resume')}>Resume</button>}
            {simulation.state === 'stopped' && <button className="btn btn-primary" disabled={busy} onClick={() => act('start')}>Start</button>}
            <button className="btn" disabled={busy} title="Reset to the initial scenario" onClick={() => act('reset')}>Reset</button>
            <span className="mx-1 h-4 w-px bg-line" />
            <Status tone={connected ? 'ok' : 'crit'}>{connected ? 'Connected' : 'Reconnecting…'}</Status>
          </div>
        </header>
        <main className={`min-h-0 flex-1 overflow-y-auto ${studio ? '' : 'px-4 py-4 md:px-5'}`}>{children}</main>
      </div>

      <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-1.5">
        {toasts.map(t => (
          <div key={t.id} className="fade-in pointer-events-auto flex items-start gap-2 rounded-sm border border-line bg-raised px-3 py-2 text-sm text-soft">
            <span className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-[1px] ${t.kind === 'ok' ? 'bg-ok' : t.kind === 'warn' ? 'bg-warn' : 'bg-crit'}`} />
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
