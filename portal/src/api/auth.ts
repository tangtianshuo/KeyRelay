/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 会员认证接口：注册 / 登录 / 刷新 / 登出（开放网页直连，password 凭证类型——统一响应经 http 客户端解包）
 */
import { REFRESH_TOKEN_PATH, request } from './http'

/** 令牌对（与后端 TokenPairVo 对齐；role 供端侧登录分流——鉴权以服务端为准） */
export interface TokenPair {
  accessToken: string
  refreshToken: string
  /** access token 有效期（秒），客户端据此感知续期节奏 */
  expiresIn: number
  /** 会员角色：buyer 采购人 / supplier 供应商（注册定型互斥） */
  role: string
}

/** 密码凭证注册 / 登录入参（type 固定 password；identifier=自设账号，credential=密码） */
export interface PasswordCredentialPayload {
  type: 'password'
  identifier: string
  credential: string
}

/** 注册入参（昵称可选，未填时服务端自动生成兜底） */
export type RegisterPayload = PasswordCredentialPayload & { nickname?: string }

/** 注册采购账号（注册即登录，返回令牌对；role=buyer） */
export function registerMember(payload: RegisterPayload): Promise<TokenPair> {
  return request('/api/member/auth/register', { method: 'POST', body: payload, skipAuthRetry: true })
}

/** 供应商入驻注册入参（账号密码 + 联系方式至少一项；资质注册后随时补——注册即开通无审核） */
export type RegisterSupplierPayload = PasswordCredentialPayload & {
  nickname?: string
  /** 公开简称（大厅脱敏展示，默认分配编号如 S-017） */
  shortName?: string
  contactPhone?: string
  contactEmail?: string
  contactWx?: string
}

/** 供应商入驻注册（注册即开通供应商主体，返回令牌对；role=supplier） */
export function registerSupplier(payload: RegisterSupplierPayload): Promise<TokenPair> {
  return request('/api/member/auth/register-supplier', { method: 'POST', body: payload, skipAuthRetry: true })
}

/** 登录（密码校验失败统一 0043001 文案） */
export function loginMember(payload: PasswordCredentialPayload): Promise<TokenPair> {
  return request('/api/member/auth/login', { method: 'POST', body: payload, skipAuthRetry: true })
}

/** 刷新令牌（轮换：旧 refresh 吊销并返回新令牌对） */
export function refreshMemberToken(refreshToken: string): Promise<TokenPair> {
  return request(REFRESH_TOKEN_PATH, { method: 'POST', body: { refreshToken }, skipAuthRetry: true })
}

/** 登出（Bearer + body 携 refresh 定位吊销目标，服务端幂等） */
export function logoutMember(refreshToken: string): Promise<void> {
  return request('/api/member/auth/logout', { method: 'POST', body: { refreshToken } })
}
