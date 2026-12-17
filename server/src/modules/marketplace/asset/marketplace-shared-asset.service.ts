import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { createHash, randomUUID } from 'node:crypto'
import type { Readable } from 'node:stream'
import type { Repository } from 'typeorm'

import { MarketplaceSharedAssetEntity } from '../entities/marketplace-shared-asset.entity'
import { ALLOWED_COVER_MIMES, MAX_COVER_BYTES } from '../marketplace.constants'
import { MARKETPLACE_STORAGE_SERVICE } from '../storage/marketplace-storage.service'
import type { MarketplaceStorageService } from '../storage/marketplace-storage.service'
import type { PublishSharedAssetDto, SharedAssetItemDto, SharedAssetQueryDto, UploadedAssetFile } from './dto/shared-asset.dto'

const MAX_IMAGE_PAYLOAD_BYTES = 15 * 1024 * 1024
const MAX_ROOM3D_JSON_BYTES = 2 * 1024 * 1024
const MAX_MEMBER_PUBLISHED_ASSETS = 200

function detectImageMagic(buffer: Buffer): { ext: 'png' | 'jpg' | 'webp', mime: string } | null {
  if (
    buffer.length >= 8
    && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47
    && buffer[4] === 0x0D && buffer[5] === 0x0A && buffer[6] === 0x1A && buffer[7] === 0x0A
  ) {
    return { ext: 'png', mime: 'image/png' }
  }
  if (buffer.length >= 3 && buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) {
    return { ext: 'jpg', mime: 'image/jpeg' }
  }
  if (
    buffer.length >= 12
    && buffer.subarray(0, 4).toString('ascii') === 'RIFF'
    && buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' }
  }
  return null
}

function validateImageBuffer(file: UploadedAssetFile, maxBytes: number, label: string): { ext: string, mime: string } {
  if (!file?.buffer || file.buffer.length === 0) {
    throw new BadRequestException(`${label}不能为空`)
  }
  if (file.buffer.length > maxBytes) {
    throw new BadRequestException(`${label}大小超过限制（最大 ${Math.round(maxBytes / (1024 * 1024))}MB）`)
  }
  const allowedExt = ALLOWED_COVER_MIMES[file.mimetype]
  const magic = detectImageMagic(file.buffer)
  if (!allowedExt || !magic || allowedExt !== magic.ext) {
    throw new BadRequestException(`${label}仅支持合法的 PNG / JPG / WEBP 图片文件`)
  }
  return magic
}

function stripTransientRoom3DFields(raw: Record<string, unknown>): Record<string, unknown> {
  const cloned = JSON.parse(JSON.stringify(raw)) as Record<string, unknown>
  delete cloned.snapshotDataUrl
  return cloned
}

function parseJsonStringArray(raw?: string): string[] {
  if (!raw?.trim()) return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((item): item is string => typeof item === 'string')
      .map(s => s.trim())
      .filter(Boolean)
      .slice(0, 12)
  } catch {
    return []
  }
}

function parseJsonMeta(raw?: string): Record<string, unknown> {
  if (!raw?.trim()) return {}
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return parsed as Record<string, unknown>
  } catch {
    return {}
  }
}

function toDto(entity: MarketplaceSharedAssetEntity, viewerMemberId: string): SharedAssetItemDto {
  return {
    id: entity.id,
    kind: entity.kind,
    title: entity.title,
    summary: entity.summary || '',
    category: entity.category || '通用',
    tags: Array.isArray(entity.tags) ? entity.tags : [],
    payloadMimeType: entity.payloadMimeType,
    payloadSize: Number(entity.payloadSize || 0),
    payloadSha256: entity.payloadSha256,
    hasCover: Boolean(entity.coverStorageKey || entity.kind === 'image'),
    meta: entity.meta || {},
    authorName: entity.authorName || '匿名设计师',
    useCount: entity.useCount || 0,
    isOwner: entity.authorMemberId === viewerMemberId,
    createdAt: entity.createTime instanceof Date ? entity.createTime.toISOString() : String(entity.createTime || ''),
  }
}

@Injectable()
export class MarketplaceSharedAssetService {
  constructor(
    @InjectRepository(MarketplaceSharedAssetEntity)
    private readonly repo: Repository<MarketplaceSharedAssetEntity>,
    @Inject(MARKETPLACE_STORAGE_SERVICE)
    private readonly storage: MarketplaceStorageService,
  ) {}

  async listPublished(
    appId: string,
    viewerMemberId: string,
    query: SharedAssetQueryDto,
  ): Promise<{ items: SharedAssetItemDto[], total: number, categories: string[] }> {
    const page = Math.max(1, query.page ?? 1)
    const pageSize = Math.min(50, Math.max(1, query.pageSize ?? 20))

    const qb = this.repo.createQueryBuilder('a')
      .where('a.app_id = :appId', { appId })
      .andWhere('a.status = :status', { status: 'published' })

    if (query.kind) {
      qb.andWhere('a.kind = :kind', { kind: query.kind })
    }
    if (query.category?.trim()) {
      qb.andWhere('a.category = :category', { category: query.category.trim() })
    }
    if (query.mineOnly) {
      qb.andWhere('a.author_member_id = :memberId', { memberId: viewerMemberId })
    }
    if (query.keyword?.trim()) {
      qb.andWhere('(a.title ILIKE :kw OR a.summary ILIKE :kw OR a.tags::text ILIKE :kw)', {
        kw: `%${query.keyword.trim()}%`,
      })
    }

    qb.orderBy('a.create_time', 'DESC').skip((page - 1) * pageSize).take(pageSize)
    const [rows, total] = await qb.getManyAndCount()

    const catRows = await this.repo.createQueryBuilder('a')
      .select('DISTINCT a.category', 'category')
      .where('a.app_id = :appId', { appId })
      .andWhere('a.status = :status', { status: 'published' })
      .getRawMany<{ category: string }>()

    const categories = catRows.map(r => r.category).filter(Boolean)
    return {
      items: rows.map(row => toDto(row, viewerMemberId)),
      total,
      categories,
    }
  }

  async publish(
    appId: string,
    author: { id: string, name: string },
    dto: PublishSharedAssetDto,
    payloadFile?: UploadedAssetFile,
    coverFile?: UploadedAssetFile,
  ): Promise<SharedAssetItemDto> {
    const title = dto.title?.trim()
    if (!title) {
      throw new BadRequestException('请填写资产标题')
    }
    if (!payloadFile?.buffer?.length) {
      throw new BadRequestException('请上传资产文件')
    }

    const activeCount = await this.repo.count({
      where: { appId, authorMemberId: author.id, status: 'published' },
    })
    if (activeCount >= MAX_MEMBER_PUBLISHED_ASSETS) {
      throw new BadRequestException(`每位会员最多发布 ${MAX_MEMBER_PUBLISHED_ASSETS} 个公共共享资产，请先撤回旧资产后再发布`)
    }

    const assetUuid = randomUUID()
    let payloadBuffer: Buffer
    let payloadMimeType: string
    let payloadExt: string

    if (dto.kind === 'image') {
      const checked = validateImageBuffer(payloadFile, MAX_IMAGE_PAYLOAD_BYTES, '图片资产')
      payloadBuffer = payloadFile.buffer
      payloadMimeType = checked.mime
      payloadExt = checked.ext
    } else if (dto.kind === 'room3d') {
      if (payloadFile.buffer.length > MAX_ROOM3D_JSON_BYTES) {
        throw new BadRequestException('3D 场景数据大小不能超过 2MB')
      }
      let parsed: unknown
      try {
        parsed = JSON.parse(payloadFile.buffer.toString('utf8'))
      } catch {
        throw new BadRequestException('3D 场景数据不是合法的 JSON 文件')
      }
      if (
        !parsed
        || typeof parsed !== 'object'
        || Array.isArray(parsed)
        || (parsed as Record<string, unknown>).schemaVersion !== 2
        || typeof (parsed as Record<string, unknown>).architecture !== 'object'
        || (parsed as Record<string, unknown>).architecture === null
      ) {
        throw new BadRequestException('3D 场景数据必须为 schemaVersion=2 且包含 architecture 结构')
      }
      const cleaned = stripTransientRoom3DFields(parsed as Record<string, unknown>)
      payloadBuffer = Buffer.from(JSON.stringify(cleaned), 'utf8')
      if (payloadBuffer.length > MAX_ROOM3D_JSON_BYTES) {
        throw new BadRequestException('3D 场景数据大小不能超过 2MB')
      }
      payloadMimeType = 'application/json'
      payloadExt = 'json'
    } else {
      throw new BadRequestException('不支持的资产类型')
    }

    let coverStorageKey: string | null = null
    let coverMimeType: string | null = null
    if (coverFile?.buffer?.length) {
      const checkedCover = validateImageBuffer(coverFile, MAX_COVER_BYTES, '封面图')
      coverStorageKey = `shared-assets/${appId}/${assetUuid}/cover.${checkedCover.ext}`
      coverMimeType = checkedCover.mime
    }

    const payloadStorageKey = `shared-assets/${appId}/${assetUuid}/payload.${payloadExt}`
    const payloadSha256 = createHash('sha256').update(payloadBuffer).digest('hex')

    await this.storage.put(payloadStorageKey, payloadBuffer)
    if (coverFile && coverStorageKey) {
      try {
        await this.storage.put(coverStorageKey, coverFile.buffer)
      } catch (err) {
        await this.storage.delete(payloadStorageKey).catch(() => {})
        throw err
      }
    }

    const entity = this.repo.create({
      appId,
      kind: dto.kind,
      title,
      summary: (dto.summary || '').trim().slice(0, 500),
      category: (dto.category || (dto.kind === 'room3d' ? '3D 场景' : '效果图')).trim().slice(0, 64),
      tags: parseJsonStringArray(dto.tags),
      payloadStorageKey,
      payloadMimeType,
      payloadSize: String(payloadBuffer.length),
      payloadSha256,
      coverStorageKey,
      coverMimeType,
      meta: parseJsonMeta(dto.meta),
      authorMemberId: author.id,
      authorName: (author.name || '设计师').trim().slice(0, 64),
      status: 'published',
      useCount: 0,
    })

    const saved = await this.repo.save(entity)
    return toDto(saved, author.id)
  }

  async getCoverStream(appId: string, id: string): Promise<{ stream: Readable, mimeType: string }> {
    const entity = await this.repo.findOne({ where: { id, appId, status: 'published' } })
    if (!entity) throw new NotFoundException('共享资产不存在')

    const key = entity.coverStorageKey || (entity.kind === 'image' ? entity.payloadStorageKey : null)
    const mimeType = entity.coverMimeType || (entity.kind === 'image' ? entity.payloadMimeType : null)
    if (!key || !mimeType) throw new NotFoundException('该资产没有封面图')

    return { stream: this.storage.getStream(key), mimeType }
  }

  async downloadPayloadStream(
    appId: string,
    id: string,
  ): Promise<{ stream: Readable, mimeType: string, fileName: string }> {
    const entity = await this.repo.findOne({ where: { id, appId, status: 'published' } })
    if (!entity) throw new NotFoundException('共享资产不存在')

    await this.repo.increment({ id: entity.id }, 'useCount', 1)
    const ext = entity.kind === 'room3d' ? 'json' : (entity.payloadMimeType === 'image/jpeg' ? 'jpg' : entity.payloadMimeType === 'image/webp' ? 'webp' : 'png')
    return {
      stream: this.storage.getStream(entity.payloadStorageKey),
      mimeType: entity.payloadMimeType,
      fileName: `${entity.title || 'asset'}.${ext}`,
    }
  }

  async removeByAuthor(appId: string, id: string, memberId: string): Promise<void> {
    const entity = await this.repo.findOne({ where: { id, appId, status: 'published' } })
    if (!entity) throw new NotFoundException('共享资产不存在或已撤回')
    if (entity.authorMemberId !== memberId) {
      throw new ForbiddenException('仅资产发布者可撤回该共享资产')
    }

    entity.status = 'deleted'
    await this.repo.save(entity)
    await this.storage.delete(entity.payloadStorageKey).catch(() => {})
    if (entity.coverStorageKey) {
      await this.storage.delete(entity.coverStorageKey).catch(() => {})
    }
  }
}
