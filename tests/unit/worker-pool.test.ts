import { describe, it, expect, vi } from 'vitest'
import { WorkerPool } from '../../src/protocol/worker-pool.js'

describe('WorkerPool', () => {
  it('executes a single task successfully', async () => {
    const pool = new WorkerPool(2)
    const result = await pool.dispatchOne({
      taskId: 'task-1',
      processId: 'proc-1',
      execute: async () => ({ answer: 42 }),
    })
    expect(result.success).toBe(true)
    expect(result.taskId).toBe('task-1')
    expect(result.output).toEqual({ answer: 42 })
    expect(result.durationMs).toBeGreaterThanOrEqual(0)
  })

  it('returns failure result when task throws', async () => {
    const pool = new WorkerPool(2)
    const result = await pool.dispatchOne({
      taskId: 'task-bad',
      processId: 'proc-1',
      execute: async () => { throw new Error('task failed') },
    })
    expect(result.success).toBe(false)
    expect(result.error).toBe('task failed')
  })

  it('dispatches multiple tasks', async () => {
    const pool = new WorkerPool(3)
    const tasks = [1, 2, 3].map(i => ({
      taskId: `task-${i}`,
      processId: 'proc-1',
      execute: async () => i * 10,
    }))
    const results = await pool.dispatch(tasks)
    expect(results).toHaveLength(3)
    expect(results.every(r => r.success)).toBe(true)
    const outputs = results.map(r => r.output).sort()
    expect(outputs).toEqual([10, 20, 30])
  })

  it('respects maxConcurrency', async () => {
    const maxConcurrency = 2
    const pool = new WorkerPool(maxConcurrency)
    let peak = 0
    let current = 0

    const tasks = Array.from({ length: 6 }, (_, i) => ({
      taskId: `task-${i}`,
      processId: 'proc-1',
      execute: async () => {
        current++
        peak = Math.max(peak, current)
        await new Promise(resolve => setTimeout(resolve, 20))
        current--
        return i
      },
    }))

    await pool.dispatch(tasks)
    expect(peak).toBeLessThanOrEqual(maxConcurrency)
  })

  it('tracks active task count', async () => {
    const pool = new WorkerPool(2)
    const inflightPromise = pool.dispatchOne({
      taskId: 'long-task',
      processId: 'proc-1',
      execute: () => new Promise(resolve => setTimeout(() => resolve('done'), 50)),
    })
    // Give the pool a tick to start the task
    await new Promise(resolve => setTimeout(resolve, 5))
    expect(pool.getActiveTasks()).toBe(1)
    await inflightPromise
    // Yield to microtask queue so .finally() can decrement activeCount
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(pool.getActiveTasks()).toBe(0)
  })

  it('handles all tasks failing gracefully', async () => {
    const pool = new WorkerPool(2)
    const tasks = [1, 2].map(i => ({
      taskId: `task-${i}`,
      processId: 'proc-1',
      execute: async () => { throw new Error(`error ${i}`) },
    }))
    const results = await pool.dispatch(tasks)
    expect(results.every(r => !r.success)).toBe(true)
  })

  it('records duration in milliseconds', async () => {
    const pool = new WorkerPool(1)
    const result = await pool.dispatchOne({
      taskId: 't',
      processId: 'p',
      execute: () => new Promise(resolve => setTimeout(() => resolve('ok'), 30)),
    })
    expect(result.durationMs).toBeGreaterThanOrEqual(25)
  })
})
