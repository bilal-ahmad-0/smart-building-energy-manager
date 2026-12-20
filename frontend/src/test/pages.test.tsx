import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import App from '../App'

async function open(path: string) {
  const utils = render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
  await waitFor(() => expect(screen.queryByText(/Connecting to the building|^Loading/)).toBeNull(), { timeout: 8000 })
  return utils
}

describe('every page renders real backend data without crashing', () => {
  it('Overview', async () => {
    await open('/')
    expect(await screen.findByText('Live power consumption')).toBeTruthy()
    expect(screen.getAllByText('Laboratory').length).toBeGreaterThan(0)
    expect(screen.getByText('Budget utilisation')).toBeTruthy()
  })
  it('Building Monitor', async () => {
    await open('/building')
    expect(await screen.findByText('Floor plan')).toBeTruthy()
    expect(screen.getByText('Manual device control')).toBeTruthy()
  })
  it('Agent Control Center', async () => {
    await open('/agents')
    expect((await screen.findAllByText(/agent-/)).length).toBeGreaterThan(2)
    expect(screen.getByText('Run contention scenario')).toBeTruthy()
  })
  it('Automation Studio', async () => {
    await open('/studio')
    expect(await screen.findByText('Parser output')).toBeTruthy()
    expect(await screen.findByText(/Grammar accepts the source/)).toBeTruthy()
  })
  it('Energy Analytics', async () => {
    await open('/analytics')
    expect(await screen.findByText('Historical power consumption')).toBeTruthy()
    expect(screen.getByText('Approved vs rejected requests')).toBeTruthy()
  })
  it('Event Center', async () => {
    await open('/events')
    expect(await screen.findByText('Event type')).toBeTruthy()
    await waitFor(() => expect(document.querySelectorAll('tbody tr').length).toBeGreaterThan(3))
  })
  it('System Settings', async () => {
    await open('/settings')
    expect(await screen.findByText('Building power')).toBeTruthy()
    expect(screen.getByText('Apply settings')).toBeTruthy()
  })
})
