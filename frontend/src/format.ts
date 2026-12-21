import { C } from './lib/theme'

export const watts = (w: number) => (Math.abs(w) >= 1000 ? `${(w / 1000).toFixed(2)} kW` : `${Math.round(w)} W`)
export const temp = (t: number) => `${t.toFixed(1)}°C`
export const clock = (t: number) => new Date(t * 1000).toLocaleTimeString([], { hour12: false })
export const pct = (x: number) => `${Math.round(x)}%`
export const deviceLabel = (d: string) => (d === 'ac' ? 'AC' : d === 'fan' ? 'Fan' : 'Lights')
export const levelColor = (utilPct: number, warn = 80, crit = 95) => (utilPct >= crit ? C.crit : utilPct >= warn ? C.warn : C.ok)
export const ROOM_COLORS = [C.accent, C.cobalt, C.amber, '#e11d48', '#6366f1', '#475569']
export const DEVICE_COLORS: Record<string, string> = { ac: C.cobalt, fan: C.accent, lights: C.amber }
export const roomColor = (names: string[], name: string) => ROOM_COLORS[Math.max(0, names.indexOf(name)) % ROOM_COLORS.length]
