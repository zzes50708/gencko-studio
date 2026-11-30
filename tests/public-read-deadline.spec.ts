import { afterEach, describe, expect, it, vi } from 'vitest'
import { withRetry } from '../utils/supabase-retry'

afterEach(() => vi.useRealTimers())

describe('public read deadlines', () => {
  it('a stalled credential or network read releases the loading state and aborts the request', async () => {
    vi.useFakeTimers()
    let signal: AbortSignal | undefined
    const task = withRetry(
      (value) => {
        signal = value
        return new Promise(() => {})
      },
      { retries: 0, timeoutMs: 100 }
    )
    await vi.advanceTimersByTimeAsync(101)
    const result = await task
    expect(result.data).toBeNull()
    expect(result.error).toBeInstanceOf(Error)
    expect(signal?.aborted).toBe(true)
  })
  it('a retry receives a new live signal and an earlier timeout cannot cancel the successful attempt', async () => {
    vi.useFakeTimers()
    let attempts = 0
    const signals: AbortSignal[] = []
    const task = withRetry(
      (signal) => {
        signals.push(signal)
        return ++attempts === 1
          ? new Promise(() => {})
          : Promise.resolve({ data: ['ready'], error: null })
      },
      { retries: 1, timeoutMs: 100, baseDelay: 1 }
    )
    await vi.advanceTimersByTimeAsync(300)
    expect((await task).data).toEqual(['ready'])
    expect(signals).toHaveLength(2)
    expect(signals[0]).not.toBe(signals[1])
    expect(signals.every((signal) => signal.aborted)).toBe(true)
  })
})
