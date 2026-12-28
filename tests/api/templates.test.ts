import { describe, expect, it } from 'vitest'
import { createVerifiedSession, request } from './db'

describe('templates', () => {
  it('does not rewrite templates on every request', async () => {
    const { session } = await createVerifiedSession()
    const load = async () =>
      (await (await request('/api/templates', { token: session.accessToken })).json()).data

    const first = await load()
    const second = await load()

    expect(first).toHaveLength(3)
    expect(second).toEqual(first)
  })
})
