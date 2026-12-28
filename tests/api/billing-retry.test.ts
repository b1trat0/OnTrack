import Stripe from 'stripe'
import { afterEach, describe, expect, it, vi } from 'vitest'
import app from '../../apps/backend/src/index'
import { createUser, db } from './db'
import { TEST_ENV } from './env'

afterEach(() => vi.unstubAllGlobals())

describe('stripe webhook retry', () => {
  it('processes the retry of an event that failed the first time', async () => {
    const user = await createUser()
    const payload = JSON.stringify({
      id: 'evt_retry',
      object: 'event',
      type: 'checkout.session.completed',
      data: { object: { subscription: 'sub_retry', client_reference_id: user.id } },
    })
    const signature = new Stripe('sk_test_dummy').webhooks.generateTestHeaderString({
      payload,
      secret: TEST_ENV.STRIPE_WEBHOOK_SECRET,
    })
    const deliver = () =>
      app.request(
        '/api/billing/webhook',
        { method: 'POST', headers: { 'stripe-signature': signature }, body: payload },
        TEST_ENV
      )

    vi.stubGlobal('fetch', async () =>
      Response.json({ error: { message: 'down' } }, { status: 400 })
    )
    expect((await deliver()).status).toBe(500)

    vi.stubGlobal('fetch', async () =>
      Response.json({
        id: 'sub_retry',
        customer: 'cus_retry',
        status: 'active',
        metadata: {},
        items: { data: [{ price: { id: TEST_ENV.STRIPE_PRICE_PRO_MONTHLY } }] },
      })
    )
    expect((await deliver()).status).toBe(200)
    expect((await db.subscription.findUnique({ where: { userId: user.id } }))?.plan).toBe('pro')
  })
})
