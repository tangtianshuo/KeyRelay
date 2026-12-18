/*
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 询价成交单实体（交付记录）：交付 key 密文落库（AES-256-GCM，明文仅买家本人与管理员可见）；
 * 对客折扣与成本折扣双落——平台毛利从此可回溯（功能清单决策 4，报价大厅与询价单设计 §3.2）
 */
import { Column, Entity, Index } from 'typeorm'

import { BaseEntity } from '../../../common/orm/base.entity'

@Entity('inquiry_order')
@Index('idx_inquiry_order_inquiry', ['inquiryId'])
@Index('idx_inquiry_order_member', ['memberId'])
export class InquiryOrderEntity extends BaseEntity {
  /** 所属询价单（一单一次交付；重复交付由状态条件更新拦截） */
  @Column({ type: 'uuid' })
  inquiryId: string

  /** 买家（冗余，权限校验免 join） */
  @Column({ type: 'uuid' })
  memberId: string

  /** 成交的报价 */
  @Column({ type: 'uuid' })
  quoteId: string

  /** 冗余模型 id */
  @Column({ type: 'uuid' })
  modelId: string

  /** 交付 key 密文（KeyCipherService v1 格式；多 key 以换行分隔整体加密，一行一个） */
  @Column({ type: 'text' })
  apiCipher: string

  /** key 指纹（HMAC-SHA256，同 key 重复交付检测口径） */
  @Column({ type: 'char', length: 64 })
  keyFingerprint: string

  /** 服务 base_url */
  @Column({ type: 'varchar', length: 255, default: '' })
  baseUrl: string

  /** 实际成交折扣（千分比，对客） */
  @Column({ type: 'integer' })
  ratePermille: number

  /** 供应商成本折扣（千分比——毛利回溯字段，买家接口绝不下发） */
  @Column({ type: 'integer' })
  costRatePermille: number

  /** 交付 key 行数（多 key 一行一个） */
  @Column({ type: 'integer', default: 1 })
  quantity: number

  /** key 有效期（可空 = 长期） */
  @Column({ type: 'timestamptz', nullable: true })
  keyValidUntil: Date | null

  /** 管理员交付备注（买家接口不下发） */
  @Column({ type: 'varchar', length: 500, default: '' })
  adminNote: string

  /** 交付操作人（管理端用户 id） */
  @Column({ type: 'uuid' })
  filledBy: string

  /** 交付时间 */
  @Column({ type: 'timestamptz' })
  filledAt: Date
}
