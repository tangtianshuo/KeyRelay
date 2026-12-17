import { describe, expect, it } from '@jest/globals'
import { ConfigService } from '@nestjs/config'

import { KeyCipherService } from './key-cipher.service'
import { DEFAULT_KEY_ENC_KEY, DEFAULT_KEY_FINGERPRINT_KEY } from '../../config/configuration'

/** 固定双钥（32 字节 base64，与开发默认值不同，验证任意合法钥均可用） */
const ENC_KEY = 'MDEyMzQ1Njc4OTAxMjM0NTY3ODkwMTIzNDU2Nzg5MDE='
const FP_KEY = 'OTg3NjU0MzIxMDk4NzY1NDMyMTA5ODc2NTQzMjEwOTg='

function makeService(encKey = ENC_KEY, fpKey = FP_KEY): KeyCipherService {
  const config = {
    get: (path: string) =>
      ({ 'keyVault.encKey': encKey, 'keyVault.fingerprintKey': fpKey })[path],
  } as unknown as ConfigService
  return new KeyCipherService(config)
}

describe('KeyCipherService（卡密加密与指纹，安全契约）', () => {
  it('加密后解密应还原明文（AES-256-GCM 往返）', () => {
    const service = makeService()
    const plain = 'TEST-KEY-0012-abcdef'
    expect(service.decrypt(service.encrypt(plain))).toBe(plain)
  })

  it('同一明文两次加密应产生不同密文（随机 IV）但指纹一致', () => {
    const service = makeService()
    const c1 = service.encrypt('stable-key-value')
    const c2 = service.encrypt('stable-key-value')
    expect(c1).not.toBe(c2)
    expect(service.fingerprint('stable-key-value')).toBe(service.fingerprint('stable-key-value'))
  })

  it('密文应携带版本前缀且不含明文（v1:iv:tag:data 四段）', () => {
    const service = makeService()
    const payload = service.encrypt('plain-key-1234')
    const parts = payload.split(':')
    expect(parts).toHaveLength(4)
    expect(parts[0]).toBe('v1')
    expect(payload).not.toContain('plain-key-1234')
  })

  it('密文被篡改应解密失败（authTag 校验拒绝）', () => {
    const service = makeService()
    const payload = service.encrypt('tamper-check-key')
    const parts = payload.split(':')
    const data = Buffer.from(parts[3], 'base64')
    data[0] ^= 0xFF
    const tampered = [parts[0], parts[1], parts[2], data.toString('base64')].join(':')
    expect(() => service.decrypt(tampered)).toThrow()
  })

  it('指纹与加密密钥分离：换指纹钥指纹即变，密文解密不受影响', () => {
    const enc = makeService()
    const payload = enc.encrypt('cross-key-0001')
    expect(enc.decrypt(payload)).toBe('cross-key-0001')
    // 同密钥下指纹稳定
    expect(enc.fingerprint('cross-key-0001')).toBe(makeService().fingerprint('cross-key-0001'))
    // 指纹钥不同则指纹不同（双钥独立语义）
    const otherFp = makeService(ENC_KEY, 'MTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTE=')
    expect(otherFp.fingerprint('cross-key-0001')).not.toBe(enc.fingerprint('cross-key-0001'))
  })

  it('密钥长度不符应装配期抛错（不静默降级）', () => {
    expect(() => makeService('c2hvcnQ=', FP_KEY)).toThrow('KEYRELAY_KEY_ENC_KEY')
    expect(() => makeService(ENC_KEY, 'bm90LTMyLWJ5dGVzLWtleQ==')).toThrow('KEYRELAY_KEY_FINGERPRINT_KEY')
  })

  it('开发默认双钥应为可用的 32 字节 base64（本地零配置可跑契约）', () => {
    const service = makeService(DEFAULT_KEY_ENC_KEY, DEFAULT_KEY_FINGERPRINT_KEY)
    expect(service.decrypt(service.encrypt('dev-default-roundtrip'))).toBe('dev-default-roundtrip')
  })
})
