import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api } from './api'
import type { Agent, Building, EventItem, Hold, Sample, Settings, Simulation, StoredRule } from './types'

interface Toast { id: number; kind: 'ok' | 'warn' | 'error'; text: string }

interface Store {
  connected: boolean
  loaded: boolean
  error: string | null
  simulation: Simulation
  settings: Settings | null
  building: Building | null
  holds: Hold[]
  agents: Agent[]
  rules: StoredRule[]
  events: EventItem[]
  history: Sample[]
  health: boolean
  toasts: Toast[]
  toast: (kind: Toast['kind'], text: string) => void
  refresh: () => Promise<void>
}

const Ctx = createContext<Store | null>(null)
export const useStore = () => {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore outside provider')
  return s
}

const MAX_HISTORY = 600
const MAX_EVENTS = 600

export function StoreProvider({ children }: { children: ReactNode }) {
  const [connected, setConnected] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [simulation, setSimulation] = useState<Simulation>({ state: 'stopped', tick: 0, speed: 1 })
  const [settings, setSettings] = useState<Settings | null>(null)
  const [building, setBuilding] = useState<Building | null>(null)
  const [holds, setHolds] = useState<Hold[]>([])
  const [agents, setAgents] = useState<Agent[]>([])
  const [rules, setRules] = useState<StoredRule[]>([])
  const [events, setEvents] = useState<EventItem[]>([])
  const [history, setHistory] = useState<Sample[]>([])
  const [health, setHealth] = useState(true)
  const [toasts, setToasts] = useState<Toast[]>([])
  const toastId = useRef(0)

  const toast = useCallback((kind: Toast['kind'], text: string) => {
    const id = ++toastId.current
    setToasts(t => [...t.slice(-3), { id, kind, text }])
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 4500)
  }, [])

  const applyFull = useCallback((d: any) => {
    setSimulation(d.simulation)
    setSettings(d.settings)
    setBuilding(d.building)
    setHolds(d.holds ?? [])
    setAgents(d.agents ?? [])
    setRules(d.rules?.rules ?? [])
    setEvents([...(d.events ?? [])].reverse())
    setHistory(d.history ?? [])
    setHealth(d.health?.power_invariant_ok ?? true)
    setLoaded(true)
    setError(null)
  }, [])

  const refresh = useCallback(async () => {
    try { applyFull(await api('/api/state')) } catch (e) { setError((e as Error).message) }
  }, [applyFull])

  useEffect(() => {
    let ws: WebSocket | null = null
    let closed = false
    let retry = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    let ping: ReturnType<typeof setInterval> | undefined

    const connect = () => {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws'
      ws = new WebSocket(`${proto}://${location.host}/ws`)
      ws.onopen = () => {
        retry = 0
        setConnected(true)
        ping = setInterval(() => ws?.readyState === 1 && ws.send('ping'), 15000)
      }
      ws.onmessage = ev => {
        const msg = JSON.parse(ev.data) as { type: string; data: any }
        const d = msg.data
        switch (msg.type) {
          case 'hello': case 'reset': applyFull(d); break
          case 'tick':
            setBuilding(d.building); setHolds(d.holds ?? [])
            setSimulation(s => ({ ...s, tick: d.tick }))
            setHistory(h => [...h.slice(-(MAX_HISTORY - 1)), d.sample])
            break
          case 'building': setBuilding(d); break
          case 'agent': setAgents(a => a.some(x => x.agent_id === d.agent_id) ? a.map(x => x.agent_id === d.agent_id ? d : x) : [...a, d]); break
          case 'event': setEvents(e => [d, ...e].slice(0, MAX_EVENTS)); break
          case 'rules': setRules(d.rules); break
          case 'simulation': setSimulation(d); break
          case 'settings': setSettings(d); break
        }
      }
      ws.onclose = () => {
        setConnected(false)
        clearInterval(ping)
        if (closed) return
        const delay = Math.min(5000, 500 * 2 ** retry++)
        timer = setTimeout(connect, delay)
      }
      ws.onerror = () => ws?.close()
    }
    refresh().finally(() => { if (!closed) connect() })
    return () => { closed = true; clearTimeout(timer); clearInterval(ping); ws?.close() }
  }, [applyFull, refresh])

  const value = useMemo<Store>(() => ({
    connected, loaded, error, simulation, settings, building, holds, agents, rules, events, history, health, toasts, toast, refresh,
  }), [connected, loaded, error, simulation, settings, building, holds, agents, rules, events, history, health, toasts, toast, refresh])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
