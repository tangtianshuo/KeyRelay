/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 供应商服务：入驻申请（会员维度唯一）/ 自视角查询 / 运营分页与审核（商城核心设计 §2.1 / §3.3 / §3.4）
 */
import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Brackets } from 'typeorm'
import type { Repository } from 'typeorm'

import type { SupplierAdminVo, SupplierApplyDto, SupplierReviewDto, SupplierSelfVo } from './supplier.dto'
import { GlobalErrorCode } from '../../../common/errors/error-code'
import { businessError } from '../../../common/exceptions/business-error'
import type { PageResult } from '../../../common/interfaces/page-result.interface'
import { MemberEntity } from '../../member/entities/member.entity'
import { ShopSupplierEntity } from '../entities/supplier.entity'
import { ShopErrorCode } from '../error-codes'
import { SUPPLIER_STATUS } from '../shop.constants'

@Injectable()
export class SupplierService {
  constructor(
    @InjectRepository(ShopSupplierEntity)
    private readonly supplierRepository: Repository<ShopSupplierEntity>,
    @InjectRepository(MemberEntity)
    private readonly memberRepository: Repository<MemberEntity>,
  ) {}

  /** 入驻申请（会员维度唯一；重复申请返回当前主体状态不报错——幂等语义） */
  async apply(memberId: string, dto: SupplierApplyDto): Promise<ShopSupplierEntity> {
    const existed = await this.supplierRepository.findOne({ where: { memberId } })
    if (existed) {
      // 已通过又重复申请：拒绝（启用状态下申请无意义）；pending / rejected / disabled 允许更新资料重新进入待审
      if (existed.status === SUPPLIER_STATUS.APPROVED) {
        throw businessError(ShopErrorCode.SUPPLIER_ALREADY_EXISTS.message, {
          code: ShopErrorCode.SUPPLIER_ALREADY_EXISTS,
        })
      }
      existed.displayName = dto.displayName
      existed.contactNote = dto.contactNote ?? null
      existed.status = SUPPLIER_STATUS.PENDING
      existed.rejectReason = null
      existed.reviewedBy = null
      existed.reviewedAt = null
      return this.supplierRepository.save(existed)
    }
    const entity = this.supplierRepository.create({
      memberId,
      displayName: dto.displayName,
      contactNote: dto.contactNote ?? null,
      status: SUPPLIER_STATUS.PENDING,
    })
    return this.supplierRepository.save(entity)
  }

  /** 自视角查询：无主体时返回 status 'none'（门户据此展示申请入口） */
  async getSelf(memberId: string): Promise<SupplierSelfVo> {
    const supplier = await this.supplierRepository.findOne({ where: { memberId } })
    if (!supplier) {
      return { id: null, displayName: null, status: 'none', rejectReason: null }
    }
    return {
      id: supplier.id,
      displayName: supplier.displayName,
      status: supplier.status,
      rejectReason: supplier.rejectReason,
    }
  }

  /** 会员反查已通过供应商主体：未过审 / 停用即拒绝（供应商侧接口准入闸门） */
  async getApprovedSupplierId(memberId: string): Promise<string> {
    const supplier = await this.supplierRepository.findOne({ where: { memberId } })
    if (supplier?.status !== SUPPLIER_STATUS.APPROVED) {
      throw businessError(ShopErrorCode.SUPPLIER_NOT_APPROVED.message, {
        code: ShopErrorCode.SUPPLIER_NOT_APPROVED,
      })
    }
    return supplier.id
  }

  /** 运营分页：关键字匹配展示名 / 会员昵称 */
  async getAdminPage(keyword: string | undefined, pageNo: number, pageSize: number): Promise<PageResult<SupplierAdminVo>> {
    const qb = this.supplierRepository.createQueryBuilder('s')
    if (keyword?.trim()) {
      qb.leftJoin(MemberEntity, 'm', 'm.id = s.memberId')
      qb.andWhere(new Brackets(qb2 => qb2
        .where('s.displayName ILIKE :kw')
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
        displayName: s.displayName,
        contactNote: s.contactNote,
        status: s.status,
        rejectReason: s.rejectReason,
        reviewedAt: s.reviewedAt,
        createTime: s.createTime,
      })),
      total,
    }
  }

  /** 运营审核：approved / rejected / disabled 三结论；驳回与停用必填原因 */
  async review(supplierId: string, operatorId: string, dto: SupplierReviewDto): Promise<void> {
    const supplier = await this.supplierRepository.findOne({ where: { id: supplierId } })
    if (!supplier) {
      throw businessError(ShopErrorCode.SUPPLIER_NOT_EXISTS.message, {
        code: ShopErrorCode.SUPPLIER_NOT_EXISTS,
      })
    }
    const reason = dto.reason?.trim() ?? null
    if (dto.decision !== 'approved' && !reason) {
      throw businessError('驳回与停用必须填写原因', { code: GlobalErrorCode.BUSINESS_ERROR })
    }
    supplier.status = dto.decision
    supplier.rejectReason = dto.decision === 'approved' ? null : reason
    supplier.reviewedBy = operatorId
    supplier.reviewedAt = new Date()
    await this.supplierRepository.save(supplier)
  }
}
