/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 卡密实体：AES-256-GCM 密文 + HMAC 指纹（同兑换体系跨商品去重），状态机 available/reserved/delivered/disabled（商城核心设计 §2.4）
 */
import { Column, Entity, Index } from 'typeorm'

import { BaseEntity } from '../../../common/orm/base.entity'
import { KEY_STATUS } from '../shop.constants'

@Entity('shop_key')
// 同兑换体系内指纹唯一：跨商品去重的数据库兜底（redemption_family 冗余列参与唯一）
@Index('uk_shop_key_family_fingerprint', ['redemptionFamily', 'fingerprint'], { unique: true })
@Index('idx_shop_key_product_status', ['productId', 'status'])
// 订单维度反查（M2 取码与退款链路）
@Index('idx_shop_key_order', ['orderId'])
@Index('idx_shop_key_batch', ['batchId'])
export class ShopKeyEntity extends BaseEntity {
  /** 所属批次（逻辑外键 shop_import_batch.id） */
  @Column({ type: 'uuid' })
  batchId: string

  /** 所属商品（冗余，库存统计维度） */
  @Column({ type: 'uuid' })
  productId: string

  /** 兑换体系（冗余自商品，参与去重唯一索引；商品兑换体系审核锁定后不可变） */
  @Column({ type: 'varchar', length: 64 })
  redemptionFamily: string

  /** AES-256-GCM 密文（格式 v1:<iv>:<tag>:<data>，明文永不落库） */
  @Column({ type: 'text' })
  cipher: string

  /** HMAC-SHA256 指纹（hex 64；指纹密钥与加密密钥分离） */
  @Column({ type: 'char', length: 64 })
  fingerprint: string

  /** 批次供货价（分，继承批次冗余：下单成本快照直接取本行，免 join 批次表） */
  @Column({ type: 'int', default: 0 })
  supplyPrice: number

  /** 状态：available 可用 / reserved 已预留 / delivered 已交付 / disabled 停用（退款后不回库） */
  @Column({ type: 'varchar', length: 16, default: KEY_STATUS.AVAILABLE })
  status: string

  /** 有效期（继承批次，可空 = 长期；查询侧过滤过期码不得选取） */
  @Column({ type: 'timestamptz', nullable: true })
  expiresAt: Date | null

  /** 预留 / 交付关联订单（非空时唯一：一枚码至多归属一单；M2 下单事务写入） */
  @Column({ type: 'uuid', nullable: true })
  orderId: string | null
}
