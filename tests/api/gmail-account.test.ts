import { describe, expect, it } from 'vitest'
import { connectGmail } from '../../apps/backend/src/services/integrations.service'
import { createUser, db } from './db'
import { TEST_ENV } from './env'

const tokens = { access_token: 'a', refresh_token: 'r', expires_in: 3600, token_type: 'Bearer' }

describe('gmail account', () => {
  it('replaces the previous account when a different one connects', async () => {
    const user = await createUser()
    for (const email of ['old@gmail.test', 'new@gmail.test']) {
      await connectGmail(db, user.id, tokens, email, TEST_ENV.INTEGRATION_ENCRYPTION_KEY)
    }

    const rows = await db.integrationAccount.findMany({ where: { userId: user.id } })
    expect(rows.map((row) => row.email)).toEqual(['new@gmail.test'])
  })
})
