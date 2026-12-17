/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 售后工单实体：首版整单退款人工核对，一单至多一个进行中工单（商城核心设计 §2.7）
 */
import { Column, Entity, Index } from 'typeorm'

import { BaseEntity } from '../../../common/orm/base.entity'
import { CASE_STATUS } from '../shop.constants'

@Entity('shop_case')
// 一单至多一个进行中工单（open / refunding 状态唯一；终态工单可开新单的语义由服务层校验）
@Index('idx_shop_case_order', ['orderId'])
@Index('idx_shop_case_status', ['status'])
@Index('idx_shop_case_opener', ['openedBy'])
export class ShopCaseEntity extends BaseEntity {
  /** 关联订单 */
  @Column({ type: 'uuid' })
  orderId: string

  /** 提交人（买家会员） */
  @Column({ type: 'uuid' })
  openedBy: string

  /** 问题类型：invalid 码无效 / not_received 未收到 / other 其他 */
  @Column({ type: 'varchar', length: 16 })
  issueType: string

  /** 问题描述 */
  @Column({ type: 'varchar', length: 1000 })
  description: string

  /** 状态：open 待处理 / refunding 退款核对中 / resolved_refunded 已退款 / rejected 已驳回 / closed 已关闭 */
  @Column({ type: 'varchar', length: 24, default: CASE_STATUS.OPEN })
  status: string

  /** 运营处理备注 */
  @Column({ type: 'varchar', length: 500, nullable: true })
  decisionNote: string | null

  /** 渠道退款凭据号（人工在渠道后台退款后登记） */
  @Column({ type: 'varchar', length: 64, nullable: true })
  refundChannelNo: string | null

  /** 处理人（管理端操作者） */
  @Column({ type: 'uuid', nullable: true })
  handledBy: string | null

  /** 处理时间 */
  @Column({ type: 'timestamptz', nullable: true })
  handledAt: Date | null
}
