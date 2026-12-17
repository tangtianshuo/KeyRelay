import { Transform, Type } from 'class-transformer'
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator'

import type { SharedAssetKind } from '../../entities/marketplace-shared-asset.entity'

export interface UploadedAssetFile {
  originalname: string
  mimetype: string
  size: number
  buffer: Buffer
}

export class SharedAssetQueryDto {
  @IsOptional()
  @IsIn(['image', 'room3d'])
  kind?: SharedAssetKind

  @IsOptional()
  @IsString()
  @MaxLength(100)
  keyword?: string

  @IsOptional()
  @IsString()
  @MaxLength(64)
  category?: string

  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  mineOnly?: boolean

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize?: number = 20
}

export class PublishSharedAssetDto {
  @IsIn(['image', 'room3d'])
  kind: SharedAssetKind

  @IsString()
  @MaxLength(120)
  title: string

  @IsOptional()
  @IsString()
  @MaxLength(500)
  summary?: string

  @IsOptional()
  @IsString()
  @MaxLength(64)
  category?: string

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  tags?: string

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  meta?: string
}

export interface SharedAssetItemDto {
  id: string
  kind: SharedAssetKind
  title: string
  summary: string
  category: string
  tags: string[]
  payloadMimeType: string
  payloadSize: number
  payloadSha256: string
  hasCover: boolean
  meta: Record<string, unknown>
  authorName: string
  useCount: number
  isOwner: boolean
  createdAt: string
}
