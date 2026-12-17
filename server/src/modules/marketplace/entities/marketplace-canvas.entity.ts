import { Column, Entity, Index } from 'typeorm'

import { BaseEntity } from '../../../common/orm/base.entity'
import type { AuditStatus, AuthorType, MarketplaceStatus, PricingType } from '../marketplace.constants'

@Entity('marketplace_canvas')
@Index('idx_marketplace_canvas_app_status_sort', ['appId', 'status', 'sortOrder'])
@Index('idx_marketplace_canvas_category', ['category'])
export class MarketplaceCanvasEntity extends BaseEntity {
  @Column({ type: 'uuid' })
  appId: string

  @Column({ type: 'varchar', length: 120 })
  title: string

  @Column({ type: 'varchar', length: 500, default: '' })
  summary: string

  @Column({ type: 'varchar', length: 64, default: '通用流程' })
  category: string

  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  tags: string[]

  @Column({ type: 'varchar', length: 255 })
  zipStorageKey: string

  @Column({ type: 'varchar', length: 255 })
  zipFileName: string

  @Column({ type: 'bigint', default: 0 })
  zipFileSize: string

  @Column({ type: 'varchar', length: 64 })
  zipSha256: string

  @Column({ type: 'varchar', length: 255, nullable: true })
  coverStorageKey: string | null

  @Column({ type: 'int', default: 1 })
  projectCount: number

  @Column({ type: 'int', default: 0 })
  nodeCount: number

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: MarketplaceStatus

  @Column({ type: 'int', default: 0 })
  sortOrder: number

  @Column({ type: 'int', default: 0 })
  useCount: number

  @Column({ type: 'varchar', length: 16, default: 'official' })
  authorType: AuthorType

  @Column({ type: 'uuid', nullable: true })
  authorMemberId: string | null

  @Column({ type: 'varchar', length: 16, default: 'approved' })
  auditStatus: AuditStatus

  @Column({ type: 'varchar', length: 16, default: 'free' })
  pricingType: PricingType

  @Column({ type: 'int', default: 0 })
  price: number
}
