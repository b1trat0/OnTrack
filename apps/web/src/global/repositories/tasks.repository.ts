import { api } from '../lib/api'
import type { CreateTaskInput, Task, TaskStatus, UpdateTaskInput } from '@ontrack/contract'

export type TaskDto = Task

export async function listTasks(): Promise<TaskDto[]> {
  return api<TaskDto[]>('/api/tasks')
}

export async function createTask(input: CreateTaskInput): Promise<TaskDto> {
  return api<TaskDto>('/api/tasks', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function updateTask(id: string, patch: UpdateTaskInput): Promise<TaskDto> {
  return api<TaskDto>(`/api/tasks/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  })
}

export async function moveTask(id: string, to: TaskStatus, toIndex?: number): Promise<TaskDto> {
  return api<TaskDto>(`/api/tasks/${encodeURIComponent(id)}/move`, {
    method: 'PATCH',
    body: JSON.stringify({ to, ...(toIndex !== undefined ? { toIndex } : {}) }),
  })
}

export async function deleteTask(id: string): Promise<void> {
  await api<void>(`/api/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' })
}