import { Logger } from '@nestjs/common'
import { createHash, createHmac } from 'node:crypto'

import { businessError } from '../../../common/exceptions/business-error'
import { AppcenterErrorCode } from '../error-codes'
import type { IconUploadCredentialVo, ObjectHead, StorageService, UploadCredentialVo } from './storage.service'

const DEFAULT_SIGN_EXPIRES_SECONDS = 2 * 60 * 60
const PUT_EXPIRES_SECONDS = 3600
const R2_REGION = 'auto'
const S3_SERVICE = 's3'

export interface R2StorageOptions {
  accountId?: string
  endpoint?: string
  bucket: string
  accessKeyId: string
  secretAccessKey: string
  publicBaseUrl?: string
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, ch => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`)
}

function encodeObjectPath(objectKey: string): string {
  return objectKey.split('/').map(encodeRfc3986).join('/')
}

function buildContentDisposition(fileName: string): string {
  const asciiFallback = fileName.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_')
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(fileName)}`
}

function hmac(key: string | Buffer, data: string): Buffer {
  return createHmac('sha256', key).update(data, 'utf8').digest()
}

function formatAmzDate(date: Date): { amzDate: string, dateStamp: string } {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, '')
  return { amzDate: iso, dateStamp: iso.slice(0, 8) }
}

/**
 * Cloudflare R2 对象存储实现（S3 兼容协议 + 纯 node:crypto SigV4 同步预签名，零额外依赖）。
 * 支持私有桶 Presigned PUT 上传、Presigned GET 下载，以及可选 R2 自定义域名公网下载。
 */
export class R2StorageService implements StorageService {
  private readonly logger = new Logger(R2StorageService.name)
  private readonly endpointUrl: URL
  private readonly publicBaseUrl: string | null

  constructor(private readonly options: R2StorageOptions) {
    const rawEndpoint = options.endpoint?.trim()
      || (options.accountId?.trim() ? `https://${options.accountId.trim()}.r2.cloudflarestorage.com` : '')
    if (!rawEndpoint) {
      throw new Error('R2StorageService requires R2_ENDPOINT or R2_ACCOUNT_ID')
    }
    this.endpointUrl = new URL(rawEndpoint)
    this.publicBaseUrl = options.publicBaseUrl?.trim() ? options.publicBaseUrl.trim().replace(/\/+$/, '') : null
  }

  isConfigured(): boolean {
    return true
  }

  private presignUrl(
    method: 'GET' | 'PUT' | 'HEAD' | 'DELETE',
    objectKey: string,
    expiresSeconds: number,
    extraQuery?: Record<string, string>,
  ): string {
    const now = new Date()
    const { amzDate, dateStamp } = formatAmzDate(now)
    const credentialScope = `${dateStamp}/${R2_REGION}/${S3_SERVICE}/aws4_request`
    const canonicalUri = `/${encodeRfc3986(this.options.bucket)}/${encodeObjectPath(objectKey)}`
    const host = this.endpointUrl.host

    const params: Record<string, string> = {
      'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
      'X-Amz-Credential': `${this.options.accessKeyId}/${credentialScope}`,
      'X-Amz-Date': amzDate,
      'X-Amz-Expires': String(Math.min(604800, Math.max(1, Math.floor(expiresSeconds)))),
      'X-Amz-SignedHeaders': 'host',
      ...(extraQuery ?? {}),
    }

    const canonicalQuery = Object.keys(params)
      .sort()
      .map(key => `${encodeRfc3986(key)}=${encodeRfc3986(params[key])}`)
      .join('&')

    const canonicalRequest = [
      method,
      canonicalUri,
      canonicalQuery,
      `host:${host}\n`,
      'host',
      'UNSIGNED-PAYLOAD',
    ].join('\n')

    const requestHash = createHash('sha256').update(canonicalRequest, 'utf8').digest('hex')
    const stringToSign = ['AWS4-HMAC-SHA256', amzDate, credentialScope, requestHash].join('\n')

    const kDate = hmac(`AWS4${this.options.secretAccessKey}`, dateStamp)
    const kRegion = hmac(kDate, R2_REGION)
    const kService = hmac(kRegion, S3_SERVICE)
    const kSigning = hmac(kService, 'aws4_request')
    const signature = hmac(kSigning, stringToSign).toString('hex')

    return `${this.endpointUrl.origin}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`
  }

  async issueUploadCredential(input: { objectKey: string, blockmapObjectKey: string }): Promise<UploadCredentialVo> {
    const expiration = new Date(Date.now() + PUT_EXPIRES_SECONDS * 1000).toISOString()
    return {
      provider: 'r2',
      region: R2_REGION,
      bucket: this.options.bucket,
      objectKey: input.objectKey,
      blockmapObjectKey: input.blockmapObjectKey,
      uploadUrl: this.presignUrl('PUT', input.objectKey, PUT_EXPIRES_SECONDS),
      blockmapUploadUrl: this.presignUrl('PUT', input.blockmapObjectKey, PUT_EXPIRES_SECONDS),
      accessKeyId: '',
      accessKeySecret: '',
      securityToken: '',
      expiration,
    }
  }

  async issueIconUploadCredential(objectKey: string): Promise<IconUploadCredentialVo> {
    const expiration = new Date(Date.now() + PUT_EXPIRES_SECONDS * 1000).toISOString()
    return {
      provider: 'r2',
      region: R2_REGION,
      bucket: this.options.bucket,
      objectKey,
      uploadUrl: this.presignUrl('PUT', objectKey, PUT_EXPIRES_SECONDS),
      accessKeyId: '',
      accessKeySecret: '',
      securityToken: '',
      expiration,
    }
  }

  async headObject(objectKey: string): Promise<ObjectHead | null> {
    const url = this.presignUrl('HEAD', objectKey, 300)
    const res = await fetch(url, { method: 'HEAD' })
    if (res.status === 404) return null
    if (!res.ok) {
      this.logger.warn(`R2 headObject 失败 (${res.status}): ${objectKey}`)
      throw businessError(`查询对象元信息失败（HTTP ${res.status}）`, {
        code: AppcenterErrorCode.STS_ISSUE_FAILED,
      })
    }
    const contentLength = Number(res.headers.get('content-length') ?? 0)
    return { contentLength: Number.isFinite(contentLength) ? contentLength : 0 }
  }

  async deleteObject(objectKey: string): Promise<void> {
    const url = this.presignUrl('DELETE', objectKey, 300)
    const res = await fetch(url, { method: 'DELETE' })
    if (res.status === 404 || res.ok) return
    this.logger.warn(`R2 deleteObject 失败 (${res.status}): ${objectKey}`)
    throw businessError(`删除对象失败（HTTP ${res.status}）`, {
      code: AppcenterErrorCode.STS_ISSUE_FAILED,
    })
  }

  signGetUrl(
    objectKey: string,
    expiresSeconds = DEFAULT_SIGN_EXPIRES_SECONDS,
    downloadFileName?: string,
  ): string {
    if (this.publicBaseUrl && !downloadFileName) {
      return `${this.publicBaseUrl}/${encodeObjectPath(objectKey)}`
    }
    const extraQuery = downloadFileName
      ? { 'response-content-disposition': buildContentDisposition(downloadFileName) }
      : undefined
    return this.presignUrl('GET', objectKey, expiresSeconds, extraQuery)
  }
}
