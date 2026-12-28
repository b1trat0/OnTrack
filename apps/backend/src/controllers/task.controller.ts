import type { Context } from 'hono'
import {
  createTask,
  listTasksQuery,
  moveTask,
  taskId as idSchema,
  updateTask,
  type Task,
} from '@ontrack/contract'
import type { Task as TaskRow } from '../generated/prisma/client'
import { prismaClient } from '../db'
import { fail, ok } from '../lib/http'
import { handle, validateBody, validateQuery } from '../lib/validate'
import * as tasksService from '../services/task.service'

const badParam = (c: Context) => fail(c, 'VALIDATION', 'Invalid task id', 400)

/** The compiler checks this against the contract the web app reads. */
const toWire = (row: TaskRow): Task => ({
  id: row.id,
  title: row.title,
  text: row.text,
  priority: row.priority,
  status: row.status,
  position: row.position,
  dueDate: row.dueDate,
  createdAt: row.createdAt.toISOString(),
  doneAt: row.doneAt?.toISOString() ?? null,
})

export const handleListTasks = (c: Context) =>
  handle(c, async () => {
    const query = validateQuery(c, listTasksQuery)
    if (!query.ok) return query.response
    const db = prismaClient(c.env)
    const tasks = await tasksService.listTasks(db, c.get('userId'), query.data.status)
    return ok(c, tasks.map(toWire))
  })

export const handleCreateTask = (c: Context) =>
  handle(c, async () => {
    const body = await validateBody(c, createTask)
    if (!body.ok) return body.response
    const db = prismaClient(c.env)
    const task = await tasksService.createTask(db, c.get('userId'), body.data)
    return ok(c, toWire(task), 201)
  })

export const handleUpdateTask = (c: Context) =>
  handle(c, async () => {
    const taskId = idGuard(c, c.req.param('id'))
    if (!taskId) return badParam(c)
    const body = await validateBody(c, updateTask)
    if (!body.ok) return body.response
    const db = prismaClient(c.env)
    const task = await tasksService.updateTask(db, c.get('userId'), taskId, body.data)
    return ok(c, toWire(task))
  })

export const handleMoveTask = (c: Context) =>
  handle(c, async () => {
    const taskId = idGuard(c, c.req.param('id'))
    if (!taskId) return badParam(c)
    const body = await validateBody(c, moveTask)
    if (!body.ok) return body.response
    const db = prismaClient(c.env)
    const task = await tasksService.moveTask(db, c.get('userId'), taskId, body.data)
    return ok(c, toWire(task!))
  })

export const handleDeleteTask = (c: Context) =>
  handle(c, async () => {
    const taskId = idGuard(c, c.req.param('id'))
    if (!taskId) return badParam(c)
    const db = prismaClient(c.env)
    await tasksService.deleteTask(db, c.get('userId'), taskId)
  })

function idGuard(_c: Context, raw: string | undefined): string | null {
  if (!raw) return null
  const parsed = idSchema.safeParse(raw)
  return parsed.success ? parsed.data : null
}