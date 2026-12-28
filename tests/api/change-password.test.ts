import { describe, expect, it } from 'vitest'
import { createVerifiedSession, request, signIn } from './db'

describe('change password', () => {
  it('requires a session and switches to the new password', async () => {
    const { user, session } = await createVerifiedSession()
    const body = { currentPassword: user.password, newPassword: 'a-brand-new-password' }

    const anonymous = await request('/api/auth/password', { method: 'PATCH', body })
    expect(anonymous.status).toBe(401)

    const response = await request('/api/auth/password', {
      method: 'PATCH',
      token: session.accessToken,
      body,
    })
    expect(response.status).toBe(204)
    await expect(signIn(user.email, body.newPassword)).resolves.toBeTruthy()
  })
})
