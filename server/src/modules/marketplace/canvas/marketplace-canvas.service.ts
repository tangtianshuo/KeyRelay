import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { randomUUID } from 'node:crypto'
import type { Readable } from 'node:stream'
import type { Repository } from 'typeorm'

import { AppEntity } from '../../appcenter/entities/app.entity'
import { sanitizeCanvasWorkflowZip } from '../canvas-workflow-sanitizer'
import { MarketplaceCanvasEntity } from '../entities/marketplace-canvas.entity'
import { ALLOWED_COVER_MIMES, DEFAULT_MAX_ZIP_MB, MAX_COVER_BYTES } from '../marketplace.constants'
import { MARKETPLACE_STORAGE_SERVICE } from '../storage/marketplace-storage.service'
import type { MarketplaceStorageService } from '../storage/marketplace-storage.service'
import type { CanvasCreateDto, CanvasQueryDto, CanvasUpdateDto, UploadedFile } from './dto/canvas.dto'

function maxZipBytes(): number {
  const mb = Number(process.env.MARKETPLACE_MAX_ZIP_MB || DEFAULT_MAX_ZIP_MB)
  return (Number.isFinite(mb) && mb > 0 ? mb : DEFAULT_MAX_ZIP_MB) * 1024 * 1024
}

function detectCoverMagic(buffer: Buffer): 'png' | 'jpg' | 'webp' | null {
  if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47
    && buffer[4] === 0x0D && buffer[5] === 0x0A && buffer[6] === 0x1A && buffer[7] === 0x0A) {
    return 'png'
  }
  if (buffer.length >= 3 && buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) {
    return 'jpg'
  }
  if (buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF'
    && buffer.subarray(8, 12).toString('ascii') === 'WEBP') {
    return 'webp'
  }
  return null
}

function validateCover(cover: UploadedFile): { ext: string } {
  if (!cover.buffer || cover.buffer.length === 0) throw new BadRequestException('封面图不能为空')
  if (cover.buffer.length > MAX_COVER_BYTES) throw new BadRequestException('封面图大小不能超过 5MB')
  const ext = ALLOWED_COVER_MIMES[cover.mimetype]
  const magic = detectCoverMagic(cover.buffer)
  if (!ext || !magic || ext !== magic) {
    throw new BadRequestException('封面图仅支持合法的 PNG / JPG / WEBP 图片文件')
  }
  return { ext: magic }
}

function coverMimeFromKey(key: string): string {
  if (key.endsWith('.png')) return 'image/png'
  if (key.endsWith('.webp')) return 'image/webp'
  return 'image/jpeg'
}

@Injectable()
export class MarketplaceCanvasService {
  constructor(
    @InjectRepository(MarketplaceCanvasEntity)
    private readonly repo: Repository<MarketplaceCanvasEntity>,
    @InjectRepository(AppEntity)
    private readonly appRepo: Repository<AppEntity>,
    @Inject(MARKETPLACE_STORAGE_SERVICE)
    private readonly storage: MarketplaceStorageService,
  ) {}

  private async resolveAppId(appId?: string): Promise<string> {
    if (appId) return appId
    const novaKey = process.env.NOVA_APP_KEY
    if (novaKey) {
      const app = await this.appRepo.findOneBy({ appKey: novaKey })
      if (app) return app.id
    }
    const first = await this.appRepo.findOne({ where: {}, order: { createTime: 'ASC' } })
    if (first) return first.id
    throw new BadRequestException('未找到可用的归属应用，请先在应用中心创建应用')
  }

  async listAdmin(query: CanvasQueryDto) {
    const page = Math.max(1, query.page ?? 1)
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20))
    const qb = this.repo.createQueryBuilder('c')
    if (query.appId) qb.andWhere('c.app_id = :appId', { appId: query.appId })
    if (query.status) qb.andWhere('c.status = :status', { status: query.status })
    if (query.category) qb.andWhere('c.category = :category', { category: query.category })
    if (query.keyword?.trim()) {
      qb.andWhere('(c.title ILIKE :kw OR c.summary ILIKE :kw)', { kw: `%${query.keyword.trim()}%` })
    }
    qb.orderBy('c.sort_order', 'DESC').addOrderBy('c.update_time', 'DESC').skip((page - 1) * pageSize).take(pageSize)
    const [list, total] = await qb.getManyAndCount()
    return { list, total, page, pageSize }
  }

  async create(dto: CanvasCreateDto, zipFile?: UploadedFile, coverFile?: UploadedFile): Promise<MarketplaceCanvasEntity> {
    if (!zipFile?.buffer?.length) {
      throw new BadRequestException('请上传画布 ZIP 文件')
    }
    const sanitized = sanitizeCanvasWorkflowZip(zipFile.buffer)
    if (sanitized.fileSize > maxZipBytes()) {
      throw new BadRequestException(`清洗后的画布流程 ZIP 超过大小限制（最大 ${process.env.MARKETPLACE_MAX_ZIP_MB || DEFAULT_MAX_ZIP_MB}MB）`)
    }

    let coverStorageKey: string | null = null
    if (coverFile) {
      const { ext } = validateCover(coverFile)
      coverStorageKey = `covers/${randomUUID()}.${ext}`
    }

    const appId = await this.resolveAppId(dto.appId)
    const zipStorageKey = `canvases/${randomUUID()}.zip`

    await this.storage.put(zipStorageKey, sanitized.zipBuffer)
    if (coverFile && coverStorageKey) {
      try {
        await this.storage.put(coverStorageKey, coverFile.buffer)
      } catch (error) {
        await this.storage.delete(zipStorageKey)
        throw error
      }
    }

    const entity = this.repo.create({
      appId,
      title: dto.title.trim(),
      summary: (dto.summary ?? '').trim(),
      category: (dto.category ?? '通用流程').trim() || '通用流程',
      tags: Array.isArray(dto.tags) ? dto.tags : [],
      zipStorageKey,
      zipFileName: zipFile.originalname || `${dto.title.trim()}.zip`,
      zipFileSize: String(sanitized.fileSize),
      zipSha256: sanitized.sha256,
      coverStorageKey,
      projectCount: sanitized.projectCount,
      nodeCount: sanitized.nodeCount,
      status: dto.status ?? 'draft',
      sortOrder: dto.sortOrder ?? 0,
      useCount: 0,
      authorType: 'official',
      authorMemberId: null,
      auditStatus: 'approved',
      pricingType: 'free',
      price: 0,
    })

    try {
      return await this.repo.save(entity)
    } catch (error) {
      await this.storage.delete(zipStorageKey)
      if (coverStorageKey) await this.storage.delete(coverStorageKey)
      throw error
    }
  }

  async update(id: string, dto: CanvasUpdateDto, zipFile?: UploadedFile, coverFile?: UploadedFile): Promise<MarketplaceCanvasEntity> {
    const entity = await this.repo.findOne({ where: { id } })
    if (!entity) throw new NotFoundException('画布模板不存在')

    const oldZipKey = entity.zipStorageKey
    const oldCoverKey = entity.coverStorageKey
    let newZipKey: string | null = null
    let newCoverKey: string | null = null

    if (zipFile) {
      const sanitized = sanitizeCanvasWorkflowZip(zipFile.buffer)
      if (sanitized.fileSize > maxZipBytes()) {
        throw new BadRequestException(`清洗后的画布流程 ZIP 超过大小限制（最大 ${process.env.MARKETPLACE_MAX_ZIP_MB || DEFAULT_MAX_ZIP_MB}MB）`)
      }
      newZipKey = `canvases/${randomUUID()}.zip`
      await this.storage.put(newZipKey, sanitized.zipBuffer)
      entity.zipStorageKey = newZipKey
      entity.zipFileName = zipFile.originalname || entity.zipFileName
      entity.zipFileSize = String(sanitized.fileSize)
      entity.zipSha256 = sanitized.sha256
      entity.projectCount = sanitized.projectCount
      entity.nodeCount = sanitized.nodeCount
    }

    if (coverFile) {
      try {
        const { ext } = validateCover(coverFile)
        newCoverKey = `covers/${randomUUID()}.${ext}`
        await this.storage.put(newCoverKey, coverFile.buffer)
        entity.coverStorageKey = newCoverKey
      } catch (error) {
        if (newZipKey) await this.storage.delete(newZipKey)
        throw error
      }
    }

    if (dto.title !== undefined) entity.title = dto.title.trim()
    if (dto.summary !== undefined) entity.summary = dto.summary.trim()
    if (dto.category !== undefined) entity.category = dto.category.trim() || '通用流程'
    if (dto.tags !== undefined) entity.tags = dto.tags
    if (dto.status !== undefined) entity.status = dto.status
    if (dto.sortOrder !== undefined) entity.sortOrder = dto.sortOrder

    let saved: MarketplaceCanvasEntity
    try {
      saved = await this.repo.save(entity)
    } catch (error) {
      if (newZipKey) await this.storage.delete(newZipKey).catch(() => {})
      if (newCoverKey) await this.storage.delete(newCoverKey).catch(() => {})
      throw error
    }

    // DB 已提交成功：旧文件清理为尽力而为，失败绝不回滚或误删新文件
    const logger = new Logger(MarketplaceCanvasService.name)
    if (newZipKey && oldZipKey && oldZipKey !== newZipKey) {
      await this.storage.delete(oldZipKey).catch(err => logger.warn(`清理旧画布文件失败 ${oldZipKey}: ${err}`))
    }
    if (newCoverKey && oldCoverKey && oldCoverKey !== newCoverKey) {
      await this.storage.delete(oldCoverKey).catch(err => logger.warn(`清理旧封面文件失败 ${oldCoverKey}: ${err}`))
    }
    return saved
  }

  async remove(id: string): Promise<void> {
    const entity = await this.repo.findOne({ where: { id } })
    if (!entity) throw new NotFoundException('画布模板不存在')
    await this.repo.softDelete(id)
  }

  async getAdminCoverStream(id: string): Promise<{ stream: Readable, mimeType: string }> {
    const entity = await this.repo.findOne({ where: { id } })
    if (!entity?.coverStorageKey || !(await this.storage.exists(entity.coverStorageKey))) {
      throw new NotFoundException('封面图不存在')
    }
    return {
      stream: this.storage.getStream(entity.coverStorageKey),
      mimeType: coverMimeFromKey(entity.coverStorageKey),
    }
  }

  async getAdminZipStream(id: string): Promise<{ stream: Readable, fileName: string }> {
    const entity = await this.repo.findOne({ where: { id } })
    if (!entity || !(await this.storage.exists(entity.zipStorageKey))) {
      throw new NotFoundException('画布流程 ZIP 不存在')
    }
    return {
      stream: this.storage.getStream(entity.zipStorageKey),
      fileName: entity.zipFileName || `${entity.title}.zip`,
    }
  }

  async listPublished(appId: string, query: { keyword?: string, category?: string, page?: number, pageSize?: number }) {
    const page = Math.max(1, query.page ?? 1)
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20))

    const qb = this.repo.createQueryBuilder('c')
      .where('c.app_id = :appId', { appId })
      .andWhere('c.status = :status', { status: 'published' })
      .andWhere('c.audit_status = :auditStatus', { auditStatus: 'approved' })

    if (query.category?.trim()) {
      qb.andWhere('c.category = :category', { category: query.category.trim() })
    }
    if (query.keyword?.trim()) {
      qb.andWhere('(c.title ILIKE :kw OR c.summary ILIKE :kw)', { kw: `%${query.keyword.trim()}%` })
    }

    qb.orderBy('c.sort_order', 'DESC').addOrderBy('c.update_time', 'DESC').skip((page - 1) * pageSize).take(pageSize)
    const [items, total] = await qb.getManyAndCount()

    const catRows = await this.repo.createQueryBuilder('c')
      .select('DISTINCT c.category', 'category')
      .where('c.app_id = :appId', { appId })
      .andWhere('c.status = :status', { status: 'published' })
      .andWhere('c.audit_status = :auditStatus', { auditStatus: 'approved' })
      .getRawMany<{ category: string }>()

    const categories = catRows.map(r => r.category).filter(Boolean)
    return { items, total, page, pageSize, categories }
  }

  async getPublishedCoverStream(appId: string, id: string): Promise<{ stream: Readable, mimeType: string }> {
    const entity = await this.repo.findOne({
      where: { id, appId, status: 'published', auditStatus: 'approved' },
    })
    if (!entity?.coverStorageKey || !(await this.storage.exists(entity.coverStorageKey))) {
      throw new NotFoundException('封面图不存在')
    }
    return {
      stream: this.storage.getStream(entity.coverStorageKey),
      mimeType: coverMimeFromKey(entity.coverStorageKey),
    }
  }

  async downloadPublishedZip(appId: string, id: string): Promise<{ stream: Readable, fileName: string }> {
    const entity = await this.repo.findOne({
      where: { id, appId, status: 'published', auditStatus: 'approved' },
    })
    if (!entity || !(await this.storage.exists(entity.zipStorageKey))) {
      throw new NotFoundException('画布模板不存在或未上架')
    }
    await this.repo.increment({ id }, 'useCount', 1)
    return {
      stream: this.storage.getStream(entity.zipStorageKey),
      fileName: entity.zipFileName || `${entity.title}.zip`,
    }
  }
}
