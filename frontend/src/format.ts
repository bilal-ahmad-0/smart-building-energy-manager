export const watts = (w: number) => (Math.abs(w) >= 1000 ? `${(w / 1000).toFixed(2)} kW` : `${Math.round(w)} W`)
export const temp = (t: number) => `${t.toFixed(1)}°C`
export const clock = (t: number) => new Date(t * 1000).toLocaleTimeString([], { hour12: false })
export const pct = (x: number) => `${Math.round(x)}%`
export const deviceLabel = (d: string) => (d === 'ac' ? 'AC' : d === 'fan' ? 'Fan' : 'Lights')
export const levelColor = (utilPct: number, warn = 80, crit = 95) => (utilPct >= crit ? '#f87171' : utilPct >= warn ? '#fbbf24' : '#34d399')
export const ROOM_COLORS = ['#38bdf8', '#a78bfa', '#f472b6', '#fb923c', '#2dd4bf', '#facc15']
export const DEVICE_COLORS: Record<string, string> = { ac: '#38bdf8', fan: '#a78bfa', lights: '#fbbf24' }
export const roomColor = (names: string[], name: string) => ROOM_COLORS[Math.max(0, names.indexOf(name)) % ROOM_COLORS.length]
