/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 门户 HTTP 客户端：轻量 fetch 封装（不引 axios）——统一响应解包、Bearer 自动注入、
 * 访问令牌失效（HTTP 401 / 业务码 0043005）时用 refreshToken 刷新一次并重放原请求，
 * 刷新失败清会话并跳登录页；缓存策略由服务端 Cache-Control 控制，客户端不做缓存
 */
import type { TokenPair } from '@/api/auth'
import { clearStoredAuth, loadStoredAuth, saveStoredAuth } from '@/utils/auth-storage'
import { redirectToLogin } from '@/utils/redirect'
import { SIGNATURE_WRITE_METHODS, serializeBody, signRequest } from '@/utils/signature'

/** 统一响应结构（与 server 端响应拦截器保持同步维护） */
export interface ApiResponse<T = unknown> {
  /** 业务状态码：0 成功；非 0 为九位分段错误码 */
  code: number
  /** 提示信息：错误时必有 */
  message?: string
  /** 业务数据 */
  data?: T
}

/** 访问令牌失效业务码（member 模块 004/003/005），与 HTTP 401 同样触发刷新重放 */
export const ACCESS_TOKEN_INVALID_CODE = 400300005

/** 令牌刷新端点：会话协议属传输层职责，api/auth.ts 的 refresh 动作复用同一路径 */
export const REFRESH_TOKEN_PATH = '/api/member/auth/refresh'

/** 业务错误：携带分段错误码，供调用方按 code 分支（如登录页区分失败原因） */
export class ApiError extends Error {
  /** 九位分段业务错误码（非 JSON 响应等网络层异常为 -1） */
  readonly code: number

  constructor(message: string, code: number) {
    super(message)
    this.name = 'ApiError'
    this.code = code
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  /** 请求体：非 undefined 时 JSON 序列化发送并声明 Content-Type */
  body?: unknown
  /** true 时不触发 401 刷新重放（登录 / 注册 / 刷新自身等会话建立类请求） */
  skipAuthRetry?: boolean
}

/** 基础路径：缺省同源（开发态走 Vite 代理），接口路径常量自带 /api 前缀 */
const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? ''

/** 进行中的刷新 Promise：并发多个 401 时合并为一次刷新，其余等待结果 */
let refreshingPromise: Promise<boolean> | null = null

/** 发起请求并解包统一响应：成功返回 data，业务失败抛 ApiError（携分段 code + message） */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await sendRequest(path, options)
  const payload = await parsePayload(response)

  // 会话失效（HTTP 401 或访问令牌失效业务码）：用 refreshToken 刷新一次后重放原请求
  if (!options.skipAuthRetry && (response.status === 401 || payload.code === ACCESS_TOKEN_INVALID_CODE)) {
    const refreshed = await ensureRefreshed()
    if (refreshed) {
      return request<T>(path, { ...options, skipAuthRetry: true })
    }
    // 刷新失败：会话已死，清存储并跳登录页（携回跳地址），以业务错误收口
    clearStoredAuth()
    redirectToLogin()
    throw new ApiError(payload.message || '登录状态已失效，请重新登录', payload.code || ACCESS_TOKEN_INVALID_CODE)
  }

  if (payload.code !== 0) {
    throw new ApiError(payload.message ?? '请求失败', payload.code)
  }
  return payload.data as T
}

/** 归一用户可读错误文案：ApiError 取其 message，其余（网络中断等）用兜底文案 */
export function resolveErrorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback
}

/** 组装并发起 fetch：注入 Bearer；写方法自动注入签名三件套（签的内容 = 发的内容，同一 bodyText） */
async function sendRequest(path: string, options: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = {}
  // 直读存储不经 store（避免循环依赖）；刷新后重放天然读到新令牌
  const stored = loadStoredAuth()
  if (stored?.accessToken) {
    headers.Authorization = `Bearer ${stored.accessToken}`
  }
  // 先序列化再签名：bodyText 本体作为请求体发送，不重复序列化（与运营站拦截器行为对齐）
  const bodyText = options.body !== undefined ? serializeBody(options.body) : ''
  if (SIGNATURE_WRITE_METHODS.includes((options.method ?? 'GET').toLowerCase())) {
    Object.assign(headers, signRequest(options.method ?? 'GET', path, bodyText))
  }
  if (bodyText !== '') {
    headers['Content-Type'] = 'application/json'
  }
  return fetch(`${BASE_URL}${path}`, { method: options.method ?? 'GET', headers, body: bodyText === '' ? undefined : bodyText })
}

/** 解析统一响应：非 JSON 或缺业务码视为网络层异常（code -1） */
async function parsePayload(response: Response): Promise<ApiResponse> {
  let payload: ApiResponse | null = null
  try {
    payload = (await response.json()) as ApiResponse
  } catch {
    // 非 JSON 响应（网关错误页等）落空
  }
  if (!payload || typeof payload.code !== 'number') {
    throw new ApiError(response.ok ? '服务响应格式异常' : `请求失败（HTTP ${response.status}）`, -1)
  }
  return payload
}

/** 取进行中的刷新（并发 401 合并），结束后清引用 */
function ensureRefreshed(): Promise<boolean> {
  refreshingPromise ??= doRefresh().finally(() => {
    refreshingPromise = null
  })
  return refreshingPromise
}

/** 用 refreshToken 换新令牌对（轮换：旧 refresh 吊销）；成功落盘返回 true */
async function doRefresh(): Promise<boolean> {
  const stored = loadStoredAuth()
  if (!stored?.refreshToken) {
    return false
  }
  try {
    // 刷新同为写方法，同样须携带签名头（后端全局守卫对会员域同等生效）
    const refreshBody = JSON.stringify({ refreshToken: stored.refreshToken })
    const signHeaders = signRequest('POST', REFRESH_TOKEN_PATH, refreshBody)
    const response = await fetch(`${BASE_URL}${REFRESH_TOKEN_PATH}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...signHeaders },
      body: refreshBody,
    })
    const payload = (await response.json()) as ApiResponse<TokenPair>
    if (payload.code !== 0 || !payload.data) {
      return false
    }
    // 合并写入：保留昵称，更新令牌对
    saveStoredAuth({ ...stored, ...payload.data })
    return true
  } catch {
    return false
  }
}
