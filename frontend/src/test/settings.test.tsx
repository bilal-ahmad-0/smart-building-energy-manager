import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import state from './fixtures/state.json'

afterEach(cleanup)

async function openSettings() {
  vi.mocked(fetch).mockClear()
  render(<MemoryRouter initialEntries={['/settings']}><App /></MemoryRouter>)
  await screen.findByText('Building power')
}
const inputs = () => screen.getAllByRole('spinbutton') as HTMLInputElement[]
const apply = () => screen.getByText('Apply settings') as HTMLButtonElement

describe('Settings form', () => {
  it('sends every edited field to the server', async () => {
    await openSettings()
    // In page order. Each value is valid and differs from the fixture.
    const values = [2500, 70, 90, 25, 65, 1100, 2, 0.1, 20, 35, 8, 45, 22, 25.5, 0.5, 1.2, 21, 26.5, 0.6, 1.5, 25, 22.5, 0.4, 1.1]
    expect(inputs()).toHaveLength(values.length)
    values.forEach((v, i) => fireEvent.change(inputs()[i], { target: { value: String(v) } }))
    expect(inputs().map(i => Number(i.value))).toEqual(values)
    state.settings.rooms.forEach(r => fireEvent.click(screen.getByLabelText(`${r.name} starts occupied`)))

    fireEvent.click(apply())
    await screen.findByText('Settings applied')
    const put = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === 'PUT')!
    expect(put[0]).toBe('/api/settings')
    const room = (name: string, occupied: boolean, [target, initial, bias, heat]: number[]) => ({
      name, target_temperature_c: target, initial_temperature_c: initial, initial_occupancy: occupied, occupancy_bias: bias, heat_factor: heat,
    })
    expect(JSON.parse(put[1]!.body as string)).toEqual({
      power_limit_w: 2500, warning_threshold_pct: 70, critical_threshold_pct: 90,
      device_ratings: { lights_w: 25, fan_w: 65, ac_w: 1100 },
      simulation_speed: 2, occupancy_change_prob: 0.1, ambient_min_c: 20, ambient_max_c: 35,
      retry_cooldown_ticks: 8, manual_hold_seconds: 45,
      rooms: [
        room('Office', false, values.slice(12, 16)),
        room('Laboratory', false, values.slice(16, 20)),
        room('Conference Room', true, values.slice(20, 24)),
      ],
    })
  })

  it('blocks applying an out-of-range value', async () => {
    await openSettings()
    fireEvent.change(inputs()[0], { target: { value: '50' } })
    expect(await screen.findByText('Must be between 100 and 100000 W')).toBeTruthy()
    expect(apply().disabled).toBe(true)
  })

  it('Discard restores the saved values', async () => {
    await openSettings()
    fireEvent.change(inputs()[0], { target: { value: '2500' } })
    expect(inputs()[0].value).toBe('2500')
    fireEvent.click(screen.getByText('Discard'))
    await waitFor(() => expect(inputs()[0].value).toBe('3000'))
  })
})
