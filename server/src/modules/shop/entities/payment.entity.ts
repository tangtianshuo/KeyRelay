/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 支付单实体：一单一支付单（重开支付复用同一支付单换渠道流水），核对状态与查单退避驱动（商城核心设计 §2.6）
 */
import { Column, Entity, Index } from 'typeorm'

import { BaseEntity } from '../../../common/orm/base.entity'

@Entity('shop_payment')
@Index('uk_shop_payment_order', ['orderId'], { unique: true, where: 'deleted_at IS NULL' })
// 渠道流水防占用：渠道 + 商户 + 流水号联合唯一（非空时）
@Index('uk_shop_payment_channel_trade', ['channel', 'merchantNo', 'channelTradeNo'], { unique: true, where: 'channel_trade_no IS NOT NULL AND deleted_at IS NULL' })
@Index('idx_shop_payment_next_check', ['nextCheckAt'])
@Index('idx_shop_payment_verify', ['verifyStatus'])
export class ShopPaymentEntity extends BaseEntity {
  /** 所属订单（一单一支付单） */
  @Column({ type: 'uuid' })
  orderId: string

  /** 渠道：mock / wechat / alipay */
  @Column({ type: 'varchar', length: 16 })
  channel: string

  /** 渠道商户号（mock 渠道空串占位——联合唯一索引含 NULL 即互异，必须非空才能防流水被占用） */
  @Column({ type: 'varchar', length: 32, default: '' })
  merchantNo: string

  /** 渠道商户订单号（我方下单号，核对字段之一） */
  @Column({ type: 'varchar', length: 64, nullable: true })
  channelOrderNo: string | null

  /** 渠道流水号（渠道侧唯一交易号，核对字段之一；非空联合唯一防流水被另一订单占用） */
  @Column({ type: 'varchar', length: 64, nullable: true })
  channelTradeNo: string | null

  /** 应收（分）= 订单成交价 */
  @Column({ type: 'int' })
  payable: number

  /** 实收（分，渠道通知 / 查单回填） */
  @Column({ type: 'int', nullable: true })
  received: number | null

  /** 核对状态：pending 待核对 / matched 已核对 / mismatch 金额或订单不符 / unknown 渠道结果不明 */
  @Column({ type: 'varchar', length: 16, default: 'pending' })
  verifyStatus: string

  /** 核对失败 / 不明原因摘要（脱敏，供异常列表与事件留痕） */
  @Column({ type: 'varchar', length: 255, nullable: true })
  verifyNote: string | null

  /** 下次主动查单时间（退避驱动：回调缺失时的补查窗口） */
  @Column({ type: 'timestamptz', nullable: true })
  nextCheckAt: Date | null

  /** 渠道侧支付完成时间 */
  @Column({ type: 'timestamptz', nullable: true })
  paidAt: Date | null
}
