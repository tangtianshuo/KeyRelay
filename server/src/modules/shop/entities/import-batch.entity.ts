/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 导入批次实体：卡密补货与成本核算粒度，请求号幂等防重复提交（商城核心设计 §2.3）
 */
import { Column, Entity, Index } from 'typeorm'

import { BaseEntity } from '../../../common/orm/base.entity'

/** 失败行明细（行号 + 原因，不含卡密原文） */
export interface BatchFailedLine {
  line: number
  reason: string
}

@Entity('shop_import_batch')
@Index('uk_shop_import_batch_request', ['supplierId', 'requestNo'], { unique: true, where: 'deleted_at IS NULL' })
@Index('idx_shop_import_batch_product', ['productId'])
export class ShopImportBatchEntity extends BaseEntity {
  /** 所属商品（逻辑外键 shop_product.id） */
  @Column({ type: 'uuid' })
  productId: string

  /** 所属供应商（冗余，幂等唯一维度之一） */
  @Column({ type: 'uuid' })
  supplierId: string

  /** 本批供货价（分）：成本核算粒度 */
  @Column({ type: 'int' })
  supplyPrice: number

  /** 批次内卡密统一有效期（可空 = 长期） */
  @Column({ type: 'timestamptz', nullable: true })
  expiresAt: Date | null

  /** 批次请求号：供应商维度唯一，幂等防重复提交 */
  @Column({ type: 'varchar', length: 64 })
  requestNo: string

  /** 导入统计：总行数 */
  @Column({ type: 'int', default: 0 })
  total: number

  /** 导入统计：成功入库 */
  @Column({ type: 'int', default: 0 })
  success: number

  /** 导入统计：与既有库重复 */
  @Column({ type: 'int', default: 0 })
  duplicate: number

  /** 导入统计：格式或去重被拒 */
  @Column({ type: 'int', default: 0 })
  invalid: number

  /** 失败行号与原因（不含卡密原文） */
  @Column({ type: 'jsonb', default: [] })
  failedLines: BatchFailedLine[]

  /** 导入操作会员 */
  @Column({ type: 'uuid' })
  importedBy: string
}
