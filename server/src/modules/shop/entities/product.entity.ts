/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 商品实体：一商品一规格一套兑换规则，零售价由运营审核定价写入（商城核心设计 §2.2）
 */
import { Column, Entity, Index } from 'typeorm'

import { BaseEntity } from '../../../common/orm/base.entity'
import { PRODUCT_STATUS } from '../shop.constants'

@Entity('shop_product')
@Index('idx_shop_product_supplier', ['supplierId'])
@Index('idx_shop_product_status', ['status'])
@Index('idx_shop_product_category', ['category'])
export class ShopProductEntity extends BaseEntity {
  /** 所属供应商（逻辑外键 shop_supplier.id） */
  @Column({ type: 'uuid' })
  supplierId: string

  /** 名称（门展展示） */
  @Column({ type: 'varchar', length: 128 })
  title: string

  /** 摘要（门展展示） */
  @Column({ type: 'varchar', length: 500, nullable: true })
  summary: string | null

  /** 分类（门展筛选） */
  @Column({ type: 'varchar', length: 32 })
  category: string

  /** 兑换体系：同体系内卡密跨商品去重（指纹联合唯一维度） */
  @Column({ type: 'varchar', length: 64 })
  redemptionFamily: string

  /** 规格描述（面额 / 期限等，一商品一规格） */
  @Column({ type: 'varchar', length: 128 })
  spec: string

  /** 适用地区说明 */
  @Column({ type: 'varchar', length: 64, nullable: true })
  region: string | null

  /** 兑换说明（详情页展示） */
  @Column({ type: 'varchar', length: 2000 })
  usageNote: string

  /** 售后条件说明 */
  @Column({ type: 'varchar', length: 500, nullable: true })
  afterSaleNote: string | null

  /** 零售价（分）：运营审核定价时写入，供应商不可改 */
  @Column({ type: 'int', nullable: true })
  retailPrice: number | null

  /** 参考供货价（分）：最近批次供货价冗余展示 */
  @Column({ type: 'int', nullable: true })
  supplyPrice: number | null

  /** 状态：draft / pending / approved / on_sale / rejected / paused / off_sale（状态机见设计 §2.2） */
  @Column({ type: 'varchar', length: 16, default: PRODUCT_STATUS.DRAFT })
  status: string

  /** 驳回原因 */
  @Column({ type: 'varchar', length: 255, nullable: true })
  rejectReason: string | null

  /** 审核人（管理端操作者） */
  @Column({ type: 'uuid', nullable: true })
  reviewedBy: string | null

  /** 审核时间 */
  @Column({ type: 'timestamptz', nullable: true })
  reviewedAt: Date | null
}
