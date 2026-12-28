import { describe, expect, it } from 'vitest'
import { createVerifiedSession, db, request } from './db'

async function hiddenEntry() {
  const { user, session } = await createVerifiedSession()
  const entry = await db.diaryEntry.create({
    data: { userId: user.id, date: '2026-12-01', title: 'Private', content: 'secret', hidden: true },
  })
  return { token: session.accessToken, id: entry.id }
}

describe('diary lock', () => {
  it('leaves hidden text out of the account export', async () => {
    const { token } = await hiddenEntry()
    const response = await request('/api/auth/export', { token })
    expect(response.status).toBe(200)
    expect(await response.text()).not.toContain('secret')
  })

  it('limits password guesses', async () => {
    const { token, id } = await hiddenEntry()
    const statuses: number[] = []
    for (let attempt = 0; attempt < 16; attempt++) {
      const response = await request('/api/diary/unlock', {
        method: 'POST',
        token,
        headers: { 'X-Forwarded-For': 'guesser' },
        body: { id, password: 'wrong' },
      })
      statuses.push(response.status)
    }
    expect(statuses.at(-1)).toBe(429)
  })
})
