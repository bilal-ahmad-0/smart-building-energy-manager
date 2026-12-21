import type { ReactNode } from 'react'
import { C } from '../lib/theme'

export type Tone = 'ok' | 'warn' | 'crit' | 'accent' | 'neutral'

export function PageHeader({ title, meta, actions }: { title: string; meta?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-3.5 flex min-h-8 flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h1 className="text-xl font-semibold tracking-[-0.015em] leading-6 text-fg">{title}</h1>
        {meta && <div className="text-xs text-muted">{meta}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Panel({ title, meta, actions, children, className = '', pad = false }:
  { title?: ReactNode; meta?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={`panel min-w-0 overflow-hidden ${className}`}>
      {(title || actions) && (
        <header className="flex min-h-[38px] flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line bg-raised/55 px-3.5 py-2">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5">
            {title && <h2 className="text-sm font-semibold text-fg">{title}</h2>}
            {meta && <span className="text-2xs text-muted">{meta}</span>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={pad ? 'p-3.5' : ''}>{children}</div>
    </section>
  )
}

const MARKER: Record<Tone, string> = {
  ok: 'bg-ok', warn: 'bg-warn', crit: 'bg-crit', accent: 'bg-accent', neutral: 'bg-faint',
}
const TONE_PILL: Record<Tone, string> = {
  ok: 'border-ok/25 bg-ok/10 text-ok',
  warn: 'border-warn/25 bg-warn/10 text-warn',
  crit: 'border-crit/25 bg-crit/10 text-crit',
  accent: 'border-accent/25 bg-accent/10 text-accent',
  neutral: 'border-line bg-raised text-muted',
}
const TONE_TEXT: Record<Tone, string> = {
  ok: 'text-ok', warn: 'text-warn', crit: 'text-crit', accent: 'text-accent', neutral: 'text-muted',
}

export function Status({ tone = 'neutral', children, marker = true, pulse = false, pill = true, className = '' }:
  { tone?: Tone; children: ReactNode; marker?: boolean; pulse?: boolean; pill?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium transition-colors duration-200 ${pill ? `rounded-full border px-2 py-0.5 ${TONE_PILL[tone]}` : TONE_TEXT[tone]} ${className}`}>
      {marker && <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${MARKER[tone]} ${pulse ? 'live-pulse' : ''}`} />}
      {children}
    </span>
  )
}

export function Figure({ label, value, hint, tone, children }:
  { label: string; value: ReactNode; hint?: ReactNode; tone?: Tone; children?: ReactNode }) {
  const color = tone === 'crit' ? 'text-crit' : tone === 'warn' ? 'text-warn' : tone === 'ok' ? 'text-ok' : 'text-fg'
  return (
    <div className="min-w-[108px] flex-1 px-4 py-2.5 first:pl-0 last:pr-0">
      <div className="text-2xs font-medium text-muted">{label}</div>
      <div className={`num mt-0.5 whitespace-nowrap text-lg font-semibold leading-6 transition-colors duration-200 ${color}`}>{value}</div>
      {hint && <div className="mt-0.5 truncate text-2xs text-faint">{hint}</div>}
      {children}
    </div>
  )
}

export function StatStrip({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`panel flex flex-wrap items-stretch divide-x divide-line px-4 py-1 ${className}`}>
      {children}
    </div>
  )
}

export function Toggle({ on, onChange, disabled, label }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean; label?: string }) {
  return (
    <button
      type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-40 ${on ? 'border-accent bg-accent' : 'border-line-strong bg-raised hover:border-fg/40'}`}
    >
      <span
        className={`absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full shadow-sm transition-[left,background-color,transform] duration-200 ${on ? 'left-[18px] bg-white' : 'left-[2px] bg-muted'}`}
        style={{ transitionTimingFunction: 'var(--ease-spring)' }}
      />
    </button>
  )
}

export function Progress({ value, color }: { value: number; color?: string }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-raised">
      <div className="h-full rounded-full transition-[width,background-color] duration-500 ease-out" style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: color ?? C.accent }} />
    </div>
  )
}

export function Empty({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1.5 px-4 py-10 text-center">
      <div className="text-sm font-medium text-soft">{title}</div>
      {hint && <div className="max-w-xs text-xs text-muted">{hint}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-16 text-sm text-muted">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-line-strong border-t-accent" aria-hidden="true" />
      {label}
    </div>
  )
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded border border-crit/35 bg-crit/5 px-3.5 py-2.5 text-sm text-soft">
      <span className="flex items-start gap-2">
        <span className="mt-[7px] h-2 w-2 shrink-0 rounded-full bg-crit" />
        <span>{message}</span>
      </span>
      {onRetry && <button className="btn btn-sm" onClick={onRetry}>Retry</button>}
    </div>
  )
}

export const chartTooltip = {
  contentStyle: { background: C.surface, border: `1px solid ${C.lineStrong}`, borderRadius: 10, fontSize: 12, color: C.fg, padding: '8px 10px', boxShadow: '0 8px 20px -4px rgb(24 31 38 / 0.14)' },
  labelStyle: { color: C.muted, marginBottom: 3, fontFamily: '"IBM Plex Mono", monospace' },
  itemStyle: { color: C.fg, padding: '1px 0' },
} as const
