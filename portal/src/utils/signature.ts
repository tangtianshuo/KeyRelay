/*
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 门户请求签名工具：与运营站（web/src/api/signature.ts）及后端标准方案同源——
 * 签名串五段 \n 连接 + HMAC-SHA256 小写 hex，写方法自动注入三件套头（http.ts 消费）。
 * 门户路径常量自带 /api 前缀且生产同源（BASE_URL 为空），签名路径即请求路径去 query
 */
import { hmac } from '@noble/hashes/hmac.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js'

/** 参与签名校验的写方法集合（小写；与后端 SignatureGuard 的校验范围保持同步维护） */
export const SIGNATURE_WRITE_METHODS = ['post', 'put', 'patch', 'delete']

/** 签名头三件套（与后端标准方案约定一致，见 docs/指南/请求签名验证设计.md） */
export interface SignatureHeaders {
  sign: string
  timestamp: string
  noncestr: string
}

/**
 * 签名串构造：与 server 端 buildSignString 严格对等（五段以 \n 连接，空 body 段占位），
 * 两端单测用同一组固定向量（含 HMAC hex 期望值）守护构造不漂移
 */
export function buildSignString(method: string, path: string, body: string, timestamp: string, nonce: string): string {
  return [method, path, body, timestamp, nonce].join('\n')
}

/** HMAC-SHA256 小写 hex（与后端 hmacSha256Hex 对等） */
export function hmacSha256Hex(text: string, secret: string): string {
  return bytesToHex(hmac(sha256, utf8ToBytes(secret), utf8ToBytes(text)))
}

/** 计算参与签名的 pathname：门户请求路径自带 /api 前缀，剥离 query 保留其余（含 URL 编码） */
export function signPath(path: string): string {
  return path.split('?')[0]
}

/** 浏览器原生安全随机数生成 32 位 hex nonce */
function generateNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}

/** 请求体序列化为参与签名的文本：与 http 层发送行为对齐（同一字符串本体作为请求体发送） */
export function serializeBody(data: unknown): string {
  if (data === undefined || data === null)
    return ''
  if (typeof data === 'string')
    return data
  return JSON.stringify(data)
}

/** 构造签名三件套头（http.ts 写方法统一使用；bodyText 须与实际请求体为同一字符串） */
export function signRequest(method: string, path: string, bodyText: string): SignatureHeaders {
  const secret = import.meta.env.VITE_SIGN_SECRET as string
  const timestamp = String(Date.now())
  const nonce = generateNonce()
  const sign = hmacSha256Hex(buildSignString(method.toUpperCase(), signPath(path), bodyText, timestamp, nonce), secret)
  return { sign, timestamp, noncestr: nonce }
}
