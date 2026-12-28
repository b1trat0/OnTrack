import { afterEach, describe, expect, it, vi } from 'vitest'
import { createVerifiedSession, db, request } from './db'

afterEach(() => vi.unstubAllGlobals())

async function paidUser() {
  const { user, session } = await createVerifiedSession()
  await db.subscription.create({ data: { userId: user.id, plan: 'pro', customerId: 'cus_test' } })
  const remove = () =>
    request('/api/auth/me', {
      method: 'DELETE',
      token: session.accessToken,
      body: { password: user.password },
    })
  return { userId: user.id, remove }
}

describe('account deletion', () => {
  it('deletes the Stripe customer before the account', async () => {
    const stripe = vi.fn(async () => Response.json({ id: 'cus_test', deleted: true }))
    vi.stubGlobal('fetch', stripe)
    const { userId, remove } = await paidUser()

    expect((await remove()).status).toBe(204)
    expect(String(stripe.mock.calls[0])).toContain('/v1/customers/cus_test')
    expect(await db.user.findUnique({ where: { id: userId } })).toBeNull()
  })

  it('keeps the account when Stripe fails', async () => {
    const error = { type: 'invalid_request_error', message: 'nope' }
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error }, { status: 400 })))
    const { userId, remove } = await paidUser()

    expect((await remove()).ok).toBe(false)
    expect(await db.user.findUnique({ where: { id: userId } })).not.toBeNull()
  })
})
