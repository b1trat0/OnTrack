import { describe, expect, it } from 'vitest'
import { createVerifiedSession, db, request } from './db'

describe('concurrent task creation', () => {
  it('keeps every card', async () => {
    const { user, session } = await createVerifiedSession()
    const responses = await Promise.all(
      Array.from({ length: 8 }, (_, index) =>
        request('/api/tasks', {
          method: 'POST',
          token: session.accessToken,
          body: { title: `Task ${index}` },
        })
      )
    )

    expect(responses.map((response) => response.status)).toEqual(Array(8).fill(201))
    expect(await db.task.count({ where: { userId: user.id } })).toBe(8)
  })
})
