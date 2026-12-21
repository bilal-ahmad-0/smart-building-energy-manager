import Editor, { type OnMount } from '@monaco-editor/react'
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, ApiError } from '../api'
import { Empty, PageHeader, Toggle } from '../components/ui'
import { LANG, monaco, registerDsl } from '../monaco'
import { useStore } from '../store'
import type { AstNode, ParseIssue, ValidateResult } from '../types'

const TEMPLATE = `RULE MyRule {
  WHEN occupancy == true AND temperature > 27
  THEN fan ON;
}`

const NODE_STYLE: Record<string, string> = {
  Program: 'text-fg', Rule: 'text-accent', When: 'text-soft', Then: 'text-soft',
  And: 'text-soft', Or: 'text-soft', Not: 'text-soft', Comparison: 'text-muted', Action: 'text-soft',
}

function TreeNode({ node, depth = 0 }: { node: AstNode; depth?: number }) {
  const [open, setOpen] = useState(depth < 4)
  const [inspect, setInspect] = useState(false)
  const has = node.children.length > 0
  const res = node.result
  return (
    <div className="text-[13px]">
      <div className="flex items-center gap-1.5 rounded-[2px] px-1 py-0.5 hover:bg-raised/60">
        <button type="button" className="flex h-4 w-4 shrink-0 items-center justify-center text-muted hover:text-soft disabled:hover:text-muted"
          onClick={() => has && setOpen(!open)} aria-label="toggle" disabled={!has}>
          {has ? (open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />) : <span className="h-1 w-1 rounded-[1px] bg-faint" />}
        </button>
        <span className="font-mono text-2xs text-faint">{node.type}</span>
        <button type="button" className={`font-mono text-xs ${NODE_STYLE[node.type] ?? 'text-soft'}`} onClick={() => setInspect(!inspect)} title="Inspect node">{node.label}</button>
        {res !== undefined && (
          <span className={`inline-flex items-center gap-1 font-mono text-2xs ${res ? 'text-ok' : 'text-crit'}`}>
            <span className={`h-1.5 w-1.5 rounded-[1px] ${res ? 'bg-ok' : 'bg-crit'}`} />{res ? 'true' : 'false'}
          </span>
        )}
        {node.actual !== undefined && <span className="num text-2xs text-muted">actual={String(node.actual)}</span>}
      </div>
      {inspect && (
        <pre className="ml-6 mt-1 rounded-sm border border-line bg-bg p-2 font-mono text-2xs leading-[16px] text-muted">{JSON.stringify({ type: node.type, ...(node.props ?? {}), children: node.children.length }, null, 2)}</pre>
      )}
      {has && open && <div className="ml-3 border-l border-line pl-2">{node.children.map((c, i) => <TreeNode key={i} node={c} depth={depth + 1} />)}</div>}
    </div>
  )
}

type Tab = 'result' | 'ast' | 'readable' | 'test'

export default function Studio() {
  const { rules, toast } = useStore()
  const [selected, setSelected] = useState<string>('new')
  const [source, setSource] = useState(TEMPLATE)
  const [result, setResult] = useState<ValidateResult | null>(null)
  const [serverIssues, setServerIssues] = useState<ParseIssue[] | null>(null)
  const [validating, setValidating] = useState(false)
  const [tab, setTab] = useState<Tab>('result')
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null)
  const reqId = useRef(0)

  const [probe, setProbe] = useState({ occupancy: true, temperature: 30, target: 24, load: 40, power: 0 })
  const [probeResult, setProbeResult] = useState<{ matched: string[]; desired: { device: string; on: boolean; rule: string }[]; conflicts: string[]; traces: { rule: string; trace: AstNode }[] } | null>(null)
  const [probeError, setProbeError] = useState<string | null>(null)

  const validate = useCallback(async (text: string) => {
    const id = ++reqId.current
    setValidating(true)
    try {
      const r = await api<ValidateResult>('/api/dsl/validate', { method: 'POST', json: { source: text } })
      if (id === reqId.current) { setResult(r); setServerIssues(null) }
    } catch (e) {
      if (id === reqId.current) setResult({ valid: false, ast: null, rules: [], issues: [{ line: 1, column: 0, length: 1, stage: 'parser', severity: 'error', message: (e as Error).message }] })
    } finally { if (id === reqId.current) setValidating(false) }
  }, [])

  useEffect(() => {
    if (!source.trim()) { setResult({ valid: false, ast: null, rules: [], issues: [{ line: 1, column: 0, length: 1, stage: 'parser', severity: 'error', message: 'Source is empty' }] }); return }
    const t = setTimeout(() => validate(source), 350)
    return () => clearTimeout(t)
  }, [source, validate])

  // push issues into the editor as red squiggles
  useEffect(() => {
    const model = editorRef.current?.getModel()
    if (!model) return
    const issues = serverIssues ?? result?.issues ?? []
    monaco.editor.setModelMarkers(model, 'dsl', issues.map(i => ({
      severity: monaco.MarkerSeverity.Error, message: `[${i.stage}] ${i.message}`,
      startLineNumber: i.line, startColumn: i.column + 1, endLineNumber: i.line, endColumn: i.column + 1 + Math.max(1, i.length),
    })))
  }, [result, serverIssues])

  const select = (id: string) => {
    setSelected(id)
    setServerIssues(null)
    setProbeResult(null)
    setSource(id === 'new' ? TEMPLATE : rules.find(r => r.id === id)?.source ?? TEMPLATE)
  }

  const save = async () => {
    setSaving(true)
    try {
      if (selected === 'new') {
        const r = await api<{ rules: { id: string; name: string }[] }>('/api/rules', { method: 'POST', json: { source } })
        toast('ok', `Saved ${r.rules.map(x => x.name).join(', ')}`)
        if (r.rules.length === 1) setSelected(r.rules[0].id)
      } else {
        await api(`/api/rules/${selected}`, { method: 'PUT', json: { source } })
        toast('ok', 'Rule updated — agents use it from their next cycle')
      }
      setServerIssues(null)
    } catch (e) {
      const err = e as ApiError
      const detail = err.detail as { issues?: ParseIssue[] } | undefined
      if (detail?.issues?.length) setServerIssues(detail.issues)
      toast('error', err.message)
    } finally { setSaving(false) }
  }

  const toggle = async (id: string, enabled: boolean) => { try { await api(`/api/rules/${id}`, { method: 'PATCH', json: { enabled } }) } catch (e) { toast('error', (e as Error).message) } }
  const remove = async (id: string) => {
    try { await api(`/api/rules/${id}`, { method: 'DELETE' }); toast('ok', 'Rule deleted'); if (selected === id) select('new') } catch (e) { toast('error', (e as Error).message) }
    setConfirmDelete(null)
  }
  const move = async (idx: number, dir: -1 | 1) => {
    const ids = rules.map(r => r.id)
    const j = idx + dir
    if (j < 0 || j >= ids.length) return
    ;[ids[idx], ids[j]] = [ids[j], ids[idx]]
    try { await api('/api/rules-order', { method: 'POST', json: { ids } }) } catch (e) { toast('error', (e as Error).message) }
  }
  const restore = async () => { try { await api('/api/rules-defaults', { method: 'POST' }); toast('ok', 'Default rules restored'); select('new') } catch (e) { toast('error', (e as Error).message) } }

  const runProbe = async () => {
    setProbeError(null)
    try { setProbeResult(await api('/api/dsl/evaluate', { method: 'POST', json: { source, ...probe } })) }
    catch (e) { setProbeResult(null); setProbeError((e as Error).message) }
  }

  const issues = serverIssues ?? result?.issues ?? []
  const valid = !!result?.valid && !serverIssues
  const dirty = selected !== 'new' && source.trim() !== (rules.find(r => r.id === selected)?.source ?? '').trim()
  const tabs: [Tab, string][] = [['result', 'Result'], ['ast', 'AST explorer'], ['readable', 'Readable'], ['test', 'Dry run']]

  return (
    <div className="flex min-h-full flex-col xl:h-full xl:min-h-0 xl:overflow-hidden">
      <div className="px-4 pb-3 pt-4 md:px-5">
        <PageHeader title="Automation studio" meta={`${rules.length} rules · order is priority`}
          actions={<button className="btn" onClick={restore}>Restore defaults</button>} />
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 border-t border-line xl:grid-cols-[220px_minmax(0,1fr)_minmax(0,1fr)]">
        <aside className="flex min-h-0 flex-col border-b border-line xl:border-b-0 xl:border-r">
          <header className="flex min-h-[37px] items-center justify-between gap-2 border-b border-line px-3 py-1.5">
            <div className="flex items-baseline gap-2">
              <h2 className="text-sm font-medium text-fg">Rules</h2>
              <span className="text-2xs text-muted">top first</span>
            </div>
            <button className="btn btn-primary btn-sm" onClick={() => select('new')}>New</button>
          </header>
          <ul className="max-h-64 flex-1 divide-y divide-line/60 overflow-y-auto xl:max-h-none xl:min-h-0">
            {rules.length === 0 && <li><Empty title="No rules" hint="Agents will not change any device." /></li>}
            {rules.map((r, i) => (
              <li key={r.id} className={`cursor-pointer border-l-[3px] px-3 py-2.5 transition-colors duration-150 ${selected === r.id ? 'border-accent bg-accent/10' : 'border-transparent hover:bg-raised/50'}`} onClick={() => select(r.id)}>
                <div className="flex items-center justify-between gap-2">
                  <span className={`truncate text-sm font-medium ${r.enabled ? 'text-fg' : 'text-muted line-through'}`}>{r.name}</span>
                  <span onClick={e => e.stopPropagation()}><Toggle on={r.enabled} onChange={v => toggle(r.id, v)} label={`Enable ${r.name}`} /></span>
                </div>
                <div className="mt-1 truncate font-mono text-2xs text-muted" title={r.readable.sentence}>{r.readable.when} → {r.readable.then.join(', ')}</div>
                <div className="mt-1.5 flex items-center justify-between" onClick={e => e.stopPropagation()}>
                  <span className="flex gap-1">
                    <button type="button" className="btn btn-icon btn-sm" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up"><ArrowUp className="h-3 w-3" /></button>
                    <button type="button" className="btn btn-icon btn-sm" onClick={() => move(i, 1)} disabled={i === rules.length - 1} aria-label="Move down"><ArrowDown className="h-3 w-3" /></button>
                  </span>
                  {confirmDelete === r.id
                    ? <span className="flex gap-1"><button className="btn btn-danger btn-sm" onClick={() => remove(r.id)}>Confirm</button><button className="btn btn-sm" onClick={() => setConfirmDelete(null)}>Cancel</button></span>
                    : <button type="button" className="btn btn-icon btn-sm" onClick={() => setConfirmDelete(r.id)} aria-label="Delete rule"><Trash2 className="h-3 w-3" /></button>}
                </div>
              </li>
            ))}
          </ul>
        </aside>

        <section className="flex min-h-0 flex-col border-b border-line xl:border-b-0 xl:border-r">
          <header className="flex min-h-[37px] items-center justify-between gap-2 border-b border-line px-3 py-1.5">
            <div className="flex min-w-0 items-baseline gap-2">
              <h2 className="truncate text-sm font-medium text-fg">{selected === 'new' ? 'New rule' : `Editing ${rules.find(r => r.id === selected)?.name ?? ''}`}</h2>
              <span className="shrink-0 text-2xs text-muted">{validating ? 'Validating…' : valid ? 'Syntax OK' : 'Syntax errors'}</span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {dirty && <span className="text-2xs text-warn">Unsaved changes</span>}
              <button className="btn btn-primary btn-sm" disabled={!valid || saving || (selected !== 'new' && !dirty)} onClick={save}>{selected === 'new' ? 'Save rule' : 'Update rule'}</button>
            </div>
          </header>
          <div className="chrome-dark h-[320px] min-h-0 bg-bg xl:h-auto xl:flex-1">
            <Editor height="100%" language={LANG} theme="sb-dark" value={source} onChange={v => setSource(v ?? '')}
              beforeMount={registerDsl} onMount={ed => { editorRef.current = ed }}
              options={{ minimap: { enabled: false }, fontSize: 13, lineHeight: 20, fontFamily: '"IBM Plex Mono", ui-monospace, Consolas, monospace', scrollBeyondLastLine: false, lineNumbersMinChars: 3, padding: { top: 10 }, tabSize: 2, automaticLayout: true, renderLineHighlight: 'line' }} />
          </div>
          <div className="border-t border-line px-3 py-2 text-2xs leading-[17px] text-muted">
            <span className="text-soft">Sensors</span> occupancy, temperature, target, load (%), power (W) · <span className="text-soft">Devices</span> lights, fan, ac · <span className="text-soft">Operators</span> == != &lt; &lt;= &gt; &gt;= AND OR NOT ( )
          </div>
        </section>

        <section className="flex min-h-0 flex-col">
          <header className="flex min-h-[37px] items-center justify-between gap-2 border-b border-line px-3 py-1.5">
            <h2 className="text-sm font-medium text-fg">Parser output</h2>
            <div className="flex items-center gap-3">
              {tabs.map(([k, l]) => (
                <button key={k} onClick={() => setTab(k)}
                  className={`border-b-2 pb-0.5 text-xs transition-colors duration-100 ${tab === k ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-soft'}`}>{l}</button>
              ))}
            </div>
          </header>
          <div className="min-h-[280px] flex-1 overflow-y-auto p-3 xl:min-h-0">
            {tab === 'result' && (
              <div className="space-y-3">
                <div className={`flex items-start gap-2 border-l-2 py-0.5 pl-2.5 text-sm ${valid ? 'border-ok text-ok' : 'border-crit text-crit'}`}>
                  <span className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-[1px] ${valid ? 'bg-ok' : 'bg-crit'}`} />
                  <span>{valid ? `Grammar accepts the source — ${result?.rules.length} rule(s) parsed into an AST` : `Grammar rejects the source — ${issues.length} problem(s)`}</span>
                </div>
                {issues.map((i, k) => (
                  <div key={k} className="rounded-sm border border-line bg-bg p-2.5 text-sm">
                    <div className="flex items-center gap-2 text-xs text-muted">
                      <span className="h-1.5 w-1.5 rounded-[1px] bg-crit" />
                      <span>{i.stage}</span>
                      <span className="num">line {i.line}, col {i.column + 1}</span>
                    </div>
                    <div className="mt-1 text-soft">{i.message}</div>
                  </div>
                ))}
                {valid && result?.rules.map(r => (
                  <div key={r.name} className="flex items-baseline justify-between gap-3 border-b border-line/60 pb-2 text-sm">
                    <span className="font-medium text-fg">{r.name}</span>
                    <span className="text-2xs text-muted">condition depth {r.depth} · {r.nodes} condition node(s)</span>
                  </div>
                ))}
              </div>
            )}
            {tab === 'ast' && (valid && result?.ast ? <TreeNode node={result.ast} /> : <Empty title="No AST" hint="The rule must parse before the abstract syntax tree can be built." />)}
            {tab === 'readable' && (valid && result ? (
              <div className="divide-y divide-line rounded-sm border border-line bg-bg">
                {result.rules.map(r => (
                  <div key={r.name} className="p-3">
                    <div className="text-sm font-medium text-fg">{r.name}</div>
                    <div className="mt-2 text-2xs text-muted">Conditions</div>
                    <div className="num mt-0.5 text-xs text-soft">{r.when}</div>
                    <div className="mt-2 text-2xs text-muted">Actions</div>
                    <ul className="num mt-0.5 text-xs text-soft">{r.then.map(a => <li key={a}>→ {a}</li>)}</ul>
                    <div className="mt-2 text-sm text-soft">{r.sentence}</div>
                  </div>
                ))}
              </div>
            ) : <Empty title="Nothing to show" hint="The rule must parse first." />)}
            {tab === 'test' && (
              <div className="space-y-3">
                <p className="text-xs text-muted">Run the AST through the backend rule engine with hypothetical sensor values. No device is switched.</p>
                <div className="grid grid-cols-2 gap-2.5">
                  <label>
                    <span className="mb-1 block text-2xs text-muted">Occupancy</span>
                    <select className="input" value={String(probe.occupancy)} onChange={e => setProbe({ ...probe, occupancy: e.target.value === 'true' })}>
                      <option value="true">occupied</option><option value="false">empty</option>
                    </select>
                  </label>
                  {([['temperature', 'Temperature (°C)'], ['target', 'Target (°C)'], ['load', 'Load (%)'], ['power', 'Power (W)']] as const).map(([k, label]) => (
                    <label key={k}>
                      <span className="mb-1 block text-2xs text-muted">{label}</span>
                      <input className="input" type="number" value={probe[k]} onChange={e => setProbe({ ...probe, [k]: Number(e.target.value) })} />
                    </label>
                  ))}
                </div>
                <button className="btn btn-primary" disabled={!valid} onClick={runProbe}>Evaluate</button>
                {probeError && <div className="text-sm text-crit">{probeError}</div>}
                {probeResult && (
                  <div className="space-y-2 border-t border-line pt-3">
                    <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
                      <span className="text-muted">Matched</span>
                      {probeResult.matched.length
                        ? <span className="num text-xs text-accent">{probeResult.matched.join(', ')}</span>
                        : <span className="text-muted">no rule</span>}
                    </div>
                    {probeResult.desired.map(d => (
                      <div key={d.device} className="font-mono text-xs">
                        <span className="text-muted">→ </span>
                        <span className="text-fg">{d.device}</span>{' '}
                        <span className={d.on ? 'text-soft' : 'text-muted'}>{d.on ? 'ON' : 'OFF'}</span>{' '}
                        <span className="text-muted">({d.rule})</span>
                      </div>
                    ))}
                    {probeResult.conflicts.map(c => <div key={c} className="text-xs text-warn">{c}</div>)}
                    {probeResult.traces.map(t => (
                      <div key={t.rule} className="rounded-sm border border-line bg-bg p-2">
                        <div className="mb-1 text-2xs text-muted">Evaluation trace — {t.rule}</div>
                        <TreeNode node={t.trace} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
