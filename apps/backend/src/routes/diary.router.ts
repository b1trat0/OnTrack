import { Hono } from 'hono'
import { createMiddleware } from 'hono/factory'
import { authVerify } from '../middleware/auth'
import { authRateLimit } from '../middleware/rate-limit'
import * as ctrl from '../controllers/diary.controller'

/** Limits password guesses without limiting ordinary saves. */
const limitPasswordAttempts = createMiddleware(async (c, next) => {
  const body = await c.req.json().catch(() => null)
  return body?.password ? authRateLimit(c, next) : next()
})

const diaryRouter = new Hono()
diaryRouter.use('*', authVerify)

diaryRouter.get('/', ctrl.handleListDiary)
diaryRouter.post('/', ctrl.handleCreateDiary)
diaryRouter.post('/unlock', authRateLimit, ctrl.handleUnlockDiary)
diaryRouter.patch('/:id', limitPasswordAttempts, ctrl.handleUpdateDiary)
diaryRouter.delete('/:id', limitPasswordAttempts, ctrl.handleDeleteDiary)

export default diaryRouter