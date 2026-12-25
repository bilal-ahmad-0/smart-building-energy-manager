import { useEffect, useState, type ReactNode } from 'react'
import { api, ApiError } from '../api'
import { ErrorBox, PageHeader, Spinner } from '../components/ui'
import { useStore } from '../store'
import type { Settings as S } from '../types'

function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-soft">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-xs text-crit">{error}</span> : hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  )
}

function num(v: string) { return v === '' ? NaN : Number(v) }

function validate(s: S): Record<string, string> {
  const e: Record<string, string> = {}
  const range = (k: string, v: number, lo: number, hi: number, unit = '') => { if (!Number.isFinite(v) || v < lo || v > hi) e[k] = `Must be between ${lo} and ${hi}${unit}` }
  range('power_limit_w', s.power_limit_w, 100, 100000, ' W')
  range('lights_w', s.device_ratings.lights_w, 0.1, 20000, ' W'); range('fan_w', s.device_ratings.fan_w, 0.1, 20000, ' W'); range('ac_w', s.device_ratings.ac_w, 0.1, 20000, ' W')
  range('simulation_speed', s.simulation_speed, 0.25, 10, '×')
  range('ambient_min_c', s.ambient_min_c, 0, 50, '°C'); range('ambient_max_c', s.ambient_max_c, 0, 50, '°C')
  if (!e.ambient_min_c && !e.ambient_max_c && s.ambient_min_c >= s.ambient_max_c) e.ambient_max_c = 'Must be higher than the minimum'
  range('occupancy_change_prob', s.occupancy_change_prob, 0, 0.5)
  range('warning_threshold_pct', s.warning_threshold_pct, 10, 99, '%'); range('critical_threshold_pct', s.critical_threshold_pct, 11, 100, '%')
  if (!e.warning_threshold_pct && !e.critical_threshold_pct && s.warning_threshold_pct >= s.critical_threshold_pct) e.critical_threshold_pct = 'Must be higher than the warning threshold'
  range('retry_cooldown_ticks', s.retry_cooldown_ticks, 1, 120); range('manual_hold_seconds', s.manual_hold_seconds, 0, 600, ' s')
  s.rooms.forEach((r, i) => {
    range(`r${i}.target`, r.target_temperature_c, 16, 30, '°C'); range(`r${i}.init`, r.initial_temperature_c, 10, 45, '°C')
    range(`r${i}.bias`, r.occupancy_bias, 0, 1); range(`r${i}.heat`, r.heat_factor, 0, 3)
  })
  return e
}

export default function Settings() {
  const { settings, simulation, loaded, error, refresh, toast } = useStore()
  const [form, setForm] = useState<S | null>(null)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [serverErr, setServerErr] = useState<string | null>(null)

  useEffect(() => { if (settings && !dirty) setForm(structuredClone(settings)) }, [settings, dirty])
  if (error && !loaded) return <ErrorBox message={error} onRetry={refresh} />
  if (!form || !settings) return <Spinner />
  const errs = validate(form)
  const invalid = Object.keys(errs).length > 0
  const edit = (fn: (s: S) => void) => { const c = structuredClone(form); fn(c); setForm(c); setDirty(true); setServerErr(null) }

  const save = async () => {
    setSaving(true)
    try { await api('/api/settings', { method: 'PUT', json: form }); setDirty(false); toast('ok', 'Settings applied') }
    catch (e) { setServerErr((e as ApiError).message); toast('error', 'Settings rejected by the server') } finally { setSaving(false) }
  }
  const sim = async (a: string) => { try { await api(`/api/simulation/${a}`, { method: 'POST' }) } catch (e) { toast('warn', (e as Error).message) } }
  const n = (k: string, v: number, set: (s: S, x: number) => void, props: { step?: number; min?: number; max?: number } = {}) => (
    <input className="input" aria-invalid={!!errs[k]} type="number" value={Number.isNaN(v) ? '' : v} step={props.step ?? 1} min={props.min} max={props.max} onChange={e => edit(s => set(s, num(e.target.value)))} />
  )

  return (
    <div className="max-w-4xl pb-4">
      <PageHeader title="Settings" actions={<>
        {dirty && <span className="mr-1 text-xs text-warn">Unsaved changes</span>}
        <button className="btn" disabled={!dirty} onClick={() => { setDirty(false); setForm(structuredClone(settings)) }}>Discard</button>
        <button className="btn btn-primary" disabled={!dirty || invalid || saving} onClick={save}>Apply settings</button>
      </>} />

      {serverErr && <div className="mb-3"><ErrorBox message={serverErr} /></div>}

      <div className="space-y-5">
        <section className="grid gap-4 border-t border-line pt-4 md:grid-cols-[176px_minmax(0,1fr)] md:gap-6">
          <div>
            <h2 className="text-sm font-medium text-fg">Simulation control</h2>
            <p className="mt-1 text-xs text-muted">State: {simulation.state} · tick {simulation.tick}</p>
          </div>
          <div>
            <div className="flex flex-wrap gap-1.5">
              <button className="btn btn-primary" disabled={simulation.state !== 'stopped'} onClick={() => sim('start')}>Start</button>
              <button className="btn" disabled={simulation.state !== 'running'} onClick={() => sim('pause')}>Pause</button>
              <button className="btn" disabled={simulation.state !== 'paused'} onClick={() => sim('resume')}>Resume</button>
              <button className="btn btn-danger" onClick={() => sim('reset')}>Reset</button>
            </div>
            <p className="mt-2 text-xs leading-[18px] text-muted">Reset stops the simulation, switches all devices off, clears history and events and restores each room's initial conditions. The rules are kept.</p>
          </div>
        </section>

        <section className="grid gap-4 border-t border-line pt-4 md:grid-cols-[176px_minmax(0,1fr)] md:gap-6">
          <div>
            <h2 className="text-sm font-medium text-fg">Building power</h2>
            <p className="mt-1 text-xs text-muted">Shared budget enforced by the central controller.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Power limit (W)" error={errs.power_limit_w} hint="Lowering it sheds devices if needed">{n('power_limit_w', form.power_limit_w, (s, v) => (s.power_limit_w = v), { step: 100 })}</Field>
            <Field label="Warning threshold (%)" error={errs.warning_threshold_pct}>{n('warning_threshold_pct', form.warning_threshold_pct, (s, v) => (s.warning_threshold_pct = v))}</Field>
            <Field label="Critical threshold (%)" error={errs.critical_threshold_pct} hint="Fans and ACs are refused above this load">{n('critical_threshold_pct', form.critical_threshold_pct, (s, v) => (s.critical_threshold_pct = v))}</Field>
          </div>
        </section>

        <section className="grid gap-4 border-t border-line pt-4 md:grid-cols-[176px_minmax(0,1fr)] md:gap-6">
          <div>
            <h2 className="text-sm font-medium text-fg">Device power ratings</h2>
            <p className="mt-1 text-xs text-muted">Draw of each device while on.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Lights (W)" error={errs.lights_w}>{n('lights_w', form.device_ratings.lights_w, (s, v) => (s.device_ratings.lights_w = v))}</Field>
            <Field label="Fan (W)" error={errs.fan_w}>{n('fan_w', form.device_ratings.fan_w, (s, v) => (s.device_ratings.fan_w = v))}</Field>
            <Field label="Air conditioner (W)" error={errs.ac_w}>{n('ac_w', form.device_ratings.ac_w, (s, v) => (s.device_ratings.ac_w = v))}</Field>
          </div>
        </section>

        <section className="grid gap-4 border-t border-line pt-4 md:grid-cols-[176px_minmax(0,1fr)] md:gap-6">
          <div>
            <h2 className="text-sm font-medium text-fg">Simulation</h2>
            <p className="mt-1 text-xs text-muted">Speed, temperature range and occupancy behaviour.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Speed (×)" error={errs.simulation_speed} hint="Ticks per second">{n('simulation_speed', form.simulation_speed, (s, v) => (s.simulation_speed = v), { step: 0.25 })}</Field>
            <Field label="Occupancy change probability" error={errs.occupancy_change_prob} hint="Per room per tick (0–0.5)">{n('occupancy_change_prob', form.occupancy_change_prob, (s, v) => (s.occupancy_change_prob = v), { step: 0.01 })}</Field>
            <Field label="Ambient minimum (°C)" error={errs.ambient_min_c}>{n('ambient_min_c', form.ambient_min_c, (s, v) => (s.ambient_min_c = v))}</Field>
            <Field label="Ambient maximum (°C)" error={errs.ambient_max_c}>{n('ambient_max_c', form.ambient_max_c, (s, v) => (s.ambient_max_c = v))}</Field>
          </div>
        </section>

        <section className="grid gap-4 border-t border-line pt-4 md:grid-cols-[176px_minmax(0,1fr)] md:gap-6">
          <div>
            <h2 className="text-sm font-medium text-fg">Agent behaviour</h2>
            <p className="mt-1 text-xs text-muted">How agents react to rejections and manual control.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Retry cooldown (ticks)" error={errs.retry_cooldown_ticks} hint="Wait after a rejected ON request">{n('retry_cooldown_ticks', form.retry_cooldown_ticks, (s, v) => (s.retry_cooldown_ticks = v))}</Field>
            <Field label="Manual hold (seconds)" error={errs.manual_hold_seconds} hint="Agents leave manually set devices alone">{n('manual_hold_seconds', form.manual_hold_seconds, (s, v) => (s.manual_hold_seconds = v))}</Field>
          </div>
        </section>

        <section className="border-t border-line pt-4">
          <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 className="text-sm font-medium text-fg">Rooms</h2>
            <p className="text-xs text-muted">Room names are fixed; initial values apply on the next reset.</p>
          </div>
          <div className="overflow-x-auto rounded-sm border border-line bg-panel">
            <table className="w-full min-w-[680px]">
              <thead>
                <tr>
                  <th className="th">Room</th>
                  <th className="th">Target (°C)</th>
                  <th className="th">Initial (°C)</th>
                  <th className="th">Starts occupied</th>
                  <th className="th">Occupancy bias</th>
                  <th className="th">Heat factor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {form.rooms.map((r, i) => (
                  <tr key={r.name}>
                    <td className="td font-medium text-fg">{r.name}</td>
                    <td className="td w-[112px]">{n(`r${i}.target`, r.target_temperature_c, (s, v) => (s.rooms[i].target_temperature_c = v))}</td>
                    <td className="td w-[112px]">{n(`r${i}.init`, r.initial_temperature_c, (s, v) => (s.rooms[i].initial_temperature_c = v), { step: 0.5 })}</td>
                    <td className="td">
                      <input type="checkbox" className="mt-1.5 h-3.5 w-3.5 accent-accent" aria-label={`${r.name} starts occupied`} checked={r.initial_occupancy}
                        onChange={e => edit(s => (s.rooms[i].initial_occupancy = e.target.checked))} />
                    </td>
                    <td className="td w-[112px]">{n(`r${i}.bias`, r.occupancy_bias, (s, v) => (s.rooms[i].occupancy_bias = v), { step: 0.05 })}</td>
                    <td className="td w-[112px]">{n(`r${i}.heat`, r.heat_factor, (s, v) => (s.rooms[i].heat_factor = v), { step: 0.1 })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {Object.keys(errs).filter(k => k.startsWith('r')).length > 0 && <p className="mt-2 text-xs text-crit">Some room values are out of range.</p>}
        </section>
      </div>
    </div>
  )
}
