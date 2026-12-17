import { describe, expect, it, jest } from '@jest/globals'

import { NovaIdempotency } from './nova-idempotency'

describe('生成请求幂等缓存', () => {
  it('同一请求 ID 只执行一次并复用结果', async () => {
    const cache = new NovaIdempotency()
    const operation = jest.fn(() => Promise.resolve('image'))
    expect(await cache.run('member:run-1', operation)).toBe('image')
    expect(await cache.run('member:run-1', operation)).toBe('image')
    expect(operation).toHaveBeenCalledTimes(1)
  })

  it('并发重复请求共享同一个进行中的调用', async () => {
    const cache = new NovaIdempotency()
    let release: (value: string) => void = () => undefined
    const operation = jest.fn(() => new Promise<string>((resolve) => {
      release = resolve
    }))
    const first = cache.run('member:run-2', operation)
    const second = cache.run('member:run-2', operation)
    release('done')
    await expect(Promise.all([first, second])).resolves.toEqual(['done', 'done'])
    expect(operation).toHaveBeenCalledTimes(1)
  })

  it('不同请求 ID 互不影响', async () => {
    const cache = new NovaIdempotency()
    const operation = jest.fn(() => Promise.resolve('image'))
    await cache.run('member:run-3', operation)
    await cache.run('member:run-4', operation)
    expect(operation).toHaveBeenCalledTimes(2)
  })

  it('失败的请求不缓存，允许重试', async () => {
    const cache = new NovaIdempotency()
    const failing = jest.fn(() => Promise.reject(new Error('upstream')))
    await expect(cache.run('member:run-5', failing)).rejects.toThrow('upstream')
    await expect(cache.run('member:run-5', failing)).rejects.toThrow('upstream')
    expect(failing).toHaveBeenCalledTimes(2)
    expect(cache.size).toBe(0)
  })

  it('超过 TTL 后重新执行', async () => {
    jest.useFakeTimers()
    try {
      const cache = new NovaIdempotency(1000)
      const operation = jest.fn(() => Promise.resolve('image'))
      await cache.run('member:run-6', operation)
      jest.setSystemTime(Date.now() + 1500)
      await cache.run('member:run-6', operation)
      expect(operation).toHaveBeenCalledTimes(2)
    }
    finally {
      jest.useRealTimers()
    }
  })
})
