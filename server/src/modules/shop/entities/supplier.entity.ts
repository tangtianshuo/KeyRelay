/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 供应商实体：会员入驻审核通过后的供货主体，会员维度唯一（商城核心设计 §2.1）
 */
import { Column, Entity, Index } from 'typeorm'

import { BaseEntity } from '../../../common/orm/base.entity'
import { SUPPLIER_STATUS } from '../shop.constants'

@Entity('shop_supplier')
// 一个会员至多一个供应商主体（软删行含内唯一：占位语义，防抢注）
@Index('uk_shop_supplier_member', ['memberId'], { unique: true, where: 'deleted_at IS NULL' })
@Index('idx_shop_supplier_status', ['status'])
export class ShopSupplierEntity extends BaseEntity {
  /** 所属会员（逻辑外键 member.id，服务端从会话反查，不接受前端指定） */
  @Column({ type: 'uuid' })
  memberId: string

  /** 展示名（门户与商品详情可见） */
  @Column({ type: 'varchar', length: 64 })
  displayName: string

  /** 联系说明（入驻申请填写，仅运营可见） */
  @Column({ type: 'varchar', length: 255, nullable: true })
  contactNote: string | null

  /** 状态：pending 待审核 / approved 已通过 / rejected 已驳回 / disabled 已停用 */
  @Column({ type: 'varchar', length: 16, default: SUPPLIER_STATUS.PENDING })
  status: string

  /** 驳回 / 停用原因 */
  @Column({ type: 'varchar', length: 255, nullable: true })
  rejectReason: string | null

  /** 审核人（管理端操作者） */
  @Column({ type: 'uuid', nullable: true })
  reviewedBy: string | null

  /** 审核时间 */
  @Column({ type: 'timestamptz', nullable: true })
  reviewedAt: Date | null
}
