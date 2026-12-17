/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 售后工单服务：买家开单（防重复）/ 我的工单查询 / 运营退款登记与驳回（退款确认联动订单与卡密状态——商城核心设计 §2.7）
 */
import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { In } from 'typeorm'
import type { Repository } from 'typeorm'

import type { CreateCaseDto, MemberCaseVo } from './case.dto'
import { GlobalErrorCode } from '../../../common/errors/error-code'
import { businessError } from '../../../common/exceptions/business-error'
import type { PageResult } from '../../../common/interfaces/page-result.interface'
import { ShopCaseEntity } from '../entities/case.entity'
import { ShopEventEntity } from '../entities/event.entity'
import { ShopKeyEntity } from '../entities/key.entity'
import { ShopOrderEntity } from '../entities/order.entity'
import { ShopErrorCode } from '../error-codes'
import { CASE_ISSUE_TYPE, CASE_STATUS, KEY_STATUS, ORDER_STATUS } from '../shop.constants'

/** 进行中的工单状态集合（存在其一即拒绝再开） */
const ACTIVE_CASE_STATUSES = [CASE_STATUS.OPEN, CASE_STATUS.REFUNDING]

@Injectable()
export class CaseService {
  constructor(
    @InjectRepository(ShopCaseEntity)
    private readonly caseRepository: Repository<ShopCaseEntity>,
    @InjectRepository(ShopOrderEntity)
    private readonly orderRepository: Repository<ShopOrderEntity>,
    @InjectRepository(ShopKeyEntity)
    private readonly keyRepository: Repository<ShopKeyEntity>,
    @InjectRepository(ShopEventEntity)
    private readonly eventRepository: Repository<ShopEventEntity>,
  ) {}

  /** 买家开单：订单本人 + 已支付；存在进行中工单即拒绝（防重复登记） */
  async open(memberId: string, orderNo: string, dto: CreateCaseDto): Promise<MemberCaseVo> {
    if (!Object.values(CASE_ISSUE_TYPE).includes(dto.issueType)) {
      throw businessError('问题类型非法', { code: GlobalErrorCode.BUSINESS_ERROR })
    }
    const order = await this.orderRepository.findOne({ where: { orderNo } })
    if (order?.memberId !== memberId) {
      throw businessError(ShopErrorCode.ORDER_NOT_OWNED.message, {
        code: ShopErrorCode.ORDER_NOT_OWNED,
      })
    }
    if (order.status !== ORDER_STATUS.PAID) {
      throw businessError(ShopErrorCode.CASE_STATUS_FORBIDDEN.message, {
        code: ShopErrorCode.CASE_STATUS_FORBIDDEN,
      })
    }
    const active = await this.caseRepository.findOne({
      where: { orderId: order.id, status: In(ACTIVE_CASE_STATUSES) },
    })
    if (active) {
      throw businessError(ShopErrorCode.CASE_ALREADY_OPEN.message, {
        code: ShopErrorCode.CASE_ALREADY_OPEN,
      })
    }
    const saved = await this.caseRepository.save(this.caseRepository.create({
      orderId: order.id,
      openedBy: memberId,
      issueType: dto.issueType,
      description: dto.description,
      status: CASE_STATUS.OPEN,
    }))
    await this.eventRepository.insert({
      bizType: 'order',
      bizId: order.id,
      actorType: 'member',
      actorId: memberId,
      action: 'case_open',
      detail: { orderNo, caseId: saved.id, issueType: dto.issueType },
    })
    return this.toMemberVo(saved)
  }

  /** 我的工单分页 */
  async getMemberPage(memberId: string, pageNo: number, pageSize: number): Promise<PageResult<MemberCaseVo>> {
    // 会员只能看到本人订单的工单：先取本人订单 id 集（分页场景以订单为驱动代价可控）
    const orders = await this.orderRepository.find({ where: { memberId }, select: ['id', 'orderNo'] })
    const orderMap = new Map(orders.map(o => [o.id, o.orderNo]))
    const orderIds = [...orderMap.keys()]
    if (orderIds.length === 0) {
      return { list: [], total: 0 }
    }
    const qb = this.caseRepository.createQueryBuilder('c')
      .where('c.orderId IN (:...orderIds)', { orderIds })
      .orderBy('c.createTime', 'DESC')
      .skip((pageNo - 1) * pageSize)
      .take(pageSize)
    const [list, total] = await qb.getManyAndCount()
    return { list: list.map(c => this.toMemberVo(c, orderMap.get(c.orderId) ?? '')), total }
  }

  // ===== 运营侧（M3 处理链路）=====

  /** 工单分页（运营，状态筛选） */
  async getAdminPage(status: string | undefined, pageNo: number, pageSize: number): Promise<PageResult<AdminCaseRow>> {
    const qb = this.caseRepository.createQueryBuilder('c')
    if (status) {
      qb.andWhere('c.status = :status', { status })
    }
    qb.orderBy('c.createTime', 'DESC')
    qb.skip((pageNo - 1) * pageSize)
    qb.take(pageSize)
    const [list, total] = await qb.getManyAndCount()
    const orders = list.length > 0
      ? await this.orderRepository.find({ where: { id: In(list.map(c => c.orderId)) } })
      : []
    const orderMap = new Map(orders.map(o => [o.id, o]))
    return {
      list: list.map(c => ({
        id: c.id,
        orderId: c.orderId,
        orderNo: orderMap.get(c.orderId)?.orderNo ?? '',
        issueType: c.issueType,
        description: c.description,
        status: c.status,
        decisionNote: c.decisionNote,
        refundChannelNo: c.refundChannelNo,
        handledAt: c.handledAt,
        createTime: c.createTime,
      })),
      total,
    }
  }

  /** 运营登记退款（人工在渠道后台退款后凭据登记）：open → refunding；确认后立即终止取码并停用卡密 */
  async confirmRefund(caseId: string, operatorId: string, refundChannelNo: string, note: string | undefined): Promise<void> {
    const wk = await this.caseRepository.findOne({ where: { id: caseId } })
    if (wk?.status !== CASE_STATUS.OPEN) {
      throw businessError(ShopErrorCode.CASE_STATUS_FORBIDDEN.message, {
        code: ShopErrorCode.CASE_STATUS_FORBIDDEN,
      })
    }
    const order = await this.orderRepository.findOne({ where: { id: wk.orderId } })
    if (!order) {
      throw businessError(ShopErrorCode.ORDER_NOT_EXISTS.message, {
        code: ShopErrorCode.ORDER_NOT_EXISTS,
      })
    }
    // 同事务：工单 refunding → resolved_refunded、订单 paid → refunded、卡密 delivered → disabled（不回库）
    await this.caseRepository.manager.transaction(async (manager) => {
      const done = await manager.update(
        ShopCaseEntity,
        { id: wk.id, status: CASE_STATUS.OPEN },
        {
          status: CASE_STATUS.RESOLVED_REFUNDED,
          decisionNote: note ?? null,
          refundChannelNo,
          handledBy: operatorId,
          handledAt: new Date(),
        },
      )
      if ((done.affected ?? 0) === 0) {
        return
      }
      await manager.update(ShopOrderEntity, { id: order.id, status: ORDER_STATUS.PAID }, { status: ORDER_STATUS.REFUNDED })
      await manager.update(
        ShopKeyEntity,
        { id: order.keyId, status: KEY_STATUS.DELIVERED },
        { status: KEY_STATUS.DISABLED },
      )
      await manager.insert(ShopEventEntity, {
        bizType: 'order',
        bizId: order.id,
        actorType: 'operator',
        actorId: operatorId,
        action: 'refund_confirm',
        detail: { orderNo: order.orderNo, caseId: wk.id, refundChannelNo, note: note ?? null },
      } as never)
    })
  }

  /** 运营驳回工单（核实码有效等）：open → rejected */
  async reject(caseId: string, operatorId: string, note: string): Promise<void> {
    const wk = await this.caseRepository.findOne({ where: { id: caseId } })
    if (wk?.status !== CASE_STATUS.OPEN) {
      throw businessError(ShopErrorCode.CASE_STATUS_FORBIDDEN.message, {
        code: ShopErrorCode.CASE_STATUS_FORBIDDEN,
      })
    }
    wk.status = CASE_STATUS.REJECTED
    wk.decisionNote = note
    wk.handledBy = operatorId
    wk.handledAt = new Date()
    await this.caseRepository.save(wk)
    await this.eventRepository.insert({
      bizType: 'order',
      bizId: wk.orderId,
      actorType: 'operator',
      actorId: operatorId,
      action: 'case_reject',
      detail: { caseId: wk.id, note },
    })
  }

  private toMemberVo(c: ShopCaseEntity, orderNo?: string): MemberCaseVo {
    return {
      id: c.id,
      orderNo: orderNo ?? '',
      issueType: c.issueType,
      description: c.description,
      status: c.status,
      decisionNote: c.decisionNote,
      handledAt: c.handledAt,
      createTime: c.createTime,
    }
  }
}

/** 运营工单行 */
export interface AdminCaseRow {
  id: string
  orderId: string
  orderNo: string
  issueType: string
  description: string
  status: string
  decisionNote: string | null
  refundChannelNo: string | null
  handledAt: Date | null
  createTime: Date
}
