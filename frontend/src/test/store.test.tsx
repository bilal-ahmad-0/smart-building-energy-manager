import { act, cleanup, render } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { StoreProvider } from '../store'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

function countSockets() {
  const opened: unknown[] = []
  vi.stubGlobal('WebSocket', class { readyState = 1; constructor() { opened.push(this) } send() {} close() {} })
  return opened
}
const settle = () => act(() => new Promise<void>(r => setTimeout(r, 50)))

it('opens a single live connection under StrictMode', async () => {
  const opened = countSockets()
  render(<StrictMode><StoreProvider>x</StoreProvider></StrictMode>)
  await settle()
  expect(opened).toHaveLength(1)
})

it('does not connect if unmounted before the first load finishes', async () => {
  const opened = countSockets()
  render(<StoreProvider>x</StoreProvider>).unmount()
  await settle()
  expect(opened).toHaveLength(0)
})
