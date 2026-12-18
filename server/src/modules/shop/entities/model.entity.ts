/*
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 模型字典实体：平台统一维护（厂商 / 名称 / 展示名），报价只读引用；
 * 不存官方价目——平台只比折扣不做金额换算（供应商端重新设计 §4.3）
 */
import { Column, Entity, Index } from 'typeorm'

import { BaseEntity } from '../../../common/orm/base.entity'
import { MODEL_STATUS } from '../shop.constants'

@Entity('model')
@Index('uk_model_vendor_name', ['vendor', 'name'], { unique: true, where: 'deleted_at IS NULL' })
@Index('idx_model_status', ['status'])
export class ModelEntity extends BaseEntity {
  /** 所属厂商：OpenAI / Anthropic / Google / DeepSeek / 阿里 / 字节 ... */
  @Column({ type: 'varchar', length: 64 })
  vendor: string

  /** 模型标识（如 gpt-4o / claude-opus），同厂商内唯一 */
  @Column({ type: 'varchar', length: 128 })
  name: string

  /** 展示名（大厅与报价页展示） */
  @Column({ type: 'varchar', length: 128 })
  displayName: string

  /** 状态：active 在库（可被新报价引用）/ off 下架（存量报价保留展示、新增被拒） */
  @Column({ type: 'varchar', length: 16, default: MODEL_STATUS.ACTIVE })
  status: string
}
