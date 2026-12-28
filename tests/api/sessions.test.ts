import { describe, expect, it } from 'vitest'
import { createUser, request, signIn, type Session } from './db'

const refresh = (session: Session) =>
  request('/api/auth/refresh', { method: 'POST', body: { refreshToken: session.refreshToken } })

async function twoDevices() {
  const user = await createUser()
  return {
    user,
    laptop: await signIn(user.email, user.password),
    phone: await signIn(user.email, user.password),
  }
}

describe('sessions', () => {
  it('keeps the first device signed in when a second one signs in', async () => {
    const { laptop, phone } = await twoDevices()
    expect((await refresh(laptop)).status).toBe(200)
    expect((await refresh(phone)).status).toBe(200)
  })

  it('spends a refresh token once', async () => {
    const { laptop } = await twoDevices()
    const statuses = (await Promise.all([refresh(laptop), refresh(laptop)])).map((r) => r.status)
    expect(statuses.sort()).toEqual([200, 401])
  })

  it('signs out one device only', async () => {
    const { laptop, phone } = await twoDevices()
    await request('/api/auth/signout', {
      method: 'POST',
      token: laptop.accessToken,
      body: { refreshToken: laptop.refreshToken },
    })
    expect((await refresh(laptop)).status).toBe(401)
    expect((await refresh(phone)).status).toBe(200)
  })

  it('signs out every device on password change', async () => {
    const { user, laptop, phone } = await twoDevices()
    const { changePassword } = await import('../../apps/backend/src/services/auth.service')
    const { db } = await import('./db')
    await changePassword(db, user.id, {
      currentPassword: user.password,
      newPassword: 'a-brand-new-password',
    })
    expect((await refresh(laptop)).status).toBe(401)
    expect((await refresh(phone)).status).toBe(401)
  })
})
