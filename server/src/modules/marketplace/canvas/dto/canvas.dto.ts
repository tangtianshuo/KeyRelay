import { Transform, Type } from 'class-transformer'
import { IsArray, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator'

import { MARKETPLACE_STATUSES } from '../../marketplace.constants'
import type { MarketplaceStatus } from '../../marketplace.constants'

export interface UploadedFile {
  buffer: Buffer
  originalname: string
  mimetype: string
  size?: number
}

function parseTagsInput(value: unknown): string[] | undefined {
  if (value === undefined || value === null || value === '') return undefined
  if (Array.isArray(value)) return value.map(String).map(s => s.trim()).filter(Boolean)
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) return []
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed)
        if (Array.isArray(parsed)) return parsed.map(String).map(s => s.trim()).filter(Boolean)
      } catch {
        // fallback to comma split
      }
    }
    return trimmed.split(/[,，]/).map(s => s.trim()).filter(Boolean)
  }
  return []
}

export class CanvasQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  keyword?: string

  @IsOptional()
  @IsString()
  @MaxLength(64)
  category?: string

  @IsOptional()
  @IsIn(MARKETPLACE_STATUSES)
  status?: MarketplaceStatus

  @IsOptional()
  @IsUUID()
  appId?: string

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number = 20
}

export class CanvasCreateDto {
  @IsOptional()
  @IsUUID()
  appId?: string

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
  @Transform(({ value }) => parseTagsInput(value) ?? [])
  @IsArray()
  @IsString({ each: true })
  tags?: string[]

  @IsOptional()
  @IsIn(MARKETPLACE_STATUSES)
  status?: MarketplaceStatus

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sortOrder?: number
}

export class CanvasUpdateDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string

  @IsOptional()
  @IsString()
  @MaxLength(500)
  summary?: string

  @IsOptional()
  @IsString()
  @MaxLength(64)
  category?: string

  @IsOptional()
  @Transform(({ value }) => parseTagsInput(value))
  @IsArray()
  @IsString({ each: true })
  tags?: string[]

  @IsOptional()
  @IsIn(MARKETPLACE_STATUSES)
  status?: MarketplaceStatus

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sortOrder?: number
}
