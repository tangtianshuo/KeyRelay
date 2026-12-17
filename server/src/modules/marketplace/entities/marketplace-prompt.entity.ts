import { Column, Entity, Index } from 'typeorm'

import { BaseEntity } from '../../../common/orm/base.entity'
import type { AuditStatus, AuthorType, MarketplaceStatus, PricingType, PromptTarget } from '../marketplace.constants'

@Entity('marketplace_prompt')
@Index('idx_marketplace_prompt_app_status_sort', ['appId', 'status', 'sortOrder'])
@Index('idx_marketplace_prompt_category', ['category'])
export class MarketplacePromptEntity extends BaseEntity {
  @Column({ type: 'uuid' })
  appId: string

  @Column({ type: 'varchar', length: 120 })
  title: string

  @Column({ type: 'varchar', length: 500, default: '' })
  summary: string

  @Column({ type: 'varchar', length: 64, default: '通用' })
  category: string

  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  tags: string[]

  @Column({ type: 'text' })
  content: string

  @Column({ type: 'varchar', length: 32, default: 'both' })
  recommendedTarget: PromptTarget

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
