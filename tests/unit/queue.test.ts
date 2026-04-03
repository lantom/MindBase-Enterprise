import { describe, it, expect, vi } from 'vitest'
import { TaskQueue } from '../../src/protocol/queue.js'
import type { DatabaseQueries } from '../../src/types.js'

function makeDb(overrides: Partial<DatabaseQueries['queue']> = {}): DatabaseQueries {
  return {
    queue: {
      enqueue: vi.fn().mockResolvedValue(undefined),
      dequeue: vi.fn().mockResolvedValue(null),
      dequeueBatch: vi.fn().mockResolvedValue([]),
      ...overrides,
    },
  } as unknown as DatabaseQueries
}

describe('TaskQueue', () => {
  it('enqueues a task with default priority', async () => {
    const db = makeDb()
    const q = new TaskQueue(db)
    await q.enqueue('task-1', 'proc-1')
    expect(db.queue.enqueue).toHaveBeenCalledWith('task-1', 'proc-1', 0)
  })

  it('enqueues a task with explicit priority', async () => {
    const db = makeDb()
    const q = new TaskQueue(db)
    await q.enqueue('task-2', 'proc-2', 5)
    expect(db.queue.enqueue).toHaveBeenCalledWith('task-2', 'proc-2', 5)
  })

  it('dequeues null when queue is empty', async () => {
    const db = makeDb({ dequeue: vi.fn().mockResolvedValue(null) })
    const q = new TaskQueue(db)
    const result = await q.dequeue()
    expect(result).toBeNull()
  })

  it('dequeues a task when available', async () => {
    const db = makeDb({
      dequeue: vi.fn().mockResolvedValue({ taskId: 'task-1', processId: 'proc-1' }),
    })
    const q = new TaskQueue(db)
    const result = await q.dequeue()
    expect(result).toEqual({ taskId: 'task-1', processId: 'proc-1' })
  })

  it('dequeues a batch of tasks', async () => {
    const batch = [
      { taskId: 'task-1', processId: 'proc-1' },
      { taskId: 'task-2', processId: 'proc-1' },
    ]
    const db = makeDb({ dequeueBatch: vi.fn().mockResolvedValue(batch) })
    const q = new TaskQueue(db)
    const result = await q.dequeueBatch(2)
    expect(result).toEqual(batch)
    expect(db.queue.dequeueBatch).toHaveBeenCalledWith(2)
  })

  it('returns empty array when batch is empty', async () => {
    const db = makeDb()
    const q = new TaskQueue(db)
    const result = await q.dequeueBatch(5)
    expect(result).toEqual([])
  })
})
