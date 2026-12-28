import { afterEach, expect, it, vi } from 'vitest'
import { signIn } from '../../apps/web/src/global/repositories/auth.repository'

afterEach(() => vi.unstubAllGlobals())

it('shows the server message for a wrong password', async () => {
  const error = { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' }
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error }, { status: 401 })))
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  vi.stubGlobal('window', { location: { protocol: 'http:' }, dispatchEvent: () => true })

  await expect(signIn('a@b.test', 'nope')).rejects.toThrow('Invalid email or password.')
})
