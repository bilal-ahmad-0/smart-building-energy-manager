import type { ReactNode } from 'react'
import { C } from '../lib/theme'

export type Tone = 'ok' | 'warn' | 'crit' | 'accent' | 'neutral'

export function PageHeader({ title, meta, actions }: { title: string; meta?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-3 flex min-h-7 flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h1 className="text-xl font-semibold leading-6 text-fg">{title}</h1>
        {meta && <div className="text-xs text-muted">{meta}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-1.5">{actions}</div>}
    </div>
  )
}

export function Panel({ title, meta, actions, children, className = '', pad = false }:
  { title?: ReactNode; meta?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={`panel min-w-0 ${className}`}>
      {(title || actions) && (
        <header className="flex min-h-[33px] flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line px-3 py-1.5">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
            {title && <h2 className="text-sm font-medium text-fg">{title}</h2>}
            {meta && <span className="text-2xs text-muted">{meta}</span>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={pad ? 'p-3' : ''}>{children}</div>
    </section>
  )
}

const MARKER: Record<Tone, string> = {
  ok: 'bg-ok', warn: 'bg-warn', crit: 'bg-crit', accent: 'bg-accent', neutral: 'bg-faint',
}
const TONE_TEXT: Record<Tone, string> = {
  ok: 'text-ok', warn: 'text-warn', crit: 'text-crit', accent: 'text-accent', neutral: 'text-muted',
}

export function Status({ tone = 'neutral', children, marker = true, className = '' }:
  { tone?: Tone; children: ReactNode; marker?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs ${TONE_TEXT[tone]} ${className}`}>
      {marker && <span className={`h-1.5 w-1.5 shrink-0 rounded-[1px] ${MARKER[tone]}`} />}
      {children}
    </span>
  )
}

export function Figure({ label, value, hint, tone, children }:
  { label: string; value: ReactNode; hint?: ReactNode; tone?: Tone; children?: ReactNode }) {
  const color = tone === 'crit' ? 'text-crit' : tone === 'warn' ? 'text-warn' : tone === 'ok' ? 'text-ok' : 'text-fg'
  return (
    <div className="min-w-[104px] flex-1 px-4 py-2 first:pl-0 last:pr-0">
      <div className="text-2xs text-muted">{label}</div>
      <div className={`num mt-0.5 whitespace-nowrap text-lg leading-6 ${color}`}>{value}</div>
      {hint && <div className="mt-0.5 truncate text-2xs text-faint">{hint}</div>}
      {children}
    </div>
  )
}

export function StatStrip({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`flex flex-wrap items-stretch divide-x divide-line rounded-sm border border-line bg-panel px-4 py-0.5 ${className}`}>
      {children}
    </div>
  )
}

export function Toggle({ on, onChange, disabled, label }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean; label?: string }) {
  return (
    <button
      type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-[2px] border transition-colors duration-100 disabled:cursor-not-allowed disabled:opacity-40 ${on ? 'border-accent/70 bg-accent/25' : 'border-line-strong bg-bg hover:border-faint'}`}
    >
      <span className={`absolute top-1/2 h-3 w-3 -translate-y-1/2 rounded-[1px] transition-[left,background-color] duration-100 ${on ? 'left-[15px] bg-accent' : 'left-[2px] bg-muted'}`} />
    </button>
  )
}

export function Progress({ value, color }: { value: number; color?: string }) {
  return (
    <div className="h-1 w-full overflow-hidden rounded-[1px] bg-raised">
      <div className="h-full transition-[width] duration-150" style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: color ?? C.accent }} />
    </div>
  )
}

export function Empty({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 px-4 py-9 text-center">
      <div className="text-sm text-soft">{title}</div>
      {hint && <div className="max-w-xs text-xs text-muted">{hint}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted">
      <span className="h-3 w-3 animate-spin rounded-full border border-line-strong border-t-accent" aria-hidden="true" />
      {label}
    </div>
  )
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-sm border border-crit/40 bg-crit/5 px-3 py-2 text-sm text-soft">
      <span className="flex items-start gap-2">
        <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-[1px] bg-crit" />
        <span>{message}</span>
      </span>
      {onRetry && <button className="btn btn-sm" onClick={onRetry}>Retry</button>}
    </div>
  )
}

export const chartTooltip = {
  contentStyle: { background: '#1e211b', border: `1px solid ${C.line}`, borderRadius: 3, fontSize: 12, color: C.fg, padding: '6px 8px', boxShadow: 'none' },
  labelStyle: { color: C.muted, marginBottom: 2, fontFamily: '"IBM Plex Mono", monospace' },
  itemStyle: { color: C.fg, padding: '1px 0' },
} as const
