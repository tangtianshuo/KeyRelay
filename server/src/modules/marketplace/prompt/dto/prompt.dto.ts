import { Transform, Type } from 'class-transformer'
import { IsArray, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator'

import { MARKETPLACE_STATUSES, PROMPT_TARGETS } from '../../marketplace.constants'
import type { MarketplaceStatus, PromptTarget } from '../../marketplace.constants'

export class PromptQueryDto {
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

export class PromptCreateDto {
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
  @Transform(({ value }) => (Array.isArray(value) ? value.map(String).filter(Boolean) : []))
  @IsArray()
  @IsString({ each: true })
  tags?: string[]

  @IsString()
  @MaxLength(50000)
  content: string

  @IsOptional()
  @IsIn(PROMPT_TARGETS)
  recommendedTarget?: PromptTarget

  @IsOptional()
  @IsIn(MARKETPLACE_STATUSES)
  status?: MarketplaceStatus

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sortOrder?: number
}

export class PromptUpdateDto {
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
  @Transform(({ value }) => (Array.isArray(value) ? value.map(String).filter(Boolean) : undefined))
  @IsArray()
  @IsString({ each: true })
  tags?: string[]

  @IsOptional()
  @IsString()
  @MaxLength(50000)
  content?: string

  @IsOptional()
  @IsIn(PROMPT_TARGETS)
  recommendedTarget?: PromptTarget

  @IsOptional()
  @IsIn(MARKETPLACE_STATUSES)
  status?: MarketplaceStatus

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sortOrder?: number
}
