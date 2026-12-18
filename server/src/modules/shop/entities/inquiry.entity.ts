/*
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 询价单实体：买家提交（月消耗额度 + 联系方式）→ 运营跟进状态机 → 交付
 * （报价大厅与询价单设计 §3.1 / §4；管理员内部备注任何买家接口不下发）
 */
import { Column, Entity, Index } from 'typeorm'

import { BaseEntity } from '../../../common/orm/base.entity'
import { INQUIRY_STATUS } from '../shop.constants'

@Entity('inquiry')
@Index('idx_inquiry_member', ['memberId', 'status'])
@Index('idx_inquiry_status', ['status', 'lastAt'])
@Index('idx_inquiry_quote', ['quoteId'])
export class InquiryEntity extends BaseEntity {
  /** 提交询价的采购人（本期强制登录；游客提交为演进项） */
  @Column({ type: 'uuid' })
  memberId: string

  /** 询价的报价（单报价绑定；多报价合并询价为演进） */
  @Column({ type: 'uuid' })
  quoteId: string

  /** 冗余模型 id（列表展示与运营匹配免 join） */
  @Column({ type: 'uuid' })
  modelId: string

  /** 月消耗额度（按官方原价计，分——唯一计量口径，用于配货与议价） */
  @Column({ type: 'integer' })
  monthlyCents: number

  /** 联系方式三选一以上（微信 / 手机 / 邮箱；服务层校验至少一项） */
  @Column({ type: 'varchar', length: 64, default: '' })
  contactWx: string

  @Column({ type: 'varchar', length: 32, default: '' })
  contactPhone: string

  @Column({ type: 'varchar', length: 128, default: '' })
  contactEmail: string

  /** 公司名（选填，B 端优先） */
  @Column({ type: 'varchar', length: 128, default: '' })
  company: string

  /** 备注：用途 / 峰值 QPS / 是否需海外 / 是否需发票 */
  @Column({ type: 'varchar', length: 1000, default: '' })
  note: string

  /** 期望交付时间（自由文本，如「一周内」） */
  @Column({ type: 'varchar', length: 64, default: '' })
  expectDelivery: string

  /** 状态：pending 待跟进 / contacted 已联系 / quoted 已报价 / paid 已付款 / delivered 已交付 / completed 已完成 / closed 已关闭 */
  @Column({ type: 'varchar', length: 16, default: INQUIRY_STATUS.PENDING })
  status: string

  /** 跟进人（管理端用户 id；分派功能 P1，先落列） */
  @Column({ type: 'uuid', nullable: true })
  assignedTo: string | null

  /** 关闭原因（流失必填：价格不合适 / 已从别处买 / 需求取消 / 联系不上） */
  @Column({ type: 'varchar', length: 255, nullable: true })
  closedReason: string | null

  /** 关闭时间 */
  @Column({ type: 'timestamptz', nullable: true })
  closedAt: Date | null

  /** 管理员内部备注（绝不下发买家——红线） */
  @Column({ type: 'varchar', length: 500, default: '' })
  adminNote: string

  /** 最后动态时间（买家列表排序与运营队列「最久未动优先」） */
  @Column({ type: 'timestamptz', default: () => 'now()' })
  lastAt: Date
}
