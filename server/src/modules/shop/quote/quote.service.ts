/*
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 报价服务：供应商自助维护（新增即上架 / 改价即时生效 / 暂停恢复 / 延期）与公开白名单查询
 * （无前置审核——上架条件只有系统自动校验；改价写事件审计留前后值）（供应商端重新设计 §5.3 / §6）
 */
import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import type { Repository } from 'typeorm'

import type { QuoteCreateDto, QuoteExtendDto, QuotePublicVo, QuoteSelfVo, QuoteUpdateDto } from './quote.dto'
import { businessError } from '../../../common/exceptions/business-error'
import type { PageResult } from '../../../common/interfaces/page-result.interface'
import { ModelEntity } from '../entities/model.entity'
import { QuoteEntity } from '../entities/quote.entity'
import { ShopSupplierEntity } from '../entities/supplier.entity'
import { ShopErrorCode } from '../error-codes'
import {
  MODEL_STATUS,
  QUOTE_DEFAULT_VALID_DAYS,
  QUOTE_SOURCE_TYPE,
  QUOTE_STATUS,
  SHOP_EVENT_BIZ_TYPE_QUOTE,
} from '../shop.constants'

@Injectable()
export class QuoteService {
  constructor(
    @InjectRepository(QuoteEntity)
    private readonly quoteRepository: Repository<QuoteEntity>,
    @InjectRepository(ModelEntity)
    private readonly modelRepository: Repository<ModelEntity>,
    @InjectRepository(ShopSupplierEntity)
    private readonly supplierRepository: Repository<ShopSupplierEntity>,
  ) {}

  /** 可选模型清单（在库 active 模型，供应商新增报价的选择源；供应商不可自由输入模型） */
  async listSelectableModels(): Promise<{ id: string, vendor: string, name: string, displayName: string }[]> {
    const models = await this.modelRepository.find({ where: { status: MODEL_STATUS.ACTIVE }, order: { vendor: 'ASC' } })
    return models.map(m => ({ id: m.id, vendor: m.vendor, name: m.name, displayName: m.displayName }))
  }

  /** 新增报价：模型在库且 active、云厂商来源必填云厂商名、折扣边界——通过即上架（无人工审核） */
  async create(supplierId: string, memberId: string, dto: QuoteCreateDto): Promise<QuoteSelfVo> {
    const model = await this.modelRepository.findOne({ where: { id: dto.modelId } })
    if (model?.status !== MODEL_STATUS.ACTIVE) {
      throw businessError(ShopErrorCode.QUOTE_MODEL_INVALID.message, { code: ShopErrorCode.QUOTE_MODEL_INVALID })
    }
    const cloudVendor = dto.sourceType === QUOTE_SOURCE_TYPE.CLOUD ? (dto.cloudVendor?.trim() ?? '') : ''
    if (dto.sourceType === QUOTE_SOURCE_TYPE.CLOUD && cloudVendor === '') {
      throw businessError(ShopErrorCode.QUOTE_CLOUD_VENDOR_REQUIRED.message, { code: ShopErrorCode.QUOTE_CLOUD_VENDOR_REQUIRED })
    }

    const entity = this.quoteRepository.create({
      supplierId,
      modelId: model.id,
      sourceType: dto.sourceType,
      cloudVendor,
      region: dto.region,
      discountPermille: dto.discountPermille,
      taxIncluded: dto.taxIncluded ?? false,
      validUntil: new Date(Date.now() + (dto.validDays ?? QUOTE_DEFAULT_VALID_DAYS) * 24 * 60 * 60 * 1000),
      publicNote: dto.publicNote?.trim() ?? '',
      status: QUOTE_STATUS.ACTIVE,
      createdBy: memberId,
      createdByType: QUOTE_SOURCE_TYPE.SUPPLIER,
    })
    try {
      const saved = await this.quoteRepository.save(entity)
      return this.toSelfVo(saved, model)
    }
    catch (err) {
      // 五元组唯一冲突（并发重复提交兜底）转业务码
      if ((err as { code?: string }).code === '23505') {
        throw businessError(ShopErrorCode.QUOTE_DUPLICATED.message, { code: ShopErrorCode.QUOTE_DUPLICATED })
      }
      throw err
    }
  }

  /** 本人报价分页（在售 / 暂停 / 已过期筛选；含模型信息） */
  async getSelfPage(supplierId: string, status: string | undefined, pageNo: number, pageSize: number): Promise<PageResult<QuoteSelfVo>> {
    const qb = this.quoteRepository.createQueryBuilder('q')
      .where('q.supplierId = :supplierId', { supplierId })
    if (status) {
      qb.andWhere('q.status = :status', { status })
    }
    qb.orderBy('q.updateTime', 'DESC')
    qb.skip((pageNo - 1) * pageSize)
    qb.take(pageSize)
    const [list, total] = await qb.getManyAndCount()
    const models = await this.loadModels(list.map(q => q.modelId))
    return {
      list: list.map(q => this.toSelfVo(q, models.get(q.modelId))),
      total,
    }
  }

  /**
   * 修改报价（折扣 / 含税 / 可见备注）：active / paused 可改（下架后改价，重新上架即恢复展示——
   * 功能清单 §2.7），expired 须先延期；**改价即时生效**，前后值写事件审计
   */
  async update(supplierId: string, quoteId: string, dto: QuoteUpdateDto): Promise<QuoteSelfVo> {
    const quote = await this.getOwnQuote(supplierId, quoteId)
    if (quote.status === QUOTE_STATUS.EXPIRED) {
      throw businessError(ShopErrorCode.QUOTE_STATUS_FORBIDDEN.message, { code: ShopErrorCode.QUOTE_STATUS_FORBIDDEN })
    }
    const before = quote.discountPermille
    if (dto.discountPermille !== undefined) quote.discountPermille = dto.discountPermille
    if (dto.taxIncluded !== undefined) quote.taxIncluded = dto.taxIncluded
    if (dto.publicNote !== undefined) quote.publicNote = dto.publicNote.trim()
    const saved = await this.quoteRepository.save(quote)
    if (before !== saved.discountPermille) {
      await this.recordPriceChange(quote, before, saved.discountPermille)
    }
    const model = (await this.loadModels([saved.modelId])).get(saved.modelId)
    return this.toSelfVo(saved, model)
  }

  /** 暂停（active → paused）；已在暂停 / 过期态幂等返回 */
  async pause(supplierId: string, quoteId: string): Promise<void> {
    const quote = await this.getOwnQuote(supplierId, quoteId)
    if (quote.status === QUOTE_STATUS.ACTIVE) {
      quote.status = QUOTE_STATUS.PAUSED
      await this.quoteRepository.save(quote)
    }
  }

  /** 重新上架（paused → active）；过期报价须先延期（有效期是上架前置条件） */
  async resume(supplierId: string, quoteId: string): Promise<void> {
    const quote = await this.getOwnQuote(supplierId, quoteId)
    if (quote.status !== QUOTE_STATUS.PAUSED) {
      throw businessError(ShopErrorCode.QUOTE_STATUS_FORBIDDEN.message, { code: ShopErrorCode.QUOTE_STATUS_FORBIDDEN })
    }
    if (quote.validUntil.getTime() <= Date.now()) {
      throw businessError(ShopErrorCode.QUOTE_VALID_UNTIL_INVALID.message, { code: ShopErrorCode.QUOTE_VALID_UNTIL_INVALID })
    }
    quote.status = QUOTE_STATUS.ACTIVE
    await this.quoteRepository.save(quote)
  }

  /** 延长有效期：从「当前有效期」与「当前时刻」的较晚者起算加 days（active / paused / expired 均可）；过期即复活为在售 */
  async extend(supplierId: string, quoteId: string, dto: QuoteExtendDto): Promise<void> {
    const quote = await this.getOwnQuote(supplierId, quoteId)
    const base = quote.validUntil.getTime() > Date.now() ? quote.validUntil.getTime() : Date.now()
    quote.validUntil = new Date(base + dto.days * 24 * 60 * 60 * 1000)
    if (quote.status === QUOTE_STATUS.EXPIRED) {
      quote.status = QUOTE_STATUS.ACTIVE
    }
    await this.quoteRepository.save(quote)
  }

  /**
   * 公开白名单查询（大厅唯一合法出口）：只出 active 且未过期报价 + 供应商简称 / 编号 + 售卖能力标签；
   * 绝不含供应商真名 / 联系方式 / 内部备注 / 成本。筛选：模型 / 来源 / 云厂商 / 版本 / 折扣区间 / 关键字；
   * 排序折扣最低优先（同价更新最新）；分页硬上限防爬（单页最多 50 条）
   */
  async getPublicPage(filters: {
    modelId?: string
    vendor?: string
    sourceType?: string
    cloudVendor?: string
    region?: string
    discountMin?: number
    discountMax?: number
    keyword?: string
    pageNo: number
    pageSize: number
  }): Promise<PageResult<QuotePublicVo>> {
    const qb = this.quoteRepository.createQueryBuilder('q')
      .where('q.status = :status', { status: QUOTE_STATUS.ACTIVE })
      // 到期即时过滤（P0 无定时任务，查询时兜底；P1 定时置态后此条件仍为双保险）
      .andWhere('q.validUntil > :now', { now: new Date() })

    if (filters.modelId) {
      qb.andWhere('q.modelId = :modelId', { modelId: filters.modelId })
    }
    if (filters.sourceType) {
      qb.andWhere('q.sourceType = :sourceType', { sourceType: filters.sourceType })
    }
    if (filters.cloudVendor) {
      qb.andWhere('q.cloudVendor = :cloudVendor', { cloudVendor: filters.cloudVendor })
    }
    if (filters.region) {
      qb.andWhere('q.region = :region', { region: filters.region })
    }
    if (filters.discountMin !== undefined) {
      qb.andWhere('q.discountPermille >= :discountMin', { discountMin: filters.discountMin })
    }
    if (filters.discountMax !== undefined) {
      qb.andWhere('q.discountPermille <= :discountMax', { discountMax: filters.discountMax })
    }
    if (filters.keyword?.trim() || filters.vendor) {
      // 模型维度的筛选经子查询（vendor 与关键字命中的模型集合内联过滤）
      const sub = this.modelRepository.createQueryBuilder('m')
        .select('m.id')
        .where('m.status = :mstatus', { mstatus: MODEL_STATUS.ACTIVE })
      if (filters.vendor) {
        sub.andWhere('m.vendor = :vendor', { vendor: filters.vendor })
      }
      if (filters.keyword?.trim()) {
        sub.andWhere('(m.name ILIKE :kw OR m.displayName ILIKE :kw OR m.vendor ILIKE :kw)', { kw: `%${filters.keyword.trim()}%` })
      }
      qb.andWhere(`q.modelId IN (${sub.getQuery()})`)
      qb.setParameters(sub.getParameters())
    }

    // 排序：折扣最低（默认）/ 同价更新最新；分页硬上限（防爬）
    const pageNo = Math.max(filters.pageNo, 1)
    const pageSize = Math.min(Math.max(filters.pageSize, 1), 50)
    qb.orderBy('q.discountPermille', 'ASC').addOrderBy('q.updateTime', 'DESC')
    qb.skip((pageNo - 1) * pageSize)
    qb.take(pageSize)
    const [list, total] = await qb.getManyAndCount()

    // 两步装配：批量装载模型与在售供应商标签（供应商 active 的报价才展示——暂停 / 拉黑主体灰显下架）
    const supplierIds = [...new Set(list.map(q => q.supplierId))]
    const models = await this.loadModels(list.map(q => q.modelId))
    const suppliers = supplierIds.length > 0
      ? await this.supplierRepository.find({ where: supplierIds.map(id => ({ id })) })
      : []
    const supplierMap = new Map(suppliers.map(s => [s.id, s]))

    const rows = list
      .filter(q => supplierMap.get(q.supplierId)?.status === 'active')
      .map((q) => {
        const model = models.get(q.modelId)
        const supplier = supplierMap.get(q.supplierId)!
        return {
          id: q.id,
          modelId: q.modelId,
          vendor: model?.vendor ?? '',
          modelName: model?.name ?? '',
          modelDisplayName: model?.displayName ?? '',
          sourceType: q.sourceType,
          cloudVendor: q.cloudVendor,
          region: q.region,
          discountPermille: q.discountPermille,
          taxIncluded: q.taxIncluded,
          supplierCode: supplier.code,
          supplierShortName: supplier.shortName,
          canSupplyKey: supplier.canSupplyKey,
          overseasAvailable: supplier.overseasAvailable,
          corpPay: supplier.corpPay,
          invoiceType: supplier.invoiceType,
          leadTime: supplier.leadTime,
          publicNote: q.publicNote,
          updateTime: q.updateTime,
          validUntil: q.validUntil,
        } satisfies QuotePublicVo
      })

    return { list: rows, total }
  }

  /** 本人报价定位（越权统一「不存在」文案，不泄露存在性） */
  private async getOwnQuote(supplierId: string, quoteId: string): Promise<QuoteEntity> {
    const quote = await this.quoteRepository.findOne({ where: { id: quoteId, supplierId } })
    if (!quote) {
      throw businessError(ShopErrorCode.QUOTE_NOT_EXISTS.message, { code: ShopErrorCode.QUOTE_NOT_EXISTS })
    }
    return quote
  }

  /** 改价审计：前后值写入事件表（biz_type=quote，运营端时间线与追溯口径） */
  private async recordPriceChange(quote: QuoteEntity, before: number, after: number): Promise<void> {
    // 事件落库失败不阻断改价主链路（审计是留痕不是闸门）；表未注册进 repo 时经 manager 直写
    try {
      await this.quoteRepository.manager.query(
        `INSERT INTO "shop_event" ("biz_type", "biz_id", "actor_type", "actor_id", "action", "detail") VALUES ($1, $2, $3, $4, $5, $6)`,
        [SHOP_EVENT_BIZ_TYPE_QUOTE, quote.id, 'supplier', quote.supplierId, 'quote_price_changed', JSON.stringify({ before, after })],
      )
    }
    catch {
      // 审计失败静默（不阻断）
    }
  }

  /** 批量装载模型信息（本人行展示用） */
  private async loadModels(modelIds: string[]): Promise<Map<string, ModelEntity>> {
    const unique = [...new Set(modelIds)]
    if (unique.length === 0) {
      return new Map()
    }
    const models = await this.modelRepository.find({ where: unique.map(id => ({ id })) })
    return new Map(models.map(m => [m.id, m]))
  }

  private toSelfVo(q: QuoteEntity, model?: ModelEntity): QuoteSelfVo {
    return {
      id: q.id,
      modelId: q.modelId,
      modelName: model?.name ?? '',
      modelDisplayName: model?.displayName ?? '',
      vendor: model?.vendor ?? '',
      sourceType: q.sourceType,
      cloudVendor: q.cloudVendor,
      region: q.region,
      discountPermille: q.discountPermille,
      taxIncluded: q.taxIncluded,
      status: q.status,
      validUntil: q.validUntil,
      publicNote: q.publicNote,
      updateTime: q.updateTime,
    }
  }
}
