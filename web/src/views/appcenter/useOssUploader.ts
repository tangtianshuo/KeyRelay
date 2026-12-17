/*
 * 作者: Harley-xk
 * 创建: 2026-10-16
 *
 * 描述: OSS 直传组合式工具（安装包与应用图标共用）：文件流式哈希（sha256 hex / sha512 base64）+ STS 凭证直传（ali-oss 动态加载）
 */
import { sha256 as sha256Hash, sha512 as sha512Hash } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'

/** 对象存储直传所需的最小凭证字段（兼容阿里云 OSS STS 与 Cloudflare R2 Presigned PUT） */
export interface OssUploadCredential {
  provider?: 'oss' | 'r2'
  region: string
  bucket: string
  objectKey?: string
  blockmapObjectKey?: string
  uploadUrl?: string
  blockmapUploadUrl?: string
  accessKeyId: string
  accessKeySecret: string
  securityToken: string
}

/** 文件哈希结果：sha256（hex，登记必填）与 sha512（base64，electron-updater 校验用） */
export interface FileHash {
  sha256: string
  sha512: string
}

/** 字节数组 → base64（64 字节 digest 分段拼接，避免超限） */
function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const CHUNK = 0x8000
  for (let offset = 0; offset < bytes.length; offset += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + CHUNK))
  }
  return btoa(binary)
}

/** 流式计算文件哈希（按 chunk 喂入，大安装包不整读内存） */
export async function hashFile(file: File): Promise<FileHash> {
  const h256 = sha256Hash.create()
  const h512 = sha512Hash.create()
  for await (const chunk of file.stream()) {
    const bytes = chunk as Uint8Array
    h256.update(bytes)
    h512.update(bytes)
  }
  return { sha256: bytesToHex(h256.digest()), sha512: bytesToBase64(h512.digest()) }
}

/**
 * 凭证直传单文件到对象存储：
 * - 若后端返回 R2 / S3 Presigned PUT 地址（uploadUrl / blockmapUploadUrl），直接 HTTP PUT 直传；
 * - 否则走阿里云 OSS STS 直传（ali-oss 动态加载）。
 */
export async function putObject(credential: OssUploadCredential, objectKey: string, file: File): Promise<void> {
  const presignedUrl = credential.blockmapObjectKey && objectKey === credential.blockmapObjectKey
    ? credential.blockmapUploadUrl
    : credential.uploadUrl
  if (presignedUrl) {
    const response = await fetch(presignedUrl, {
      method: 'PUT',
      body: file,
    })
    if (!response.ok) {
      throw new Error(`对象存储直传失败（HTTP ${response.status} ${response.statusText}）`)
    }
    return
  }

  // ali-oss 体积大，动态 import 仅在上传时加载
  const OSSModule = await import('ali-oss')
  const client = new OSSModule.default({
    region: credential.region,
    bucket: credential.bucket,
    accessKeyId: credential.accessKeyId,
    accessKeySecret: credential.accessKeySecret,
    stsToken: credential.securityToken,
  })
  await client.put(objectKey, file)
}

/** iOS 元信息登记的 sha256 全零占位（不走直传，设计 §2.4） */
export const IOS_SHA256_PLACEHOLDER = '0'.repeat(64)
