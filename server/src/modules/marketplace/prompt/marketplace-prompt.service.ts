import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import type { Repository } from 'typeorm'

import { AppEntity } from '../../appcenter/entities/app.entity'
import { MarketplacePromptEntity } from '../entities/marketplace-prompt.entity'
import type { PromptCreateDto, PromptQueryDto, PromptUpdateDto } from './dto/prompt.dto'

@Injectable()
export class MarketplacePromptService {
  constructor(
    @InjectRepository(MarketplacePromptEntity)
    private readonly repo: Repository<MarketplacePromptEntity>,
    @InjectRepository(AppEntity)
    private readonly appRepo: Repository<AppEntity>,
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

  async listAdmin(query: PromptQueryDto) {
    const page = Math.max(1, query.page ?? 1)
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20))
    const qb = this.repo.createQueryBuilder('p')
    if (query.appId) qb.andWhere('p.app_id = :appId', { appId: query.appId })
    if (query.status) qb.andWhere('p.status = :status', { status: query.status })
    if (query.category) qb.andWhere('p.category = :category', { category: query.category })
    if (query.keyword?.trim()) {
      qb.andWhere('(p.title ILIKE :kw OR p.summary ILIKE :kw OR p.content ILIKE :kw)', { kw: `%${query.keyword.trim()}%` })
    }
    qb.orderBy('p.sort_order', 'DESC').addOrderBy('p.update_time', 'DESC').skip((page - 1) * pageSize).take(pageSize)
    const [list, total] = await qb.getManyAndCount()
    return { list, total, page, pageSize }
  }

  async create(dto: PromptCreateDto): Promise<MarketplacePromptEntity> {
    const appId = await this.resolveAppId(dto.appId)
    const entity = this.repo.create({
      appId,
      title: dto.title.trim(),
      summary: (dto.summary ?? '').trim(),
      category: (dto.category ?? '通用').trim() || '通用',
      tags: Array.isArray(dto.tags) ? dto.tags : [],
      content: dto.content,
      recommendedTarget: dto.recommendedTarget ?? 'both',
      status: dto.status ?? 'draft',
      sortOrder: dto.sortOrder ?? 0,
      useCount: 0,
      authorType: 'official',
      authorMemberId: null,
      auditStatus: 'approved',
      pricingType: 'free',
      price: 0,
    })
    return this.repo.save(entity)
  }

  async update(id: string, dto: PromptUpdateDto): Promise<MarketplacePromptEntity> {
    const entity = await this.repo.findOne({ where: { id } })
    if (!entity) throw new NotFoundException('提示词不存在')
    if (dto.title !== undefined) entity.title = dto.title.trim()
    if (dto.summary !== undefined) entity.summary = dto.summary.trim()
    if (dto.category !== undefined) entity.category = dto.category.trim() || '通用'
    if (dto.tags !== undefined) entity.tags = dto.tags
    if (dto.content !== undefined) entity.content = dto.content
    if (dto.recommendedTarget !== undefined) entity.recommendedTarget = dto.recommendedTarget
    if (dto.status !== undefined) entity.status = dto.status
    if (dto.sortOrder !== undefined) entity.sortOrder = dto.sortOrder
    return this.repo.save(entity)
  }

  async remove(id: string): Promise<void> {
    const entity = await this.repo.findOne({ where: { id } })
    if (!entity) throw new NotFoundException('提示词不存在')
    await this.repo.softDelete(id)
  }

  async listPublished(appId: string, query: { keyword?: string, category?: string, page?: number, pageSize?: number }) {
    const page = Math.max(1, query.page ?? 1)
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20))

    const qb = this.repo.createQueryBuilder('p')
      .where('p.app_id = :appId', { appId })
      .andWhere('p.status = :status', { status: 'published' })
      .andWhere('p.audit_status = :auditStatus', { auditStatus: 'approved' })

    if (query.category?.trim()) {
      qb.andWhere('p.category = :category', { category: query.category.trim() })
    }
    if (query.keyword?.trim()) {
      qb.andWhere('(p.title ILIKE :kw OR p.summary ILIKE :kw OR p.content ILIKE :kw)', { kw: `%${query.keyword.trim()}%` })
    }

    qb.orderBy('p.sort_order', 'DESC').addOrderBy('p.update_time', 'DESC').skip((page - 1) * pageSize).take(pageSize)
    const [items, total] = await qb.getManyAndCount()

    const catRows = await this.repo.createQueryBuilder('p')
      .select('DISTINCT p.category', 'category')
      .where('p.app_id = :appId', { appId })
      .andWhere('p.status = :status', { status: 'published' })
      .andWhere('p.audit_status = :auditStatus', { auditStatus: 'approved' })
      .getRawMany<{ category: string }>()

    const categories = catRows.map(r => r.category).filter(Boolean)
    return { items, total, page, pageSize, categories }
  }

  async incrementUseCount(appId: string, id: string): Promise<void> {
    const entity = await this.repo.findOne({
      where: { id, appId, status: 'published', auditStatus: 'approved' },
    })
    if (!entity) throw new NotFoundException('提示词不存在或未上架')
    await this.repo.increment({ id }, 'useCount', 1)
  }
}
