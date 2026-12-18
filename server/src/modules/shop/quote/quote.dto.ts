/*
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 报价域 DTO：供应商维护入参 / 本人出参 / 公开白名单出参
 * （公开白名单是大厅唯一合法出口——供应商脱敏与内部备注红线在 VO 物理分离）
 */
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator'

import { QUOTE_REGION, QUOTE_SOURCE_TYPE } from '../shop.constants'

export class QuoteCreateDto {
  @ApiProperty({ description: '模型 id（平台模型库，只读引用）', format: 'uuid' })
  @IsUUID('4', { message: '模型 id 非法' })
  modelId!: string

  @ApiProperty({ description: '来源类型：direct 原厂 / cloud 云厂商', enum: ['direct', 'cloud'] })
  @IsIn([QUOTE_SOURCE_TYPE.DIRECT, QUOTE_SOURCE_TYPE.CLOUD], { message: '来源类型取值非法' })
  sourceType!: 'direct' | 'cloud'

  @ApiPropertyOptional({ description: '云厂商（来源为 cloud 时必填）', maxLength: 32 })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  cloudVendor?: string

  @ApiProperty({ description: '版本：cn 国内 / overseas 海外', enum: Object.values(QUOTE_REGION) })
  @IsIn(Object.values(QUOTE_REGION), { message: '版本取值非法' })
  region!: string

  @ApiProperty({ description: '折扣（千分比：350 = 3.5 折；录入 0.35 需前端换算为 350）' })
  @Type(() => Number)
  @IsInt()
  @Min(1, { message: '折扣须在 0.1 折至原价之间' })
  @Max(1000, { message: '折扣须在 0.1 折至原价之间' })
  discountPermille!: number

  @ApiPropertyOptional({ description: '是否含税' })
  @IsOptional()
  @IsIn([true, false], { message: '含税取值非法' })
  taxIncluded?: boolean

  @ApiPropertyOptional({ description: '报价有效期（天，默认 30）' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  validDays?: number

  @ApiPropertyOptional({ description: '买家可见备注', maxLength: 255 })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  publicNote?: string
}

export class QuoteUpdateDto {
  @ApiPropertyOptional({ description: '折扣（千分比）' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1, { message: '折扣须在 0.1 折至原价之间' })
  @Max(1000, { message: '折扣须在 0.1 折至原价之间' })
  discountPermille?: number

  @ApiPropertyOptional({ description: '是否含税' })
  @IsOptional()
  @IsIn([true, false], { message: '含税取值非法' })
  taxIncluded?: boolean

  @ApiPropertyOptional({ description: '买家可见备注', maxLength: 255 })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  publicNote?: string
}

export class QuoteExtendDto {
  @ApiProperty({ description: '延长天数（从当前有效期与当前时刻的较晚者起算）' })
  @Type(() => Number)
  @IsInt()
  @Min(1, { message: '延长天数须为正整数' })
  @Max(365)
  days!: number
}

/** 供应商本人报价行（含内部备注？否——内部备注是管理员视角，供应商不回显自己填的？原文「仅管理员可见备注」是管理员看的成本信息；供应商创建时也不能填——本设计 note 仅管理员代录/运营写入。本人行不含 note） */
export interface QuoteSelfVo {
  id: string
  modelId: string
  modelName: string
  modelDisplayName: string
  vendor: string
  sourceType: string
  cloudVendor: string
  region: string
  discountPermille: number
  taxIncluded: boolean
  status: string
  validUntil: Date
  publicNote: string
  updateTime: Date
}

/** 公开白名单出参（大厅唯一合法出口：绝不含供应商真名 / 联系方式 / 内部备注 / 成本） */
export interface QuotePublicVo {
  id: string
  modelId: string
  vendor: string
  modelName: string
  modelDisplayName: string
  sourceType: string
  cloudVendor: string
  region: string
  discountPermille: number
  taxIncluded: boolean
  /** 供应商脱敏标识：简称 + 编号（跳单防线） */
  supplierCode: string
  supplierShortName: string
  /** 标签（来自供应商售卖能力，大厅筛选用） */
  canSupplyKey: boolean
  overseasAvailable: boolean
  corpPay: boolean
  invoiceType: string
  leadTime: string
  publicNote: string
  updateTime: Date
  validUntil: Date
}
