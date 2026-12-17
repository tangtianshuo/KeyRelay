import { Column, Entity, Index } from 'typeorm'

import { BaseEntity } from '../../../common/orm/base.entity'

export type SharedAssetKind = 'image' | 'room3d'
export type SharedAssetStatus = 'published' | 'deleted'

@Entity('marketplace_shared_asset')
@Index('idx_msa_app_status_kind_created', ['appId', 'status', 'kind', 'createTime'])
@Index('idx_msa_author', ['appId', 'authorMemberId', 'status'])
export class MarketplaceSharedAssetEntity extends BaseEntity {
  @Column({ type: 'uuid' })
  appId: string

  @Column({ type: 'varchar', length: 16 })
  kind: SharedAssetKind

  @Column({ type: 'varchar', length: 120 })
  title: string

  @Column({ type: 'varchar', length: 500, default: '' })
  summary: string

  @Column({ type: 'varchar', length: 64, default: '通用' })
  category: string

  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  tags: string[]

  @Column({ type: 'varchar', length: 255 })
  payloadStorageKey: string

  @Column({ type: 'varchar', length: 64 })
  payloadMimeType: string

  @Column({ type: 'bigint', default: 0 })
  payloadSize: string

  @Column({ type: 'varchar', length: 64 })
  payloadSha256: string

  @Column({ type: 'varchar', length: 255, nullable: true })
  coverStorageKey: string | null

  @Column({ type: 'varchar', length: 64, nullable: true })
  coverMimeType: string | null

  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  meta: Record<string, unknown>

  @Column({ type: 'uuid' })
  authorMemberId: string

  @Column({ type: 'varchar', length: 64, default: '' })
  authorName: string

  @Column({ type: 'varchar', length: 16, default: 'published' })
  status: SharedAssetStatus

  @Column({ type: 'int', default: 0 })
  useCount: number
}
