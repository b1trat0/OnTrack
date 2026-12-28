/**
 * The task API, described once. The backend validates requests with these
 * schemas and both apps take their types from them.
 *
 * Desktop users can run an old build, so add fields as optional and remove them
 * only once no client sends or reads them.
 */
import { z } from 'zod'

export const taskId = z.string().min(1).max(100)
export const taskStatus = z.enum(['todo', 'doing', 'done'])
export const taskPriority = z.enum(['low', 'medium', 'high', 'daily'])

const title = z.string().trim().min(1, 'Title is required').max(200)
const text = z.string().max(20_000)
const dueDate = z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD'), z.null()])

/** A task as the API returns it. */
export const task = z.object({
  id: z.string(),
  title: z.string(),
  text: z.string(),
  priority: taskPriority,
  status: taskStatus,
  position: z.number(),
  dueDate: z.string().nullable(),
  createdAt: z.string(),
  doneAt: z.string().nullable(),
})

/** POST /api/tasks */
export const createTask = z.object({
  id: taskId.optional(),
  title,
  text: text.optional().default(''),
  priority: taskPriority.optional().default('medium'),
  dueDate: dueDate.optional().default(null),
  createdAt: z.number().int().positive().optional().nullable(),
})

/** PATCH /api/tasks/:id */
export const updateTask = z.object({
  title: title.optional(),
  text: text.optional(),
  priority: taskPriority.optional(),
  dueDate: dueDate.optional(),
})

/** PATCH /api/tasks/:id/move */
export const moveTask = z.object({
  to: taskStatus,
  toIndex: z.number().int().min(0).optional(),
})

/** GET /api/tasks */
export const listTasksQuery = z.object({
  status: taskStatus.optional(),
})

export type Task = z.infer<typeof task>
export type TaskStatus = z.infer<typeof taskStatus>
export type TaskPriority = z.infer<typeof taskPriority>
export type CreateTaskInput = z.input<typeof createTask>
export type UpdateTaskInput = z.input<typeof updateTask>
