/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 卡密加密与指纹服务：AES-256-GCM 加密落库 + HMAC-SHA256 指纹去重（商城核心设计 §2.4），
 * 加密密钥与指纹密钥严格分离；密文携带版本号，换钥轮换按版本解密；明文只在取码链路解密
 */
import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto'

/** 密文版本前缀：换钥轮换时新密文用新版本，旧版本按对应密钥解密（当前仅 v1） */
const CIPHER_VERSION = 'v1'

/** 解码 32 字节密钥：长度不符即抛错（装配期暴露配置问题，不静默降级） */
function decodeKey(raw: string, label: string): Buffer {
  const key = Buffer.from(raw, 'base64')
  if (key.length !== 32) {
    throw new Error(`${label} 须为 base64 编码的 32 字节密钥（当前解码后 ${key.length} 字节）`)
  }
  return key
}

@Injectable()
export class KeyCipherService {
  private readonly encKey: Buffer
  private readonly fingerprintKey: Buffer

  constructor(private readonly configService: ConfigService) {
    this.encKey = decodeKey(this.configService.get<string>('keyVault.encKey') ?? '', 'KEYRELAY_KEY_ENC_KEY')
    this.fingerprintKey = decodeKey(
      this.configService.get<string>('keyVault.fingerprintKey') ?? '',
      'KEYRELAY_KEY_FINGERPRINT_KEY',
    )
  }

  /** 加密卡密明文：返回 `v1:<iv>:<authTag>:<cipherText>`（均 base64），解密所需的全部参数随密文携带 */
  encrypt(plain: string): string {
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', this.encKey, iv)
    const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
    const authTag = cipher.getAuthTag()
    return [CIPHER_VERSION, iv.toString('base64'), authTag.toString('base64'), data.toString('base64')].join(':')
  }

  /** 解密卡密密文：版本不支持 / 校验标签不符（密文被篡改或密钥错配）即抛错 */
  decrypt(payload: string): string {
    const [version, iv, authTag, data] = payload.split(':')
    if (version !== CIPHER_VERSION || !iv || !authTag || !data) {
      throw new Error('卡密密文格式非法')
    }
    const decipher = createDecipheriv('aes-256-gcm', this.encKey, Buffer.from(iv, 'base64'))
    decipher.setAuthTag(Buffer.from(authTag, 'base64'))
    return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8')
  }

  /** 卡密指纹（hex 64 字符）：密钥与加密密钥分离——指纹库泄露无法反推明文，密文库泄露无法跨行去重比对 */
  fingerprint(plain: string): string {
    return createHmac('sha256', this.fingerprintKey).update(plain, 'utf8').digest('hex')
  }
}
