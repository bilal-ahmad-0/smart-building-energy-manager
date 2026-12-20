import Editor, { type OnMount } from '@monaco-editor/react'
import { AlertTriangle, ArrowDown, ArrowUp, CheckCircle2, ChevronDown, ChevronRight, FlaskConical, Plus, RotateCcw, Save, Trash2, XCircle } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, ApiError } from '../api'
import { Badge, Card, Empty, PageHeader, Toggle } from '../components/ui'
import { LANG, monaco, registerDsl } from '../monaco'
import { useStore } from '../store'
import type { AstNode, ParseIssue, ValidateResult } from '../types'

const TEMPLATE = `RULE MyRule {
  WHEN occupancy == true AND temperature > 27
  THEN fan ON;
}`

const NODE_STYLE: Record<string, string> = {
  Program: 'text-white', Rule: 'text-accent', When: 'text-violet-300', Then: 'text-ok',
  And: 'text-warn', Or: 'text-warn', Not: 'text-pink-300', Comparison: 'text-soft', Action: 'text-ok',
}

function TreeNode({ node, depth = 0 }: { node: AstNode; depth?: number }) {
  const [open, setOpen] = useState(depth < 4)
  const [inspect, setInspect] = useState(false)
  const has = node.children.length > 0
  const res = node.result
  return (
    <div className="text-sm">
      <div className="group flex items-center gap-1.5 rounded px-1 py-0.5 hover:bg-raised">
        <button className="w-4 text-muted" onClick={() => has && setOpen(!open)} aria-label="toggle">
          {has ? (open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />) : <span className="ml-1.5 inline-block h-1 w-1 rounded-full bg-muted/50" />}
        </button>
        <span className="rounded border border-line bg-bg px-1 text-[10px] uppercase text-muted">{node.type}</span>
        <button className={`font-mono ${NODE_STYLE[node.type] ?? 'text-soft'}`} onClick={() => setInspect(!inspect)} title="Inspect node">{node.label}</button>
        {res !== undefined && <Badge tone={res ? 'ok' : 'crit'}>{res ? 'true' : 'false'}</Badge>}
        {node.actual !== undefined && <span className="font-mono text-[11px] text-muted">actual={String(node.actual)}</span>}
      </div>
      {inspect && (
        <pre className="ml-8 mt-1 rounded border border-line bg-bg p-2 font-mono text-[11px] text-muted">{JSON.stringify({ type: node.type, ...(node.props ?? {}), children: node.children.length }, null, 2)}</pre>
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

  return (
    <>
      <PageHeader title="Automation Studio" description="Write rules in the SmartBuilding DSL. Every edit is parsed by the real ANTLR grammar in the backend; the AST you see is the one the agents execute."
        actions={<button className="btn" onClick={restore}><RotateCcw className="h-3.5 w-3.5" /> Restore defaults</button>} />
      <div className="grid gap-4 xl:grid-cols-[280px_minmax(0,1fr)_minmax(0,1fr)]">
        <Card title="Rules" subtitle="Order = priority (top wins)" pad={false} actions={<button className="btn btn-primary" onClick={() => select('new')}><Plus className="h-3.5 w-3.5" /> New</button>}>
          <ul className="max-h-[640px] divide-y divide-line/60 overflow-y-auto">
            {rules.length === 0 && <li><Empty title="No rules" hint="Agents will not change any device." /></li>}
            {rules.map((r, i) => (
              <li key={r.id} className={`cursor-pointer px-3 py-2.5 ${selected === r.id ? 'bg-accent/10' : 'hover:bg-raised/60'}`} onClick={() => select(r.id)}>
                <div className="flex items-center justify-between gap-2">
                  <span className={`truncate text-sm font-medium ${r.enabled ? 'text-white' : 'text-muted line-through'}`}>{r.name}</span>
                  <span onClick={e => e.stopPropagation()}><Toggle on={r.enabled} onChange={v => toggle(r.id, v)} label={`Enable ${r.name}`} /></span>
                </div>
                <div className="mt-1 truncate font-mono text-[11px] text-muted" title={r.readable.sentence}>{r.readable.when} → {r.readable.then.join(', ')}</div>
                <div className="mt-1.5 flex items-center justify-between" onClick={e => e.stopPropagation()}>
                  <span className="flex gap-1">
                    <button className="btn !px-1.5 !py-0.5" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up"><ArrowUp className="h-3 w-3" /></button>
                    <button className="btn !px-1.5 !py-0.5" onClick={() => move(i, 1)} disabled={i === rules.length - 1} aria-label="Move down"><ArrowDown className="h-3 w-3" /></button>
                  </span>
                  {confirmDelete === r.id
                    ? <span className="flex gap-1"><button className="btn btn-danger !py-0.5" onClick={() => remove(r.id)}>Confirm</button><button className="btn !py-0.5" onClick={() => setConfirmDelete(null)}>Cancel</button></span>
                    : <button className="btn !px-1.5 !py-0.5" onClick={() => setConfirmDelete(r.id)} aria-label="Delete rule"><Trash2 className="h-3 w-3" /></button>}
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card title={selected === 'new' ? 'New rule' : `Editing ${rules.find(r => r.id === selected)?.name ?? ''}`}
          subtitle={validating ? 'Validating with ANTLR…' : valid ? 'Grammar accepts this source' : 'Syntax problems found'} pad={false}
          actions={<div className="flex items-center gap-2">
            {dirty && <Badge tone="warn">unsaved</Badge>}
            <button className="btn btn-primary" disabled={!valid || saving || (selected !== 'new' && !dirty)} onClick={save}><Save className="h-3.5 w-3.5" /> {selected === 'new' ? 'Save rule' : 'Update rule'}</button>
          </div>}>
          <div className="h-[420px] border-b border-line">
            <Editor height="100%" language={LANG} theme="sb-dark" value={source} onChange={v => setSource(v ?? '')}
              beforeMount={registerDsl} onMount={ed => { editorRef.current = ed }}
              options={{ minimap: { enabled: false }, fontSize: 13, fontFamily: 'JetBrains Mono, Consolas, monospace', scrollBeyondLastLine: false, lineNumbersMinChars: 3, padding: { top: 12 }, tabSize: 2, automaticLayout: true, renderLineHighlight: 'line' }} />
          </div>
          <div className="p-3 text-xs text-muted">
            <span className="text-soft">Sensors:</span> occupancy (true/false), temperature, target, load (%), power (W) · <span className="text-soft">Devices:</span> lights, fan, ac · <span className="text-soft">Operators:</span> == != &lt; &lt;= &gt; &gt;= AND OR NOT ( )
          </div>
        </Card>

        <Card title="Parser output" pad={false}
          actions={<div className="flex gap-1 rounded-lg border border-line bg-bg p-0.5 text-xs">
            {([['result', 'Result'], ['ast', 'AST explorer'], ['readable', 'Readable'], ['test', 'Dry run']] as [Tab, string][]).map(([k, l]) => (
              <button key={k} onClick={() => setTab(k)} className={`rounded-md px-2 py-1 ${tab === k ? 'bg-accent/15 text-accent' : 'text-muted hover:text-soft'}`}>{l}</button>
            ))}
          </div>}>
          <div className="max-h-[560px] min-h-[300px] overflow-y-auto p-4">
            {tab === 'result' && (
              <div className="space-y-3">
                <div className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${valid ? 'border-ok/30 bg-ok/10 text-ok' : 'border-crit/30 bg-crit/10 text-crit'}`}>
                  {valid ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                  {valid ? `Grammar accepts the source — ${result?.rules.length} rule(s) parsed into an AST` : `Grammar rejects the source — ${issues.length} problem(s)`}
                </div>
                {issues.map((i, k) => (
                  <div key={k} className="rounded-lg border border-line bg-bg p-2.5 text-sm">
                    <div className="flex items-center gap-2"><AlertTriangle className="h-3.5 w-3.5 text-crit" /><Badge tone="crit">{i.stage}</Badge><span className="font-mono text-xs text-muted">line {i.line}, col {i.column + 1}</span></div>
                    <div className="mt-1 text-soft">{i.message}</div>
                  </div>
                ))}
                {valid && result?.rules.map(r => (
                  <div key={r.name} className="rounded-lg border border-line bg-bg p-3 text-sm">
                    <div className="font-medium text-white">{r.name}</div>
                    <div className="mt-1 text-xs text-muted">condition depth {r.depth} · {r.nodes} condition node(s)</div>
                  </div>
                ))}
              </div>
            )}
            {tab === 'ast' && (valid && result?.ast ? <TreeNode node={result.ast} /> : <Empty title="No AST" hint="Fix the syntax errors to see the abstract syntax tree built from the parse tree." />)}
            {tab === 'readable' && (valid && result ? (
              <div className="space-y-3">{result.rules.map(r => (
                <div key={r.name} className="rounded-lg border border-line bg-bg p-3">
                  <div className="font-medium text-white">{r.name}</div>
                  <div className="mt-2 text-xs uppercase text-muted">Conditions</div><div className="font-mono text-sm text-warn">{r.when}</div>
                  <div className="mt-2 text-xs uppercase text-muted">Actions</div>
                  <ul className="font-mono text-sm text-ok">{r.then.map(a => <li key={a}>→ {a}</li>)}</ul>
                  <div className="mt-2 text-sm text-soft">{r.sentence}</div>
                </div>))}</div>
            ) : <Empty title="Nothing to show" hint="The rule must parse first." />)}
            {tab === 'test' && (
              <div className="space-y-3">
                <p className="text-xs text-muted">Run the AST through the backend rule engine against hypothetical sensor values. No device is touched.</p>
                <div className="grid grid-cols-2 gap-2">
                  <label><span className="label">Occupancy</span>
                    <select className="input" value={String(probe.occupancy)} onChange={e => setProbe({ ...probe, occupancy: e.target.value === 'true' })}><option value="true">occupied</option><option value="false">empty</option></select></label>
                  {(['temperature', 'target', 'load', 'power'] as const).map(k => (
                    <label key={k}><span className="label">{k}</span><input className="input" type="number" value={probe[k]} onChange={e => setProbe({ ...probe, [k]: Number(e.target.value) })} /></label>
                  ))}
                </div>
                <button className="btn btn-primary" disabled={!valid} onClick={runProbe}><FlaskConical className="h-3.5 w-3.5" /> Evaluate</button>
                {probeError && <div className="text-sm text-crit">{probeError}</div>}
                {probeResult && (
                  <div className="space-y-2">
                    <div className="text-sm">Matched: {probeResult.matched.length ? probeResult.matched.map(m => <Badge key={m} tone="ok">{m}</Badge>) : <span className="text-muted">no rule</span>}</div>
                    {probeResult.desired.map(d => <div key={d.device} className="font-mono text-sm text-ok">→ {d.device} {d.on ? 'ON' : 'OFF'} <span className="text-muted">({d.rule})</span></div>)}
                    {probeResult.conflicts.map(c => <div key={c} className="text-xs text-warn">{c}</div>)}
                    {probeResult.traces.map(t => <div key={t.rule} className="rounded-lg border border-line bg-bg p-2"><div className="mb-1 text-xs text-muted">Evaluation trace — {t.rule}</div><TreeNode node={t.trace} /></div>)}
                  </div>
                )}
              </div>
            )}
          </div>
        </Card>
      </div>
    </>
  )
}
