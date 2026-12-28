import { afterEach, describe, expect, it, vi } from 'vitest'
import { createVerifiedSession, db, request } from './db'

afterEach(() => vi.unstubAllGlobals())

describe('checkout', () => {
  it('sends an existing subscriber to the billing portal', async () => {
    const { user, session } = await createVerifiedSession()
    await db.subscription.create({
      data: { userId: user.id, plan: 'pro', status: 'active', customerId: 'cus_1', subscriptionId: 'sub_1' },
    })
    const calls: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      calls.push(String(url))
      return Response.json({ url: 'https://billing.stripe.com/p/test' })
    })

    const response = await request('/api/billing/checkout', {
      method: 'POST',
      token: session.accessToken,
      body: { interval: 'monthly' },
    })

    expect((await response.json()).data.url).toBe('https://billing.stripe.com/p/test')
    expect(calls.join()).not.toContain('checkout/sessions')
  })
})
