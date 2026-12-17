interface Entry {
  expires: number
  value?: unknown
  pending?: Promise<unknown>
}

/**
 * 生成请求的短时幂等缓存。
 *
 * 桌面端在令牌过期时会自动重试一次同一请求；若上游其实已经受理，
 * 重试会造成二次生成与二次计费。客户端按节点运行 ID 发送
 * X-Nova-Request-Id，这里按会员 + 请求 ID 去重：
 * - 并发重复请求共享同一个进行中的 Promise；
 * - 已完成的结果在 TTL 内直接复用；
 * - 失败的请求不缓存，允许重试。
 *
 * 仅进程内有效，多副本部署时需要换成共享存储。
 */
export class NovaIdempotency {
  private readonly entries = new Map<string, Entry>()

  constructor(private readonly ttlMs = 60_000, private readonly limit = 8) {}

  async run<T>(key: string, operation: () => Promise<T>): Promise<T> {
    const now = Date.now()
    this.evict(now)
    const existing = this.entries.get(key)
    if (existing && existing.expires > now) {
      if (existing.pending) return existing.pending as Promise<T>
      return existing.value as T
    }
    const entry: Entry = { expires: now + this.ttlMs }
    const pending = operation()
      .then((value) => {
        entry.value = value
        entry.pending = undefined
        return value
      })
      .catch((error) => {
        this.entries.delete(key)
        throw error
      })
    entry.pending = pending
    this.entries.set(key, entry)
    return pending
  }

  get size() {
    return this.entries.size
  }

  private evict(now: number) {
    for (const [key, entry] of this.entries) {
      if (!entry.pending && entry.expires <= now) this.entries.delete(key)
    }
    for (const [key, entry] of this.entries) {
      if (this.entries.size <= this.limit) break
      if (!entry.pending) this.entries.delete(key)
    }
  }
}
