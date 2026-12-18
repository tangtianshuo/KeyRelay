/*
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 询价服务：买家提交（24h 去重）/ 我的询价（已交付解密 key，no-store 由控制器置头）；
 * 运营队列 / 状态沿链推进 / 关闭（原因必填）/ 交付填 key（同事务加密落单 + paid→delivered 条件更新）
 * （报价大厅与询价单设计 §4 / §5；红线——买家视图无内部备注与成本折扣，供应商始终脱敏）
 */
import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Brackets, In } from 'typeorm'
import type { Repository } from 'typeorm'

import type {
  InquiryAdminVo,
  InquiryAdvanceDto,
  InquiryCloseDto,
  InquiryCreateDto,
  InquiryDeliverDto,
  InquirySelfDetailVo,
  InquirySelfVo,
} from './inquiry.dto'
import { businessError } from '../../../common/exceptions/business-error'
import type { PageResult } from '../../../common/interfaces/page-result.interface'
import { MemberEntity } from '../../member/entities/member.entity'
import { InquiryOrderEntity } from '../entities/inquiry-order.entity'
import { InquiryEntity } from '../entities/inquiry.entity'
import { ModelEntity } from '../entities/model.entity'
import { QuoteEntity } from '../entities/quote.entity'
import { ShopSupplierEntity } from '../entities/supplier.entity'
import { ShopErrorCode } from '../error-codes'
import { KeyCipherService } from '../key-cipher.service'
import {
  INQUIRY_NEXT_STATUS,
  INQUIRY_OPEN_STATUS,
  INQUIRY_STATUS,
} from '../shop.constants'

@Injectable()
export class InquiryService {
  constructor(
    @InjectRepository(InquiryEntity)
    private readonly inquiryRepository: Repository<InquiryEntity>,
    @InjectRepository(InquiryOrderEntity)
    private readonly inquiryOrderRepository: Repository<InquiryOrderEntity>,
    @InjectRepository(QuoteEntity)
    private readonly quoteRepository: Repository<QuoteEntity>,
    @InjectRepository(ShopSupplierEntity)
    private readonly supplierRepository: Repository<ShopSupplierEntity>,
    @InjectRepository(ModelEntity)
    private readonly modelRepository: Repository<ModelEntity>,
    @InjectRepository(MemberEntity)
    private readonly memberRepository: Repository<MemberEntity>,
    private readonly cipher: KeyCipherService,
  ) {}

  /** 提交询价：报价在售且供应商在售、联系方式至少一项、24h 去重（同会员同报价进行中即拒） */
  async create(memberId: string, dto: InquiryCreateDto): Promise<{ id: string }> {
    const contactWx = dto.contactWx?.trim() ?? ''
    const contactPhone = dto.contactPhone?.trim() ?? ''
    const contactEmail = dto.contactEmail?.trim() ?? ''
    if (!contactWx && !contactPhone && !contactEmail) {
      throw businessError(ShopErrorCode.INQUIRY_CONTACT_REQUIRED.message, { code: ShopErrorCode.INQUIRY_CONTACT_REQUIRED })
    }

    const quote = await this.quoteRepository.findOne({ where: { id: dto.quoteId } })
    if (quote?.status !== 'active' || quote.validUntil.getTime() <= Date.now()) {
      throw businessError(ShopErrorCode.INQUIRY_QUOTE_NOT_OPEN.message, { code: ShopErrorCode.INQUIRY_QUOTE_NOT_OPEN })
    }
    const supplier = await this.supplierRepository.findOne({ where: { id: quote.supplierId } })
    if (supplier?.status !== 'active') {
      throw businessError(ShopErrorCode.INQUIRY_QUOTE_NOT_OPEN.message, { code: ShopErrorCode.INQUIRY_QUOTE_NOT_OPEN })
    }

    // 24h 去重：同会员 + 同报价存在进行中询价（待跟进 / 已联系 / 已报价 / 已付款）即拒——防刷与防撮合混乱。
    // status 必须用 In() 操作符（裸数组会被绑定成单值比较永不命中——上海 UAT 冒烟实测暴露）
    const openExisted = await this.inquiryRepository.findOne({
      where: { memberId, quoteId: quote.id, status: In(INQUIRY_OPEN_STATUS) },
    })
    if (openExisted) {
      throw businessError(`${ShopErrorCode.INQUIRY_DUPLICATED.message}（原单处理中）`, { code: ShopErrorCode.INQUIRY_DUPLICATED })
    }

    const entity = this.inquiryRepository.create({
      memberId,
      quoteId: quote.id,
      modelId: quote.modelId,
      monthlyCents: dto.monthlyCents,
      contactWx,
      contactPhone,
      contactEmail,
      company: dto.company?.trim() ?? '',
      note: dto.note?.trim() ?? '',
      expectDelivery: dto.expectDelivery?.trim() ?? '',
      status: INQUIRY_STATUS.PENDING,
    })
    const saved = await this.inquiryRepository.save(entity)
    return { id: saved.id }
  }

  /** 我的询价分页（状态筛选；白名单视图） */
  async getSelfPage(memberId: string, status: string | undefined, pageNo: number, pageSize: number): Promise<PageResult<InquirySelfVo>> {
    const qb = this.inquiryRepository.createQueryBuilder('i').where('i.memberId = :memberId', { memberId })
    if (status) {
      qb.andWhere('i.status = :status', { status })
    }
    qb.orderBy('i.lastAt', 'DESC').skip((pageNo - 1) * pageSize).take(pageSize)
    const [list, total] = await qb.getManyAndCount()
    const enriched = await this.enrich(list)
    return { list: list.map(i => this.toSelfVo(i, enriched)), total }
  }

  /** 我的询价详情（本人；已交付附 key 明文——控制器置 no-store；成本折扣与内部备注绝不下发） */
  async getSelfDetail(memberId: string, inquiryId: string): Promise<InquirySelfDetailVo> {
    const inquiry = await this.inquiryRepository.findOne({ where: { id: inquiryId, memberId } })
    if (!inquiry) {
      throw businessError(ShopErrorCode.INQUIRY_NOT_EXISTS.message, { code: ShopErrorCode.INQUIRY_NOT_EXISTS })
    }
    const enriched = await this.enrich([inquiry])
    const base = this.toSelfVo(inquiry, enriched)
    let delivery: InquirySelfDetailVo['delivery'] = null
    if (inquiry.status === INQUIRY_STATUS.DELIVERED || inquiry.status === INQUIRY_STATUS.COMPLETED) {
      const order = await this.inquiryOrderRepository.findOne({ where: { inquiryId: inquiry.id } })
      if (order) {
        delivery = {
          apiKey: this.cipher.decrypt(order.apiCipher),
          baseUrl: order.baseUrl,
          quantity: order.quantity,
          ratePermille: order.ratePermille,
          keyValidUntil: order.keyValidUntil?.toISOString() ?? null,
          filledAt: order.filledAt,
        }
      }
    }
    return { ...base, contactWx: inquiry.contactWx, contactPhone: inquiry.contactPhone, contactEmail: inquiry.contactEmail, delivery }
  }

  /** 运营队列分页：状态筛选（默认全部）；关键字匹配模型 / 联系方式 / 公司名；最久未动优先 */
  async getAdminPage(filters: { status?: string, keyword?: string, pageNo: number, pageSize: number }): Promise<PageResult<InquiryAdminVo>> {
    const qb = this.inquiryRepository.createQueryBuilder('i')
    if (filters.status) {
      qb.andWhere('i.status = :status', { status: filters.status })
    }
    if (filters.keyword?.trim()) {
      qb.leftJoin(MemberEntity, 'm', 'm.id = i.memberId')
      qb.andWhere(new Brackets(qb2 => qb2
        .where('i.company ILIKE :kw')
        .orWhere('i.contactWx ILIKE :kw')
        .orWhere('i.contactPhone ILIKE :kw')
        .orWhere('i.contactEmail ILIKE :kw')
        .orWhere('m.nickname ILIKE :kw')))
      qb.setParameter('kw', `%${filters.keyword.trim()}%`)
    }
    qb.orderBy('i.lastAt', 'ASC').skip((filters.pageNo - 1) * filters.pageSize).take(filters.pageSize)
    const [list, total] = await qb.getManyAndCount()
    const enriched = await this.enrich(list)

    const memberIds = [...new Set(list.map(i => i.memberId))]
    const members = memberIds.length > 0 ? await this.memberRepository.find({ where: memberIds.map(id => ({ id })) }) : []
    const nicknameMap = new Map(members.map(m => [m.id, m.nickname]))

    return {
      list: list.map((i) => {
        const e = enriched.get(i.id)!
        return {
          id: i.id,
          memberId: i.memberId,
          memberNickname: nicknameMap.get(i.memberId) ?? null,
          quoteId: i.quoteId,
          modelName: e.modelName,
          modelDisplayName: e.modelDisplayName,
          vendor: e.vendor,
          sourceType: e.sourceType,
          cloudVendor: e.cloudVendor,
          region: e.region,
          discountPermille: e.discountPermille,
          supplierCode: e.supplierCode,
          supplierShortName: e.supplierShortName,
          monthlyCents: i.monthlyCents,
          contactWx: i.contactWx,
          contactPhone: i.contactPhone,
          contactEmail: i.contactEmail,
          company: i.company,
          note: i.note,
          expectDelivery: i.expectDelivery,
          status: i.status,
          closedReason: i.closedReason,
          adminNote: i.adminNote,
          lastAt: i.lastAt,
          createTime: i.createTime,
        }
      }),
      total,
    }
  }

  /** 运营详情（含买家联系方式与内部备注；查看动作由控制器留操作日志） */
  async getAdminDetail(inquiryId: string): Promise<InquiryAdminVo | null> {
    const inquiry = await this.inquiryRepository.findOne({ where: { id: inquiryId } })
    if (!inquiry) {
      return null
    }
    const enriched = await this.enrich([inquiry])
    const e = enriched.get(inquiry.id)!
    const member = await this.memberRepository.findOne({ where: { id: inquiry.memberId } })
    return {
      id: inquiry.id,
      memberId: inquiry.memberId,
      memberNickname: member?.nickname ?? null,
      quoteId: inquiry.quoteId,
      modelName: e.modelName,
      modelDisplayName: e.modelDisplayName,
      vendor: e.vendor,
      sourceType: e.sourceType,
      cloudVendor: e.cloudVendor,
      region: e.region,
      discountPermille: e.discountPermille,
      supplierCode: e.supplierCode,
      supplierShortName: e.supplierShortName,
      monthlyCents: inquiry.monthlyCents,
      contactWx: inquiry.contactWx,
      contactPhone: inquiry.contactPhone,
      contactEmail: inquiry.contactEmail,
      company: inquiry.company,
      note: inquiry.note,
      expectDelivery: inquiry.expectDelivery,
      status: inquiry.status,
      closedReason: inquiry.closedReason,
      adminNote: inquiry.adminNote,
      lastAt: inquiry.lastAt,
      createTime: inquiry.createTime,
    }
  }

  /** 状态沿链推进（contacted / quoted / paid / completed）；closed 走独立关闭接口 */
  async advance(inquiryId: string, dto: InquiryAdvanceDto): Promise<void> {
    const inquiry = await this.mustFind(inquiryId)
    const allowed = Object.values(INQUIRY_NEXT_STATUS)
    if (!allowed.includes(dto.status)) {
      throw businessError(ShopErrorCode.INQUIRY_STATUS_FORBIDDEN.message, { code: ShopErrorCode.INQUIRY_STATUS_FORBIDDEN })
    }
    if (INQUIRY_NEXT_STATUS[inquiry.status] !== dto.status) {
      throw businessError(ShopErrorCode.INQUIRY_STATUS_FORBIDDEN.message, { code: ShopErrorCode.INQUIRY_STATUS_FORBIDDEN })
    }
    inquiry.status = dto.status
    inquiry.lastAt = new Date()
    await this.inquiryRepository.save(inquiry)
  }

  /** 关闭（流失原因必填；已交付不可关闭——交付后走 completed 收尾或售后演进） */
  async close(inquiryId: string, dto: InquiryCloseDto): Promise<void> {
    const inquiry = await this.mustFind(inquiryId)
    const reason = dto.reason.trim()
    if (!reason) {
      throw businessError(ShopErrorCode.INQUIRY_CLOSE_REASON_REQUIRED.message, { code: ShopErrorCode.INQUIRY_CLOSE_REASON_REQUIRED })
    }
    if (inquiry.status === INQUIRY_STATUS.DELIVERED || inquiry.status === INQUIRY_STATUS.COMPLETED) {
      throw businessError(ShopErrorCode.INQUIRY_STATUS_FORBIDDEN.message, { code: ShopErrorCode.INQUIRY_STATUS_FORBIDDEN })
    }
    inquiry.status = INQUIRY_STATUS.CLOSED
    inquiry.closedReason = reason
    inquiry.closedAt = new Date()
    inquiry.lastAt = new Date()
    await this.inquiryRepository.save(inquiry)
  }

  /**
   * 交付填 key（运营）：同事务——key 加密落 inquiry_order + 询价单 paid → delivered 条件更新；
   * 多 key 以换行分隔整体加密（一行一个）；重复交付被状态条件更新拦截（并发只有一个成功）
   */
  async deliver(inquiryId: string, operatorId: string, dto: InquiryDeliverDto): Promise<void> {
    const inquiry = await this.mustFind(inquiryId)
    if (inquiry.status !== INQUIRY_STATUS.PAID) {
      throw businessError(ShopErrorCode.INQUIRY_STATUS_FORBIDDEN.message, { code: ShopErrorCode.INQUIRY_STATUS_FORBIDDEN })
    }
    const plain = dto.apiKey.trim()
    const lines = plain.split('\n').map(l => l.trim()).filter(l => l !== '')
    if (lines.length === 0) {
      throw businessError(ShopErrorCode.INQUIRY_DELIVER_PARAM_INVALID.message, { code: ShopErrorCode.INQUIRY_DELIVER_PARAM_INVALID })
    }

    const order = this.inquiryOrderRepository.create({
      inquiryId: inquiry.id,
      memberId: inquiry.memberId,
      quoteId: inquiry.quoteId,
      modelId: inquiry.modelId,
      apiCipher: this.cipher.encrypt(plain),
      keyFingerprint: this.cipher.fingerprint(lines[0]),
      baseUrl: dto.baseUrl?.trim() ?? '',
      ratePermille: dto.ratePermille,
      costRatePermille: dto.costRatePermille,
      quantity: lines.length,
      keyValidUntil: dto.keyValidUntil ? new Date(dto.keyValidUntil) : null,
      adminNote: dto.adminNote?.trim() ?? '',
      filledBy: operatorId,
      filledAt: new Date(),
    })

    await this.inquiryRepository.manager.transaction(async (manager) => {
      await manager.save(InquiryOrderEntity, order)
      // 条件更新：仅 paid → delivered（并发双交付只有首个生效）
      const result = await manager.update(
        InquiryEntity,
        { id: inquiry.id, status: INQUIRY_STATUS.PAID },
        { status: INQUIRY_STATUS.DELIVERED, lastAt: new Date() },
      )
      if ((result.affected ?? 0) === 0) {
        throw businessError(ShopErrorCode.INQUIRY_STATUS_FORBIDDEN.message, { code: ShopErrorCode.INQUIRY_STATUS_FORBIDDEN })
      }
    })
  }

  /** 定位询价单（不存在即统一文案） */
  private async mustFind(inquiryId: string): Promise<InquiryEntity> {
    const inquiry = await this.inquiryRepository.findOne({ where: { id: inquiryId } })
    if (!inquiry) {
      throw businessError(ShopErrorCode.INQUIRY_NOT_EXISTS.message, { code: ShopErrorCode.INQUIRY_NOT_EXISTS })
    }
    return inquiry
  }

  /** 批量装配报价 / 模型 / 供应商白名单信息（两步查询，避免 raw join 字段名漂移） */
  private async enrich(list: InquiryEntity[]): Promise<Map<string, { modelName: string, modelDisplayName: string, vendor: string, sourceType: string, cloudVendor: string, region: string, discountPermille: number, supplierCode: string, supplierShortName: string }>> {
    const map = new Map<string, { modelName: string, modelDisplayName: string, vendor: string, sourceType: string, cloudVendor: string, region: string, discountPermille: number, supplierCode: string, supplierShortName: string }>()
    if (list.length === 0) {
      return map
    }
    const quoteIds = [...new Set(list.map(i => i.quoteId))]
    const quotes = await this.quoteRepository.find({ where: quoteIds.map(id => ({ id })) })
    const quoteMap = new Map(quotes.map(q => [q.id, q]))
    const modelIds = [...new Set(list.map(i => i.modelId))]
    const models = await this.modelRepository.find({ where: modelIds.map(id => ({ id })) })
    const modelMap = new Map(models.map(m => [m.id, m]))
    const supplierIds = [...new Set(quotes.map(q => q.supplierId))]
    const suppliers = supplierIds.length > 0 ? await this.supplierRepository.find({ where: supplierIds.map(id => ({ id })) }) : []
    const supplierMap = new Map(suppliers.map(s => [s.id, s]))

    for (const inquiry of list) {
      const quote = quoteMap.get(inquiry.quoteId)
      const model = modelMap.get(inquiry.modelId)
      const supplier = quote ? supplierMap.get(quote.supplierId) : undefined
      map.set(inquiry.id, {
        modelName: model?.name ?? '',
        modelDisplayName: model?.displayName ?? '',
        vendor: model?.vendor ?? '',
        sourceType: quote?.sourceType ?? '',
        cloudVendor: quote?.cloudVendor ?? '',
        region: quote?.region ?? '',
        discountPermille: quote?.discountPermille ?? 0,
        supplierCode: supplier?.code ?? '',
        supplierShortName: supplier?.shortName ?? '',
      })
    }
    return map
  }

  private toSelfVo(inquiry: InquiryEntity, enriched: Map<string, { modelName: string, modelDisplayName: string, vendor: string, sourceType: string, cloudVendor: string, region: string, discountPermille: number, supplierCode: string, supplierShortName: string }>): InquirySelfVo {
    const e = enriched.get(inquiry.id)!
    return {
      id: inquiry.id,
      quoteId: inquiry.quoteId,
      modelId: inquiry.modelId,
      modelName: e.modelName,
      modelDisplayName: e.modelDisplayName,
      vendor: e.vendor,
      sourceType: e.sourceType,
      cloudVendor: e.cloudVendor,
      region: e.region,
      discountPermille: e.discountPermille,
      supplierCode: e.supplierCode,
      supplierShortName: e.supplierShortName,
      monthlyCents: inquiry.monthlyCents,
      company: inquiry.company,
      note: inquiry.note,
      expectDelivery: inquiry.expectDelivery,
      status: inquiry.status,
      closedReason: inquiry.closedReason,
      lastAt: inquiry.lastAt,
      createTime: inquiry.createTime,
    }
  }
}
