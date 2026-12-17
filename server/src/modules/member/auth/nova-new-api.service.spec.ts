import { afterEach, describe, expect, it, jest } from '@jest/globals'

import { NovaNewApiService, quotaExhausted } from './nova-new-api.service'
import { AppEntity } from '../../appcenter/entities/app.entity'
import type { SubPlanEntity } from '../../subscription/entities/sub-plan.entity'
import { SubscriptionEntity } from '../../subscription/entities/subscription.entity'

function fixture() {
  jest.replaceProperty(process, 'env', {
    ...process.env,
    NOVA_APP_KEY: 'nova',
    NOVA_NEW_API_URL: 'https://wallet.example.test',
    NOVA_NEW_API_ADMIN_TOKEN: 'test-admin-token',
    NOVA_NEW_API_ACCOUNT_SECRET: 'x'.repeat(32),
    NOVA_NEW_API_QUOTA_PER_CREDIT: '5000',
    NOVA_NEW_API_PLANS: '{"plan":{"image":"legacy-image","agent":"legacy-agent","quota":100000}}',
  })
  const query = jest.fn(() => Promise.resolve([{ credited: 2, pending: 1, reconciliation: 1 }]))
  const getRepository = jest.fn((entity: unknown) => entity === AppEntity
    ? { findOneBy: () => Promise.resolve({ id: 'nova-app' }) }
    : { existsBy: () => Promise.resolve(true) })
  const fetch = jest.spyOn(globalThis, 'fetch')
  return { service: new NovaNewApiService({ query, getRepository } as never), query, fetch }
}

afterEach(() => {
  jest.restoreAllMocks()
})

describe('NOVA 套餐模型与会员钱包', () => {
  it('未保存的套餐沿用旧模型，保存后允许单独关闭入口', () => {
    const { service } = fixture()
    const plan = { id: 'plan', novaImageGroup: null, novaLlmGroup: null, novaImageModel: 'saved-image', novaAgentModel: null, novaModelsConfigured: false } as SubPlanEntity
    expect(service.planContent(plan)).toEqual({ imageGroup: null, llmGroup: null, image: 'saved-image', agent: 'legacy-agent' })
    expect(service.planContent({ ...plan, novaModelsConfigured: true })).toEqual({ imageGroup: null, llmGroup: null, image: 'saved-image', agent: null })
  })

  it('读取余额和累计用量只发起管理员查询，响应只包含运营数据', async () => {
    const { service, fetch } = fixture()
    fetch.mockImplementationOnce((input) => {
      const username = new URL(input instanceof Request ? input.url : input).searchParams.get('keyword')
      return Promise.resolve(Response.json({
        success: true,
        data: { items: [{ id: 1, username, quota: 50000, used_quota: 2500, status: 1, access_token: 'server-only' }] },
      }))
    })
    await expect(service.walletSnapshot('member', ['nova-app'])).resolves.toEqual({
      status: 'ready', balance: 10, used: 0.5, credited: 2, pending: 1, reconciliation: 1,
    })
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch.mock.calls[0][1]?.method).toBe('GET')
  })

  it('未授权的应用范围不读取台账和钱包', async () => {
    const { service, query, fetch } = fixture()
    await expect(service.walletSnapshot('member', ['other-app'])).resolves.toBeNull()
    expect(query).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('New API 读取失败仍返回可对账的本地状态', async () => {
    const { service, fetch } = fixture()
    fetch.mockRejectedValueOnce(new Error('unavailable'))
    await expect(service.walletSnapshot('member', null)).resolves.toEqual({
      status: 'unavailable', balance: null, used: null, credited: 2, pending: 1, reconciliation: 1,
    })
  })

  it('订阅到期时返回 403 续订提示，而不是额度未就绪', async () => {
    fixture()
    const getRepository = jest.fn((entity: unknown) => entity === SubscriptionEntity
      ? { findOneBy: () => Promise.resolve({ appId: 'nova-app', memberId: 'member', expireAt: new Date(Date.now() - 1000) }) }
      : { findOneBy: () => Promise.resolve({ id: 'nova-app' }), existsBy: () => Promise.resolve(true) })
    const service = new NovaNewApiService({ getRepository, query: jest.fn(), createQueryRunner: jest.fn() } as never)
    await expect(service.access('nova-app', 'member', 'image')).rejects.toThrow('订阅已到期')
  })

  it('New API 充值失败进入待对账，且不会重复加额', async () => {
    const { fetch } = fixture()
    let credits: { order_id: string, quota: string, adjustment_started_at: Date | null }[] = [
      { order_id: 'order-1', quota: '1000', adjustment_started_at: null },
    ]
    const managerQuery = jest.fn((sql: string) => {
      if (sql.includes('FROM nova_wallet_credit')) return Promise.resolve([...credits])
      return Promise.resolve([])
    })
    const createQueryRunner = jest.fn(() => ({
      connect: () => Promise.resolve(),
      query: jest.fn(() => Promise.resolve([])),
      manager: { query: managerQuery },
      release: () => Promise.resolve(),
    }))
    const getRepository = jest.fn((entity: unknown) => entity === SubscriptionEntity
      ? { findOneBy: () => Promise.resolve({ appId: 'nova-app', memberId: 'member', expireAt: new Date(Date.now() + 86_400_000), planId: 'plan' }) }
      : { findOne: () => Promise.resolve(null), existsBy: () => Promise.resolve(true) })
    const service = new NovaNewApiService({ getRepository, query: jest.fn(), createQueryRunner } as never)
    fetch.mockImplementation((input) => {
      const url = input instanceof Request ? new URL(input.url) : new URL(input)
      if (url.pathname.includes('/api/user/search')) {
        const username = url.searchParams.get('keyword')
        return Promise.resolve(Response.json({ success: true, data: { items: [{ id: 7, username, quota: 0, status: 1 }] } }))
      }
      return Promise.resolve(new Response('{}', { status: 500 }))
    })

    await expect(service.access('nova-app', 'member', 'image')).rejects.toThrow('AI 服务暂时不可用')
    const statements = managerQuery.mock.calls.map(([sql]) => sql)
    expect(statements.some(sql => sql.includes('adjustment_started_at = now()'))).toBe(true)
    expect(statements.some(sql => sql.includes('credited_at = now()'))).toBe(false)

    // 第二笔请求遇到待对账记录时直接失败，不会再调用加额接口。
    credits = [{ order_id: 'order-1', quota: '1000', adjustment_started_at: new Date() }]
    fetch.mockClear()
    managerQuery.mockClear()
    await expect(service.access('nova-app', 'member', 'image')).rejects.toThrow('AI 服务暂时不可用')
    expect(fetch.mock.calls.some(([input]) => String(input as string).includes('/api/user/manage'))).toBe(false)
  })

  it('会话有效期内复用钱包 token，不重复登录', async () => {
    const { fetch } = fixture()
    const createQueryRunner = jest.fn(() => ({
      connect: () => Promise.resolve(),
      query: jest.fn(() => Promise.resolve([])),
      manager: { query: jest.fn(() => Promise.resolve([])) },
      release: () => Promise.resolve(),
    }))
    const getRepository = jest.fn((entity: unknown) => entity === SubscriptionEntity
      ? { findOneBy: () => Promise.resolve({ appId: 'nova-app', memberId: 'member', expireAt: new Date(Date.now() + 86_400_000), planId: 'plan' }) }
      : { findOne: () => Promise.resolve(null), existsBy: () => Promise.resolve(true) })
    const service = new NovaNewApiService({ getRepository, query: jest.fn(), createQueryRunner } as never)
    fetch.mockImplementation((input) => {
      const url = input instanceof Request ? new URL(input.url) : new URL(input)
      if (url.pathname.includes('/api/user/search'))
        return Promise.resolve(Response.json({ success: true, data: { items: [{ id: 7, username: url.searchParams.get('keyword'), quota: 0, status: 1 }] } }))
      if (url.pathname.includes('/api/user/login'))
        return Promise.resolve(Response.json({
          success: true,
          data: { user: { id: 7 }, access_token: 'wallet-token', access_expires_at: Math.floor(Date.now() / 1000) + 3600 },
        }))
      if (url.pathname.includes('/api/token/search'))
        return Promise.resolve(Response.json({ success: true, data: { items: [{ id: 11, name: url.searchParams.get('keyword') }] } }))
      if (url.pathname.endsWith('/api/token/11/key'))
        return Promise.resolve(Response.json({ success: true, data: { key: 'sk-test' } }))
      return Promise.resolve(new Response('{}', { status: 500 }))
    })

    await expect(service.access('nova-app', 'member', 'image')).resolves.toMatchObject({ key: 'sk-test' })
    await expect(service.access('nova-app', 'member', 'image')).resolves.toMatchObject({ key: 'sk-test' })
    expect(fetch.mock.calls.filter(([input]) => String(input as string).includes('/api/user/login'))).toHaveLength(1)
    expect(fetch.mock.calls.filter(([input]) => String(input as string).includes('/api/user/search'))).toHaveLength(1)
    expect(fetch.mock.calls.filter(([input]) => String(input as string).includes('/api/token/search'))).toHaveLength(1)
    expect(fetch.mock.calls.filter(([input]) => String(input as string).includes('/api/token/11/key'))).toHaveLength(1)

    service.invalidateTokenKey('nova-app', 'member')
    await expect(service.access('nova-app', 'member', 'image')).resolves.toMatchObject({ key: 'sk-test' })
    expect(fetch.mock.calls.filter(([input]) => String(input as string).includes('/api/token/11/key'))).toHaveLength(2)
  })

  it('旧会话交接时的 AUTH_SESSION_LIMIT 会重试一次登录', async () => {
    const { fetch } = fixture()
    const createQueryRunner = jest.fn(() => ({
      connect: () => Promise.resolve(),
      query: jest.fn(() => Promise.resolve([])),
      manager: { query: jest.fn(() => Promise.resolve([])) },
      release: () => Promise.resolve(),
    }))
    const getRepository = jest.fn((entity: unknown) => entity === SubscriptionEntity
      ? { findOneBy: () => Promise.resolve({ appId: 'nova-app', memberId: 'member', expireAt: new Date(Date.now() + 86_400_000), planId: 'plan' }) }
      : { findOne: () => Promise.resolve(null), existsBy: () => Promise.resolve(true) })
    const service = new NovaNewApiService({ getRepository, query: jest.fn(), createQueryRunner } as never)
    let attempts = 0
    fetch.mockImplementation((input) => {
      const url = input instanceof Request ? new URL(input.url) : new URL(input)
      if (url.pathname.includes('/api/user/search'))
        return Promise.resolve(Response.json({ success: true, data: { items: [{ id: 7, username: url.searchParams.get('keyword'), quota: 0, status: 1 }] } }))
      if (url.pathname.includes('/api/user/login')) {
        attempts += 1
        if (attempts === 1)
          return Promise.resolve(Response.json({ success: false, code: 'AUTH_SESSION_LIMIT', message: 'Conflict' }, { status: 409 }))
        return Promise.resolve(Response.json({
          success: true,
          data: { user: { id: 7 }, access_token: 'wallet-token', access_expires_at: Math.floor(Date.now() / 1000) + 3600 },
        }))
      }
      if (url.pathname.includes('/api/token/search'))
        return Promise.resolve(Response.json({ success: true, data: { items: [{ id: 11, name: url.searchParams.get('keyword') }] } }))
      if (url.pathname.endsWith('/api/token/11/key'))
        return Promise.resolve(Response.json({ success: true, data: { key: 'sk-test' } }))
      return Promise.resolve(new Response('{}', { status: 500 }))
    })

    await expect(service.access('nova-app', 'member', 'image')).resolves.toMatchObject({ key: 'sk-test' })
    expect(attempts).toBe(2)
  })
})

describe('NOVA 上游失败分类', () => {
  it('402 与额度耗尽文案识别为额度不足', () => {
    expect(quotaExhausted(402, '')).toBe(true)
    expect(quotaExhausted(403, JSON.stringify({ error: { message: '用户额度不足，请充值后重试' } }))).toBe(true)
    expect(quotaExhausted(429, 'insufficient_quota')).toBe(true)
    expect(quotaExhausted(403, JSON.stringify({ error: { message: 'Insufficient user quota, remaining quota: 0', code: 'insufficient_user_quota' } }))).toBe(true)
    expect(quotaExhausted(400, 'quota exceeded for model')).toBe(true)
  })

  it('其他上游失败不会归类为额度不足', () => {
    expect(quotaExhausted(502, 'bad gateway')).toBe(false)
    expect(quotaExhausted(404, 'model not found')).toBe(false)
    expect(quotaExhausted(500, '')).toBe(false)
  })
})

describe('NOVA 钱包对账与额度', () => {
  it('退出时主动登出已缓存的钱包会话', async () => {
    const { fetch } = fixture()
    const getRepository = jest.fn((entity: unknown) => entity === SubscriptionEntity
      ? { findOneBy: () => Promise.resolve({ appId: 'nova-app', memberId: 'member', expireAt: new Date(Date.now() + 86_400_000), planId: 'plan' }) }
      : { findOne: () => Promise.resolve(null), findOneBy: () => Promise.resolve({ id: 'nova-app' }), existsBy: () => Promise.resolve(true) })
    const wallet = new NovaNewApiService({ getRepository, query: jest.fn(), createQueryRunner: jest.fn(() => ({
      connect: () => Promise.resolve(),
      query: jest.fn(() => Promise.resolve([])),
      manager: { query: jest.fn(() => Promise.resolve([])) },
      release: () => Promise.resolve(),
    })) } as never)
    fetch.mockImplementation((input) => {
      const url = input instanceof Request ? new URL(input.url) : new URL(input)
      if (url.pathname.includes('/api/user/search'))
        return Promise.resolve(Response.json({ success: true, data: { items: [{ id: 7, username: url.searchParams.get('keyword'), quota: 0, status: 1 }] } }))
      if (url.pathname.includes('/api/user/login'))
        return Promise.resolve(Response.json({ success: true, data: { user: { id: 7 }, access_token: 'wallet-token', access_expires_at: Math.floor(Date.now() / 1000) + 3600 } }))
      if (url.pathname.includes('/api/token/search'))
        return Promise.resolve(Response.json({ success: true, data: { items: [{ id: 11, name: url.searchParams.get('keyword') }] } }))
      if (url.pathname.endsWith('/api/token/11/key'))
        return Promise.resolve(Response.json({ success: true, data: { key: 'sk-test' } }))
      return Promise.resolve(Response.json({ success: true, data: null }))
    })
    await expect(wallet.access('nova-app', 'member', 'image')).resolves.toMatchObject({ key: 'sk-test' })
    fetch.mockClear()
    fetch.mockResolvedValue(Response.json({ success: true }))
    await wallet.onApplicationShutdown()
    const urls = fetch.mock.calls.map(([input]) => input instanceof Request ? input.url : String(input as string))
    expect(urls.filter(url => url.includes('/api/user/logout'))).toHaveLength(1)
  })

  it('本周期额度上限来自部署套餐额度', async () => {
    fixture()
    const getRepository = jest.fn((entity: unknown) => entity === SubscriptionEntity
      ? { findOneBy: () => Promise.resolve({ planId: 'plan' }) }
      : { findOneBy: () => Promise.resolve({ id: 'nova-app' }) })
    const service = new NovaNewApiService({ query: jest.fn(), getRepository } as never)
    await expect(service.creditLimit('nova-app', 'member')).resolves.toBe(20)
    const missing = jest.fn(() => ({ findOneBy: () => Promise.resolve(null) }))
    await expect(new NovaNewApiService({ query: jest.fn(), getRepository: missing } as never).creditLimit('nova-app', 'member')).resolves.toBeNull()
  })
  it('故障注入下充值超时进入待对账，确认未到账后才再次调用 New API', async () => {
    process.env.NOVA_NEW_API_FAULT = 'add_quota_timeout:1'
    try {
      const { fetch } = fixture()
      let credits = [{ order_id: 'order-1', quota: '1000', adjustment_started_at: null as Date | null }]
      const managerQuery = jest.fn((sql: string) => {
        if (sql.includes('FROM nova_wallet_credit')) return Promise.resolve(credits.map(credit => ({ ...credit })))
        if (sql.includes('adjustment_started_at = now()')) credits = credits.map(credit => ({ ...credit, adjustment_started_at: new Date() }))
        return Promise.resolve([])
      })
      const createQueryRunner = jest.fn(() => ({
        connect: () => Promise.resolve(),
        query: jest.fn(() => Promise.resolve([])),
        manager: { query: managerQuery },
        release: () => Promise.resolve(),
      }))
      const query = jest.fn((sql: string) => {
        if (sql.includes('SELECT credited_at')) return Promise.resolve([{ credited_at: null, adjustment_started_at: credits[0].adjustment_started_at }])
        if (sql.includes('adjustment_started_at = NULL')) credits = credits.map(credit => ({ ...credit, adjustment_started_at: null }))
        return Promise.resolve([])
      })
      const getRepository = jest.fn((entity: unknown) => entity === SubscriptionEntity
        ? { findOneBy: () => Promise.resolve({ appId: 'nova-app', memberId: 'member', expireAt: new Date(Date.now() + 86_400_000), planId: 'plan' }) }
        : { findOne: () => Promise.resolve(null), findOneBy: () => Promise.resolve({ id: 'nova-app' }), existsBy: () => Promise.resolve(true) })
      const service = new NovaNewApiService({ getRepository, query, createQueryRunner } as never)
      fetch.mockImplementation((input) => {
        const url = input instanceof Request ? new URL(input.url) : new URL(input)
        if (url.pathname.includes('/api/user/search'))
          return Promise.resolve(Response.json({ success: true, data: { items: [{ id: 7, username: url.searchParams.get('keyword'), quota: 0, status: 1 }] } }))
        if (url.pathname.includes('/api/user/login'))
          return Promise.resolve(Response.json({ success: true, data: { user: { id: 7 }, access_token: 'wallet-token', access_expires_at: Math.floor(Date.now() / 1000) + 3600 } }))
        if (url.pathname.includes('/api/token/search'))
          return Promise.resolve(Response.json({ success: true, data: { items: [{ id: 11, name: url.searchParams.get('keyword') }] } }))
        if (url.pathname.endsWith('/api/token/11/key'))
          return Promise.resolve(Response.json({ success: true, data: { key: 'sk-test' } }))
        return Promise.resolve(Response.json({ success: true, data: null }))
      })
      const manageCalls = () => fetch.mock.calls.filter(([input]) => {
        const url = input instanceof Request ? input.url : String(input)
        return url.includes('/api/user/manage')
      }).length

      await expect(service.access('nova-app', 'member', 'image')).rejects.toThrow('AI 服务暂时不可用')
      await expect(service.access('nova-app', 'member', 'image')).rejects.toThrow('AI 服务暂时不可用')
      expect(manageCalls()).toBe(0)

      await expect(service.reconcileCredit('member', 'order-1', 'retry', ['nova-app'])).resolves.toEqual({ orderId: 'order-1', status: 'pending' })
      await expect(service.access('nova-app', 'member', 'image')).resolves.toMatchObject({ key: 'sk-test' })
      expect(manageCalls()).toBe(1)
    }
    finally {
      delete process.env.NOVA_NEW_API_FAULT
    }
  })

  it('待对账充值可确认已到账，且不重复处理', async () => {
    fixture()
    const rows = [{ credited_at: null as Date | null, adjustment_started_at: new Date() as Date | null }]
    const query = jest.fn((sql: string) => {
      if (sql.includes('SELECT credited_at')) return Promise.resolve(rows.map(row => ({ ...row })))
      if (sql.includes('credited_at = now()')) rows[0].credited_at = new Date()
      if (sql.includes('adjustment_started_at = NULL')) rows[0].adjustment_started_at = null
      return Promise.resolve([])
    })
    const getRepository = jest.fn(() => ({ findOneBy: () => Promise.resolve({ id: 'nova-app' }) }))
    const wallet = new NovaNewApiService({ query, getRepository } as never)
    await expect(wallet.reconcileCredit('member', 'order-1', 'retry', ['other-app'])).rejects.toThrow('无权操作该会员的充值记录')
    await expect(wallet.reconcileCredit('member', 'order-1', 'credited', ['nova-app'])).resolves.toEqual({ orderId: 'order-1', status: 'credited' })
    await expect(wallet.reconcileCredit('member', 'order-1', 'retry', ['nova-app'])).resolves.toEqual({ orderId: 'order-1', status: 'credited' })
    expect(query.mock.calls.some(([sql]) => String(sql).includes('adjustment_started_at = NULL'))).toBe(false)
  })

  it('按分组签发带 group 的 token，并允许选择组内任意模型、拒绝越权模型', async () => {
    const { fetch } = fixture()
    const createQueryRunner = jest.fn(() => ({
      connect: () => Promise.resolve(),
      query: jest.fn(() => Promise.resolve([])),
      manager: { query: jest.fn(() => Promise.resolve([])) },
      release: () => Promise.resolve(),
    }))
    const planRow = {
      id: 'plan',
      novaImageGroup: 'nova-image',
      novaLlmGroup: 'nova-llm',
      novaImageModel: 'MiniMax-H3-Image',
      novaAgentModel: 'MiniMax-M3.1-Flash',
      novaModelsConfigured: true,
    } as SubPlanEntity
    const getRepository = jest.fn((entity: unknown) => {
      if (entity === SubscriptionEntity) {
        return { findOneBy: () => Promise.resolve({ appId: 'nova-app', memberId: 'member', expireAt: new Date(Date.now() + 86_400_000), planId: 'plan' }) }
      }
      return { findOne: () => Promise.resolve(planRow), existsBy: () => Promise.resolve(true) }
    })
    const service = new NovaNewApiService({ getRepository, query: jest.fn(), createQueryRunner } as never)
    const createdTokens: Array<Record<string, unknown>> = []
    let tokenCreated = false
    fetch.mockImplementation((input, init) => {
      const url = input instanceof Request ? new URL(input.url) : new URL(input)
      if (url.pathname === '/api/group/') {
        return Promise.resolve(Response.json({ success: true, data: ['nova-image', 'nova-llm'] }))
      }
      if (url.pathname === '/api/channel/') {
        return Promise.resolve(Response.json({
          success: true,
          data: {
            items: [
              { id: 1, group: 'nova-image', models: 'MiniMax-H3-Image', status: 1 },
              { id: 2, group: 'nova-llm', models: 'deepseek-flash', status: 1 },
              { id: 4, group: 'nova-llm', models: 'MiniMax-M3.1-Flash', status: 1 },
            ],
          },
        }))
      }
      if (url.pathname === '/api/user/search') {
        const username = url.searchParams.get('keyword')
        return Promise.resolve(Response.json({ success: true, data: { items: [{ id: 9, username, quota: 10000, status: 1 }] } }))
      }
      if (url.pathname === '/api/user/login') {
        return Promise.resolve(Response.json({ success: true, data: { id: 9, access_token: 'sess-1', access_expires_at: Math.floor(Date.now() / 1000) + 600 } }))
      }
      if (url.pathname === '/api/token/search') {
        const kw = url.searchParams.get('keyword')
        return Promise.resolve(Response.json({ success: true, data: { items: tokenCreated ? [{ id: 101, name: kw }] : [] } }))
      }
      if (url.pathname === '/api/token/' && init?.method === 'POST') {
        createdTokens.push(JSON.parse(String(init.body)))
        tokenCreated = true
        return Promise.resolve(Response.json({ success: true, data: null }))
      }
      if (url.pathname === '/api/token/101/key') {
        return Promise.resolve(Response.json({ success: true, data: { key: 'sk-llm-group' } }))
      }
      return Promise.resolve(Response.json({ success: false }, { status: 404 }))
    })

    const access = await service.access('nova-app', 'member', 'llm', 'deepseek-flash')
    expect(access).toMatchObject({ model: 'deepseek-flash', models: ['deepseek-flash', 'MiniMax-M3.1-Flash'], key: 'sk-llm-group' })
    expect(createdTokens[0]).toMatchObject({ group: 'nova-llm', model_limits_enabled: true, model_limits: 'deepseek-flash,MiniMax-M3.1-Flash' })

    await expect(service.access('nova-app', 'member', 'llm', 'MiniMax-H3-Image')).rejects.toThrow('所选模型不在当前套餐分组中')
  })
})
