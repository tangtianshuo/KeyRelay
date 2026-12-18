import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { clearStoredAuth, loadStoredAuth, saveStoredAuth } from '@/utils/auth-storage'
import { redirectToLogin } from '@/utils/redirect'

import { ApiError, request } from './http'

// mock 边界：登录页跳转（jsdom 不支持导航，断言调用意图即可）
vi.mock('@/utils/redirect', () => ({ redirectToLogin: vi.fn() }))

/** 构造 fetch Response 形状的最小替身 */
function jsonResponse(status: number, payload: unknown): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => payload } as unknown as Response
}

/** 常规业务成功响应 */
function okResponse(data: unknown): Response {
  return jsonResponse(200, { code: 0, data })
}

const PAIR_V1 = { accessToken: 'access-1', refreshToken: 'refresh-1', expiresIn: 900, role: 'buyer' }
const PAIR_V2 = { accessToken: 'access-2', refreshToken: 'refresh-2', expiresIn: 900, role: 'buyer' }

describe('门户 HTTP 客户端', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
    // 写方法签名依赖构建密钥（jsdom 下 crypto.subtle 不可用走 @noble 同步实现），统一注入测试密钥
    vi.stubEnv('VITE_SIGN_SECRET', 'unit-test-secret')
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('解包统一响应返回 data，并自动携带 Bearer 访问令牌', async () => {
    saveStoredAuth({ ...PAIR_V1, nickname: 'tester' })
    fetchMock.mockResolvedValueOnce(okResponse({ status: 'none' }))

    const data = await request<{ status: string }>('/api/supply/me')

    expect(data).toEqual({ status: 'none' })
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer access-1')
  })

  it('写方法自动注入签名三件套头，GET 不注入', async () => {
    fetchMock.mockResolvedValue(okResponse({ ok: true }))

    await request('/api/member/auth/login', { method: 'POST', body: { identifier: 'u' } })
    await request('/api/store/orders')

    const [postInit, getInit] = fetchMock.mock.calls.map(call => call[1] as RequestInit)
    const postHeaders = postInit.headers as Record<string, string>
    const getHeaders = getInit.headers as Record<string, string>
    expect(postHeaders.timestamp).toMatch(/^\d+$/)
    expect(postHeaders.noncestr).toMatch(/^[0-9a-f]{32}$/)
    expect(postHeaders.sign).toMatch(/^[0-9a-f]{64}$/)
    expect(getHeaders.sign).toBeUndefined()
    expect(getHeaders.timestamp).toBeUndefined()
  })

  it('业务码非 0 抛出携带分段 code 与 message 的 ApiError', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { code: 400300001, message: '账号或密码错误' }))

    const error = await request('/api/member/auth/login', { method: 'POST', body: {} }).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).code).toBe(400300001)
    expect((error as ApiError).message).toBe('账号或密码错误')
  })

  it('非 JSON 响应按网络层异常抛出 code -1 的 ApiError', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 502,
      json: async () => {
        throw new SyntaxError('bad json')
      },
    } as unknown as Response)

    const error = await request('/api/supply/me').catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).code).toBe(-1)
  })

  it('401 时用 refreshToken 刷新一次并重放原请求，新令牌落盘', async () => {
    saveStoredAuth({ ...PAIR_V1, nickname: 'tester' })
    fetchMock
      .mockResolvedValueOnce(jsonResponse(401, { code: 400300005, message: '访问令牌无效或已过期' }))
      .mockResolvedValueOnce(okResponse(PAIR_V2))
      .mockResolvedValueOnce(okResponse({ status: 'approved' }))

    const data = await request<{ status: string }>('/api/supply/me')

    expect(data).toEqual({ status: 'approved' })
    expect(fetchMock).toHaveBeenCalledTimes(3)
    const [refreshUrl, refreshInit] = fetchMock.mock.calls[1] as [string, RequestInit]
    expect(refreshUrl).toContain('/api/member/auth/refresh')
    expect(refreshInit.body).toBe(JSON.stringify({ refreshToken: 'refresh-1' }))
    // 重放请求携带刷新后的新令牌
    const [, replayInit] = fetchMock.mock.calls[2] as [string, RequestInit]
    expect((replayInit.headers as Record<string, string>).Authorization).toBe('Bearer access-2')
    expect(loadStoredAuth()?.accessToken).toBe('access-2')
  })

  it('重放仍 401 不再二次刷新，以业务错误收口且保留会话（刷新已成功）', async () => {
    saveStoredAuth({ ...PAIR_V1, nickname: 'tester' })
    fetchMock
      .mockResolvedValueOnce(jsonResponse(401, { code: 400300005, message: '访问令牌无效或已过期' }))
      .mockResolvedValueOnce(okResponse(PAIR_V2))
      .mockResolvedValueOnce(jsonResponse(401, { code: 400300005, message: '访问令牌无效或已过期' }))

    const error = await request('/api/supply/me').catch((e: unknown) => e)

    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect((error as ApiError).code).toBe(400300005)
    expect(loadStoredAuth()?.accessToken).toBe('access-2')
    expect(redirectToLogin).not.toHaveBeenCalled()
  })

  it('刷新失败清会话并跳转登录页，不重放原请求', async () => {
    saveStoredAuth({ ...PAIR_V1, nickname: 'tester' })
    fetchMock
      .mockResolvedValueOnce(jsonResponse(401, { code: 400300005, message: '访问令牌无效或已过期' }))
      .mockResolvedValueOnce(jsonResponse(200, { code: 400300003, message: '登录状态已失效，请重新登录' }))

    const error = await request('/api/supply/me').catch((e: unknown) => e)

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(loadStoredAuth()).toBeNull()
    expect(redirectToLogin).toHaveBeenCalledTimes(1)
    // 错误码收口为原请求的令牌失效码（会话已死，调用方按 401 语义处置）
    expect((error as ApiError).code).toBe(400300005)
    expect((error as ApiError).message).toBe('访问令牌无效或已过期')
  })

  it('本地无 refreshToken 时不发起刷新直接清会话跳登录', async () => {
    clearStoredAuth()
    fetchMock.mockResolvedValueOnce(jsonResponse(401, { code: 400300005, message: '访问令牌无效或已过期' }))

    await request('/api/supply/me').catch(() => undefined)

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(redirectToLogin).toHaveBeenCalledTimes(1)
  })

  it('并发多个 401 请求合并为一次刷新，各自重放成功', async () => {
    saveStoredAuth({ ...PAIR_V1, nickname: 'tester' })
    // 首个请求 401；刷新在途期间第二个请求也 401；随后刷新成功 + 两路重放成功
    fetchMock
      .mockResolvedValueOnce(jsonResponse(401, { code: 400300005, message: 'x' }))
      .mockResolvedValueOnce(jsonResponse(401, { code: 400300005, message: 'x' }))
      .mockResolvedValueOnce(okResponse(PAIR_V2))
      .mockResolvedValueOnce(okResponse({ seq: 1 }))
      .mockResolvedValueOnce(okResponse({ seq: 2 }))

    const [first, second] = await Promise.all([
      request<{ seq: number }>('/api/supply/me'),
      request<{ seq: number }>('/api/supply/products'),
    ])

    expect(first.seq).toBe(1)
    expect(second.seq).toBe(2)
    // 两次业务请求 + 一次 401 重复 + 一次刷新 + 两次重放
    expect(fetchMock).toHaveBeenCalledTimes(5)
  })
})
