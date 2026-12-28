import { describe, expect, it, vi } from 'vitest'
import { runAgent } from '../../apps/backend/src/services/agent.runner'
import { getEntitlements } from '../../apps/backend/src/services/entitlements.service'
import { createUser, db } from './db'
import { TEST_ENV } from './env'

vi.mock('../../apps/backend/src/services/ai.service', () => ({
  generateWithLLM: async () => ({ text: 'done', usage: { inputTokens: 1, outputTokens: 1 } }),
}))

const env = { ...TEST_ENV, OPENROUTER_API_KEY: 'test-key' }

async function setup() {
  const user = await createUser()
  const { dailyRuns } = await getEntitlements(db, user.id)
  const makeAgent = () =>
    db.agent.create({
      data: { userId: user.id, name: 'A', role: 'r', icon: 'i', color: 'c', description: 'd' },
    })
  const [first, ...rest] = await Promise.all([makeAgent(), makeAgent(), makeAgent()])
  const spend = (count: number) =>
    db.agentRun.createMany({
      data: Array.from({ length: count }, () => ({ userId: user.id, agentId: first!.id })),
    })
  return { userId: user.id, dailyRuns, agents: [first!, ...rest], spend }
}

describe('usage limits', () => {
  it('lets only one of several parallel runs take the last slot', async () => {
    const { userId, dailyRuns, agents, spend } = await setup()
    await spend(dailyRuns - 1)

    const results = await Promise.allSettled(agents.map((a) => runAgent(db, userId, a.id, env)))

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
  })

  it('still counts runs after their agent is deleted', async () => {
    const { userId, dailyRuns, agents, spend } = await setup()
    await spend(dailyRuns)
    await db.agent.delete({ where: { id: agents[0]!.id } })

    await expect(runAgent(db, userId, agents[1]!.id, env)).rejects.toThrow('Daily run limit')
  })
})
