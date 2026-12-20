import { vi } from 'vitest'
import state from './fixtures/state.json'
import analytics from './fixtures/analytics.json'
import events from './fixtures/events.json'

// Recharts needs element sizes; jsdom has none.
class RO { observe() {} unobserve() {} disconnect() {} }
;(globalThis as any).ResizeObserver = RO
Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, value: 800 })
Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, value: 300 })

// A WebSocket that stays silent; the REST fixtures (captured from the real backend) supply the state.
class FakeWS { readyState = 1; onopen: any; onmessage: any; onclose: any; onerror: any; constructor() { setTimeout(() => this.onopen?.(), 0) } send() {} close() {} }
;(globalThis as any).WebSocket = FakeWS

vi.stubGlobal('fetch', vi.fn(async (url: string) => {
  const body = url.startsWith('/api/state') ? state : url.startsWith('/api/analytics') ? analytics : url.startsWith('/api/events') ? events
    : url.startsWith('/api/dsl/validate') ? { valid: true, issues: [], ast: state.rules.rules[0].ast, rules: [{ ...state.rules.rules[0].readable, depth: 1, nodes: 1 }] } : {}
  return new Response(JSON.stringify(body), { status: 200 })
}))

vi.mock('@monaco-editor/react', () => ({ default: (p: any) => <textarea data-testid="editor" value={p.value} onChange={e => p.onChange?.(e.target.value)} />, loader: { config() {} } }))
vi.mock('../monaco', () => ({ LANG: 'sbdsl', registerDsl() {}, monaco: { editor: { setModelMarkers() {} }, MarkerSeverity: { Error: 8 } } }))
