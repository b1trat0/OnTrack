import { afterEach, expect, it, vi } from 'vitest'
import { ensureFreshSession } from '../../apps/web/src/global/lib/api'

afterEach(() => vi.unstubAllGlobals())

function stub(fetch: () => Promise<Response>) {
  const store = new Map([['ontrack-refresh-token', 'token']])
  vi.stubGlobal('fetch', vi.fn(fetch))
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  })
  vi.stubGlobal('window', { location: { protocol: 'http:' }, dispatchEvent: () => true })
  return store
}

it.each([
  ['offline', () => Promise.reject(new TypeError('Failed to fetch'))],
  ['a server error', async () => new Response('', { status: 500 })],
])('keeps the session when refresh hits %s', async (_name, fetch) => {
  const store = stub(fetch)
  await expect(ensureFreshSession(true)).rejects.toThrow('Cannot reach the server')
  expect(store.has('ontrack-refresh-token')).toBe(true)
})

it('ends the session when the server rejects the token', async () => {
  const store = stub(async () => new Response('', { status: 401 }))
  await expect(ensureFreshSession(true)).resolves.toBe(false)
  expect(store.has('ontrack-refresh-token')).toBe(false)
})
