import { afterEach, describe, expect, it, vi } from 'vitest'
import app from '../../apps/backend/src/index'
import { buildGmailState } from '../../apps/backend/src/lib/gmail-oauth-state'
import { createUser, db } from './db'
import { TEST_ENV } from './env'

const env = {
  ...TEST_ENV,
  GOOGLE_CLIENT_ID: 'id',
  GOOGLE_CLIENT_SECRET: 'secret',
  GOOGLE_REDIRECT_URI: 'http://localhost/api/auth/gmail/callback',
}

afterEach(() => vi.unstubAllGlobals())

describe('gmail callback', () => {
  it('saves the connected account', async () => {
    const user = await createUser()
    vi.stubGlobal('fetch', async (url: string) =>
      url.includes('/token')
        ? Response.json({ access_token: 'a', refresh_token: 'r', expires_in: 3600 })
        : Response.json({ email: 'me@gmail.test', email_verified: true })
    )
    const state = await buildGmailState(user.id, 'nonce-1', env.JWT_SECRET)

    const response = await app.request(
      `/api/auth/gmail/callback?code=c&state=${state}`,
      { headers: { Cookie: 'gmail_oauth_nonce=nonce-1' } },
      env
    )

    expect(response.headers.get('location')).toContain('gmail=connected')
    expect(await db.integrationAccount.count({ where: { userId: user.id } })).toBe(1)
  })
})
