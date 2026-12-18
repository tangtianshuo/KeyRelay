/*
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 供应商主体服务（v2 报价分发模式）：本人资料查询与分组更新、供应商侧接口门禁（active）、
 * 运营台账与状态管控（暂停 / 拉黑——审核制已取消，闸门后移）（供应商端重新设计 §5.2 / §7）
 */
import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Brackets } from 'typeorm'
import type { Repository } from 'typeorm'

import type { SupplierAdminVo, SupplierProfileUpdateDto, SupplierProfileVo, SupplierSetStatusDto } from './supplier.dto'
import { businessError } from '../../../common/exceptions/business-error'
import type { PageResult } from '../../../common/interfaces/page-result.interface'
import { MemberTokenService } from '../../member/auth/member-token.service'
import { MemberEntity } from '../../member/entities/member.entity'
import { MEMBER_STATUS } from '../../member/member.constants'
import { ShopSupplierEntity } from '../entities/supplier.entity'
import { ShopErrorCode } from '../error-codes'
import {
  SUPPLIER_INVOICE_TYPE,
  SUPPLIER_SETTLE_MODE,
  SUPPLIER_STATUS,
} from '../shop.constants'

@Injectable()
export class SupplierService {
  constructor(
    @InjectRepository(ShopSupplierEntity)
    private readonly supplierRepository: Repository<ShopSupplierEntity>,
    @InjectRepository(MemberEntity)
    private readonly memberRepository: Repository<MemberEntity>,
    private readonly tokenService: MemberTokenService,
  ) {}

  /** 本人资料全量出参（不含管理员内部备注——供应商端可见性红线） */
  async getProfile(memberId: string): Promise<SupplierProfileVo> {
    const supplier = await this.supplierRepository.findOne({ where: { memberId } })
    if (!supplier) {
      throw businessError(ShopErrorCode.SUPPLIER_NOT_EXISTS.message, {
        code: ShopErrorCode.SUPPLIER_NOT_EXISTS,
      })
    }
    return this.toProfileVo(supplier)
  }

  /**
   * 资料分组更新：资质组 / 联系方式组 / 售卖能力组按传入字段增量合并（未传字段不动）；
   * 联系方式更新后至少一项（公开页不下发，但平台通知与询价撮合依赖）；
   * 结算方式与专票税率的跨字段配套校验在此执行（DTO 只做单字段形态）
   */
  async updateProfile(memberId: string, dto: SupplierProfileUpdateDto): Promise<SupplierProfileVo> {
    const supplier = await this.supplierRepository.findOne({ where: { memberId } })
    if (!supplier) {
      throw businessError(ShopErrorCode.SUPPLIER_NOT_EXISTS.message, {
        code: ShopErrorCode.SUPPLIER_NOT_EXISTS,
      })
    }
    if (supplier.status === SUPPLIER_STATUS.BLACKLISTED) {
      throw businessError(ShopErrorCode.SUPPLIER_SUSPENDED.message, {
        code: ShopErrorCode.SUPPLIER_SUSPENDED,
      })
    }

    // 资质组
    if (dto.subjectType !== undefined) supplier.subjectType = dto.subjectType
    if (dto.corpName !== undefined) supplier.corpName = dto.corpName
    if (dto.creditCode !== undefined) supplier.creditCode = dto.creditCode
    if (dto.licenseUrl !== undefined) supplier.licenseUrl = dto.licenseUrl
    if (dto.legalPerson !== undefined) supplier.legalPerson = dto.legalPerson
    if (dto.corpRegion !== undefined) supplier.corpRegion = dto.corpRegion
    if (dto.personName !== undefined) supplier.personName = dto.personName
    if (dto.personIdLast4 !== undefined) supplier.personIdLast4 = dto.personIdLast4
    if (dto.licenseExpiresAt !== undefined) supplier.licenseExpiresAt = dto.licenseExpiresAt ? new Date(dto.licenseExpiresAt) : null

    // 公开简称（默认编号不可清空）
    if (dto.shortName !== undefined) {
      const trimmed = dto.shortName.trim()
      if (!trimmed) {
        throw businessError(ShopErrorCode.SUPPLIER_CAPABILITY_INVALID.message, {
          code: ShopErrorCode.SUPPLIER_CAPABILITY_INVALID,
        })
      }
      supplier.shortName = trimmed
    }

    // 联系方式组（更新后至少一项）
    if (dto.contactWx !== undefined) supplier.contactWx = dto.contactWx.trim()
    if (dto.contactPhone !== undefined) supplier.contactPhone = dto.contactPhone.trim()
    if (dto.contactEmail !== undefined) supplier.contactEmail = dto.contactEmail.trim()
    if (dto.contactTg !== undefined) supplier.contactTg = dto.contactTg.trim()
    if (dto.contactBackup !== undefined) supplier.contactBackup = dto.contactBackup.trim()
    if (!supplier.contactWx && !supplier.contactPhone && !supplier.contactEmail && !supplier.contactTg) {
      throw businessError(ShopErrorCode.SUPPLIER_CONTACT_REQUIRED.message, {
        code: ShopErrorCode.SUPPLIER_CONTACT_REQUIRED,
      })
    }

    // 售卖能力组
    if (dto.keySourceTypes !== undefined) supplier.keySourceTypes = dto.keySourceTypes
    if (dto.cloudVendors !== undefined) {
      supplier.cloudVendors = dto.cloudVendors.map(v => v.trim()).filter(v => v !== '')
    }
    if (dto.versions !== undefined) supplier.versions = dto.versions
    if (dto.overseasAvailable !== undefined) supplier.overseasAvailable = dto.overseasAvailable
    if (dto.canSupplyKey !== undefined) supplier.canSupplyKey = dto.canSupplyKey
    if (dto.leadTime !== undefined) supplier.leadTime = dto.leadTime
    if (dto.corpPay !== undefined) supplier.corpPay = dto.corpPay

    // 开票与结算（含跨字段配套校验）
    if (dto.invoiceType !== undefined) supplier.invoiceType = dto.invoiceType
    if (dto.invoiceRatePermille !== undefined) supplier.invoiceRatePermille = dto.invoiceRatePermille
    if (supplier.invoiceType === SUPPLIER_INVOICE_TYPE.SPECIAL && supplier.invoiceRatePermille === null) {
      throw businessError(ShopErrorCode.SUPPLIER_INVOICE_RATE_REQUIRED.message, {
        code: ShopErrorCode.SUPPLIER_INVOICE_RATE_REQUIRED,
      })
    }
    if (dto.settleMode !== undefined) supplier.settleMode = dto.settleMode
    if (dto.prepayPermille !== undefined) supplier.prepayPermille = dto.prepayPermille
    if (dto.prepayThresholdCents !== undefined) supplier.prepayThresholdCents = dto.prepayThresholdCents
    if (dto.creditDays !== undefined) supplier.creditDays = dto.creditDays
    if (supplier.settleMode === SUPPLIER_SETTLE_MODE.PREPAY
      && (supplier.prepayPermille === null || supplier.prepayThresholdCents === null)) {
      throw businessError(ShopErrorCode.SUPPLIER_SETTLE_PARAM_INVALID.message, {
        code: ShopErrorCode.SUPPLIER_SETTLE_PARAM_INVALID,
      })
    }
    if (supplier.settleMode === SUPPLIER_SETTLE_MODE.CREDIT && supplier.creditDays === null) {
      throw businessError(ShopErrorCode.SUPPLIER_SETTLE_PARAM_INVALID.message, {
        code: ShopErrorCode.SUPPLIER_SETTLE_PARAM_INVALID,
      })
    }
    if (dto.minMonthlyCents !== undefined) supplier.minMonthlyCents = dto.minMonthlyCents

    await this.supplierRepository.save(supplier)
    return this.toProfileVo(supplier)
  }

  /**
   * 供应商侧接口门禁：active 主体放行并返回主体 id。
   * suspended 给区分文案（只读引导恢复）；blacklisted 在登录层已拒绝（会员同步禁用），此处兜底
   */
  async getActiveSupplierId(memberId: string): Promise<string> {
    const supplier = await this.supplierRepository.findOne({ where: { memberId } })
    if (supplier?.status !== SUPPLIER_STATUS.ACTIVE) {
      throw businessError(ShopErrorCode.SUPPLIER_SUSPENDED.message, {
        code: ShopErrorCode.SUPPLIER_SUSPENDED,
      })
    }
    return supplier.id
  }

  /** 运营台账分页：关键字匹配编号 / 简称 / 企业名 / 会员昵称 */
  async getAdminPage(keyword: string | undefined, pageNo: number, pageSize: number): Promise<PageResult<SupplierAdminVo>> {
    const qb = this.supplierRepository.createQueryBuilder('s')
    if (keyword?.trim()) {
      qb.leftJoin(MemberEntity, 'm', 'm.id = s.memberId')
      qb.andWhere(new Brackets(qb2 => qb2
        .where('s.code ILIKE :kw')
        .orWhere('s.shortName ILIKE :kw')
        .orWhere('s.corpName ILIKE :kw')
        .orWhere('m.nickname ILIKE :kw')))
      qb.setParameter('kw', `%${keyword.trim()}%`)
    }
    qb.orderBy('s.createTime', 'DESC')
    qb.skip((pageNo - 1) * pageSize)
    qb.take(pageSize)
    const [list, total] = await qb.getManyAndCount()

    const memberIds = [...new Set(list.map(s => s.memberId))]
    const members = memberIds.length > 0
      ? await this.memberRepository.find({ where: memberIds.map(id => ({ id })) })
      : []
    const nicknameMap = new Map(members.map(m => [m.id, m.nickname]))

    return {
      list: list.map(s => ({
        id: s.id,
        memberId: s.memberId,
        memberNickname: nicknameMap.get(s.memberId) ?? null,
        code: s.code,
        shortName: s.shortName,
        subjectType: s.subjectType,
        corpName: s.corpName,
        contactWx: s.contactWx,
        contactPhone: s.contactPhone,
        contactEmail: s.contactEmail,
        contactTg: s.contactTg,
        status: s.status,
        adminNote: s.adminNote,
        createTime: s.createTime,
      })),
      total,
    }
  }

  /**
   * 运营状态管控（闸门后移后的唯一手段）：suspend / resume / blacklist / unblacklist。
   * 拉黑双写：主体 blacklisted + 会员同步禁用（登录拒绝、已发令牌即时失效——复用 member 禁用链路）；
   * 解除黑名单同步恢复会员；原因追加进管理员备注留痕
   */
  async setStatus(supplierId: string, dto: SupplierSetStatusDto): Promise<void> {
    const supplier = await this.supplierRepository.findOne({ where: { id: supplierId } })
    if (!supplier) {
      throw businessError(ShopErrorCode.SUPPLIER_NOT_EXISTS.message, {
        code: ShopErrorCode.SUPPLIER_NOT_EXISTS,
      })
    }

    const nextStatus: string = {
      suspend: SUPPLIER_STATUS.SUSPENDED,
      resume: SUPPLIER_STATUS.ACTIVE,
      blacklist: SUPPLIER_STATUS.BLACKLISTED,
      unblacklist: SUPPLIER_STATUS.ACTIVE,
    }[dto.action]

    if (supplier.status === nextStatus) {
      return
    }

    const reason = dto.reason?.trim()
    if (reason) {
      const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ')
      const actionText = { suspend: '暂停', resume: '恢复', blacklist: '拉黑', unblacklist: '解除拉黑' }[dto.action]
      const suffix = `${actionText} ${stamp} ${reason}`
      supplier.adminNote = supplier.adminNote ? `${supplier.adminNote}\n${suffix}` : suffix
    }
    supplier.status = nextStatus

    // 拉黑 / 解除与会员禁用态联动：拉黑即禁用会员 + 吊销全部会话（统一认证设计主张 M1），解除反之
    const memberActive = dto.action !== 'blacklist'
    await this.memberRepository.update(supplier.memberId, { status: memberActive ? MEMBER_STATUS.ACTIVE : MEMBER_STATUS.DISABLED })
    if (!memberActive) {
      await this.tokenService.revokeAllForMember(supplier.memberId)
    }
    await this.supplierRepository.save(supplier)
  }

  /** 本人主体 VO 映射（资质 / 联系方式 / 售卖能力全量；不含 adminNote） */
  private toProfileVo(s: ShopSupplierEntity): SupplierProfileVo {
    return {
      id: s.id,
      code: s.code,
      shortName: s.shortName,
      subjectType: s.subjectType,
      corpName: s.corpName,
      creditCode: s.creditCode,
      licenseUrl: s.licenseUrl,
      legalPerson: s.legalPerson,
      corpRegion: s.corpRegion,
      personName: s.personName,
      personIdLast4: s.personIdLast4,
      licenseExpiresAt: s.licenseExpiresAt,
      contactWx: s.contactWx,
      contactPhone: s.contactPhone,
      contactEmail: s.contactEmail,
      contactTg: s.contactTg,
      contactBackup: s.contactBackup,
      keySourceTypes: s.keySourceTypes,
      cloudVendors: s.cloudVendors,
      versions: s.versions,
      overseasAvailable: s.overseasAvailable,
      canSupplyKey: s.canSupplyKey,
      leadTime: s.leadTime,
      corpPay: s.corpPay,
      invoiceType: s.invoiceType,
      invoiceRatePermille: s.invoiceRatePermille,
      settleMode: s.settleMode,
      prepayPermille: s.prepayPermille,
      prepayThresholdCents: s.prepayThresholdCents,
      creditDays: s.creditDays,
      minMonthlyCents: s.minMonthlyCents,
      status: s.status,
      createTime: s.createTime,
    }
  }
}
