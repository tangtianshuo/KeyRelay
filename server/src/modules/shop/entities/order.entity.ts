/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 订单实体：一单一枚（下单事务内预留卡密），商品与价格快照驱动，支付与交付状态分开表达（商城核心设计 §2.5 / §4）
 */
import { Column, Entity, Index } from 'typeorm'

import { BaseEntity } from '../../../common/orm/base.entity'
import { ORDER_STATUS } from '../shop.constants'

@Entity('shop_order')
@Index('uk_shop_order_no', ['orderNo'], { unique: true })
// 防重复下单：买家 + 请求标识联合唯一
@Index('uk_shop_order_request', ['memberId', 'requestNo'], { unique: true, where: 'deleted_at IS NULL' })
@Index('idx_shop_order_member', ['memberId'])
@Index('idx_shop_order_status', ['status'])
@Index('idx_shop_order_pay_deadline', ['payDeadline'])
@Index('idx_shop_order_product', ['productId'])
export class ShopOrderEntity extends BaseEntity {
  /** 订单号（KR 前缀 + 时间 + 随机段），对外唯一标识 */
  @Column({ type: 'varchar', length: 32 })
  orderNo: string

  /** 买家会员 */
  @Column({ type: 'uuid' })
  memberId: string

  /** 买家请求标识（幂等防重复下单） */
  @Column({ type: 'varchar', length: 64 })
  requestNo: string

  // ===== 下单快照（商品下架 / 价格变动后订单仍完整可读）=====
  @Column({ type: 'uuid' })
  supplierId: string

  @Column({ type: 'uuid' })
  productId: string

  @Column({ type: 'varchar', length: 128 })
  productTitle: string

  @Column({ type: 'varchar', length: 128 })
  spec: string

  @Column({ type: 'varchar', length: 2000 })
  usageNote: string

  @Column({ type: 'varchar', length: 64 })
  redemptionFamily: string

  /** 成交价（分）= 下单时零售价快照 */
  @Column({ type: 'int' })
  unitPrice: number

  /** 成本快照（分）= 预留卡密所属批次供货价 */
  @Column({ type: 'int' })
  supplyPrice: number

  /** 状态：pending_pay / paid / closed / refund_pending / refunded（生命周期见设计 §2.5） */
  @Column({ type: 'varchar', length: 16, default: ORDER_STATUS.PENDING_PAY })
  status: string

  /** 支付截止时间（超时进入关单流程；关单仅确认未付后执行） */
  @Column({ type: 'timestamptz' })
  payDeadline: Date

  /** 预留卡密（下单事务内 FOR UPDATE SKIP LOCKED 选定；交付后保持关联供取码） */
  @Column({ type: 'uuid' })
  keyId: string

  /** 支付完成时间（核对通过时写入） */
  @Column({ type: 'timestamptz', nullable: true })
  paidAt: Date | null
}
