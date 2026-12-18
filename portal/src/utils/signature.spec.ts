import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  SIGNATURE_WRITE_METHODS,
  buildSignString,
  hmacSha256Hex,
  serializeBody,
  signPath,
  signRequest,
} from './signature'

/** 固定测试向量：与 web / server 端单测共用同一组（含期望 hex），守护三端不漂移 */
const VEC_SECRET = 'unit-test-secret'
const VEC_SIGN_STRING = 'POST\n/api/demo\n{"name":"CNY"}\n1760000000000\nnonce-abc'
const VEC_HMAC = 'be15296cc8b2e55473fb457b90ce222307c674dd5cc6168e0ffb2a1604b35511'
const VEC_EMPTY_BODY_HMAC = '7f2c56fbfa0b290748d9226137966f749beca132d5192d34417c03d6e7092b21'

describe('buildSignString（三端契约守护）', () => {
  it('固定向量：五段以 \\n 连接，空 body 段占位', () => {
    expect(buildSignString('POST', '/api/demo', '{"name":"CNY"}', '1760000000000', 'nonce-abc'))
      .toBe(VEC_SIGN_STRING)
    expect(buildSignString('POST', '/api/demo', '', '1760000000000', 'nonce-abc'))
      .toBe('POST\n/api/demo\n\n1760000000000\nnonce-abc')
  })
})

describe('hmacSha256Hex（三端契约守护）', () => {
  it('固定向量：期望值与 web / server 端单测共用，任何一端漂移即失败', () => {
    expect(hmacSha256Hex(VEC_SIGN_STRING, VEC_SECRET)).toBe(VEC_HMAC)
    expect(hmacSha256Hex('POST\n/api/demo\n\n1760000000000\nnonce-abc', VEC_SECRET))
      .toBe(VEC_EMPTY_BODY_HMAC)
  })
})

describe('signPath', () => {
  it('剥离 query 保留路径主体（含 /api 前缀）', () => {
    expect(signPath('/api/store/orders')).toBe('/api/store/orders')
    expect(signPath('/api/store/orders?pageNo=1&pageSize=10')).toBe('/api/store/orders')
  })
})

describe('serializeBody', () => {
  it('undefined / null 序列化为空串，对象走 JSON，字符串原样', () => {
    expect(serializeBody(undefined)).toBe('')
    expect(serializeBody(null)).toBe('')
    expect(serializeBody({ a: 1 })).toBe('{"a":1}')
    expect(serializeBody('{"a":1}')).toBe('{"a":1}')
  })
})

describe('signRequest', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('写方法集合与后端守卫校验范围一致', () => {
    expect(SIGNATURE_WRITE_METHODS).toEqual(['post', 'put', 'patch', 'delete'])
  })

  it('返回三件套头，签名可按同密钥复算验证（签的内容 = 发的内容）', () => {
    vi.stubEnv('VITE_SIGN_SECRET', VEC_SECRET)
    const bodyText = serializeBody({ name: 'CNY' })
    const headers = signRequest('POST', '/api/demo?x=1', bodyText)

    expect(headers.timestamp).toMatch(/^\d+$/)
    expect(headers.noncestr).toMatch(/^[0-9a-f]{32}$/)
    // timestamp 与 nonce 为运行时随机，固定两者后按向量复算：签名串与固定向量同构
    expect(hmacSha256Hex(buildSignString('POST', '/api/demo', bodyText, headers.timestamp, headers.noncestr), VEC_SECRET))
      .toBe(headers.sign)
  })
})
