/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 商城事件实体：订单 / 批次 / 支付的全动作留痕（脱敏明细，渠道未知订单事件可单独追查——商城核心设计 §2.8）
 */
import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm'

@Entity('shop_event')
@Index('idx_shop_event_biz', ['bizType', 'bizId'])
@Index('idx_shop_event_time', ['createTime'])
export class ShopEventEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string

  /** 业务对象类型：order / batch / payment */
  @Column({ type: 'varchar', length: 16 })
  bizType: string

  /** 业务对象 id（未知订单的渠道事件以渠道订单号语义另行落行，bizId 可空） */
  @Column({ type: 'uuid', nullable: true })
  bizId: string | null

  /** 操作者类型：member / supplier / operator / system / channel */
  @Column({ type: 'varchar', length: 16 })
  actorType: string

  /** 操作者 id（系统 / 渠道为空） */
  @Column({ type: 'uuid', nullable: true })
  actorId: string | null

  /** 动作（create / reserve / pay_matched / close_expired / reveal / refund_confirm 等） */
  @Column({ type: 'varchar', length: 32 })
  action: string

  /** 脱敏明细（原因 / 结果 / 渠道报文摘要，不含卡密明文） */
  @Column({ type: 'jsonb', nullable: true })
  detail: Record<string, unknown> | null

  /** 事件时间 */
  @CreateDateColumn({ type: 'timestamptz' })
  createTime: Date
}
