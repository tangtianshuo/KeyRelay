/*
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 报价实体：唯一比价单位（供应商×模型×来源×云厂商×版本 五元组唯一），
 * 折扣整数千分比不落浮点，字段齐全即上架无审核（供应商端重新设计 §4.2）
 */
import { Column, Entity, Index } from 'typeorm'

import { BaseEntity } from '../../../common/orm/base.entity'
import { QUOTE_STATUS, QUOTE_SOURCE_TYPE } from '../shop.constants'

@Entity('quote')
// 五元组唯一：同一供应商同一模型，来源或版本不同即两条报价；软删行含内唯一防复活冲突
@Index('uk_quote_supplier_model_source', ['supplierId', 'modelId', 'sourceType', 'cloudVendor', 'region'], { unique: true, where: 'deleted_at IS NULL' })
@Index('idx_quote_browse', ['modelId', 'region', 'status'])
@Index('idx_quote_supplier', ['supplierId', 'status'])
@Index('idx_quote_valid_until', ['validUntil'])
export class QuoteEntity extends BaseEntity {
  /** 所属供应商主体 */
  @Column({ type: 'uuid' })
  supplierId: string

  /** 模型（平台模型库，只读引用不允许自由输入——否则大厅无法筛选） */
  @Column({ type: 'uuid' })
  modelId: string

  /** 来源类型：direct 原厂直采 / cloud 云厂商 */
  @Column({ type: 'varchar', length: 16 })
  sourceType: string

  /** 云厂商名（sourceType=cloud 时必填；direct 用空串占位——PG 唯一索引 NULL 互异教训） */
  @Column({ type: 'varchar', length: 32, default: '' })
  cloudVendor: string

  /** 版本：cn 国内版 / overseas 海外版 */
  @Column({ type: 'varchar', length: 16 })
  region: string

  /** 折扣（整数千分比：350 = 3.5 折，录入 0.35 换算 350） */
  @Column({ type: 'integer' })
  discountPermille: number

  /** 是否含税 */
  @Column({ type: 'boolean', default: false })
  taxIncluded: boolean

  /** 报价有效期（默认 +30 天，到期自动过期下架） */
  @Column({ type: 'timestamptz' })
  validUntil: Date

  /** 买家可见备注（如「限国内调用」「需企业实名」） */
  @Column({ type: 'varchar', length: 255, default: '' })
  publicNote: string

  /** 仅管理员可见备注（成本 / 渠道来源 / 账期细节），任何公开接口不下发 */
  @Column({ type: 'varchar', length: 500, default: '' })
  note: string

  /** 状态：active 在售 / paused 暂停 / expired 已过期 */
  @Column({ type: 'varchar', length: 16, default: QUOTE_STATUS.ACTIVE })
  status: string

  /** 创建者 id（供应商自助 = member.id；管理员代录 = 管理端用户 id） */
  @Column({ type: 'uuid' })
  createdBy: string

  /** 创建者类型：supplier / admin（管理员代录兜底：供应商失联、批量调价） */
  @Column({ type: 'varchar', length: 16, default: QUOTE_SOURCE_TYPE.SUPPLIER })
  createdByType: string
}
