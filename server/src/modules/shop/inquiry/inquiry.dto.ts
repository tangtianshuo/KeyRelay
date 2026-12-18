/*
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 询价域 DTO：买家提交入参 / 买家与运营出参（白名单物理隔离——买家视图绝不含内部备注与成本折扣）
 * （报价大厅与询价单设计 §5）
 */
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { IsDateString, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator'

import { INQUIRY_STATUS } from '../shop.constants'

/** 买家提交询价入参（联系方式三选一以上在服务层校验——跨字段依赖） */
export class InquiryCreateDto {
  @ApiProperty({ description: '询价的报价 id', format: 'uuid' })
  @IsUUID('4', { message: '报价 id 非法' })
  quoteId!: string

  @ApiProperty({ description: '月消耗额度（按官方原价计，分）' })
  @Type(() => Number)
  @IsInt()
  @Min(1, { message: '月消耗额度须为正整数' })
  @Max(10_000_000_000, { message: '月消耗额度超出合理范围' })
  monthlyCents!: number

  @ApiPropertyOptional({ description: '联系微信', maxLength: 64 })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  contactWx?: string

  @ApiPropertyOptional({ description: '联系手机号', maxLength: 32 })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  contactPhone?: string

  @ApiPropertyOptional({ description: '联系邮箱', maxLength: 128 })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  contactEmail?: string

  @ApiPropertyOptional({ description: '公司名（选填）', maxLength: 128 })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  company?: string

  @ApiPropertyOptional({ description: '备注：用途 / 峰值 QPS / 是否需海外 / 是否需发票', maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string

  @ApiPropertyOptional({ description: '期望交付时间（自由文本，如「一周内」）', maxLength: 64 })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  expectDelivery?: string
}

/** 运营状态推进入参（沿链前进；deliver 走独立交付接口） */
export class InquiryAdvanceDto {
  @ApiProperty({ description: '目标状态：contacted 已联系 / quoted 已报价 / paid 已付款 / completed 已完成', enum: ['contacted', 'quoted', 'paid', 'completed'] })
  @IsIn(['contacted', 'quoted', 'paid', 'completed'], { message: '目标状态取值非法' })
  status!: 'contacted' | 'quoted' | 'paid' | 'completed'
}

/** 运营关闭入参（流失原因必填） */
export class InquiryCloseDto {
  @ApiProperty({ description: '关闭原因（价格不合适 / 已从别处买 / 需求取消 / 联系不上）', maxLength: 255 })
  @IsString()
  @IsNotEmpty({ message: '关闭原因不能为空' })
  @MaxLength(255)
  reason!: string
}

/** 运营交付入参（key 明文仅在传输中，落库前加密；多 key 以换行分隔） */
export class InquiryDeliverDto {
  @ApiProperty({ description: '交付的 API key（多 key 以换行分隔，一行一个）' })
  @IsString()
  @IsNotEmpty({ message: '交付 key 不能为空' })
  @MaxLength(4000)
  apiKey!: string

  @ApiPropertyOptional({ description: '服务 base_url', maxLength: 255 })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  baseUrl?: string

  @ApiProperty({ description: '实际成交折扣（千分比，对客）' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  ratePermille!: number

  @ApiProperty({ description: '供应商成本折扣（千分比——毛利回溯字段）' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  costRatePermille!: number

  @ApiPropertyOptional({ description: 'key 有效期' })
  @IsOptional()
  @IsDateString({}, { message: 'key 有效期格式非法' })
  keyValidUntil?: string

  @ApiPropertyOptional({ description: '交付备注（买家不可见）', maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  adminNote?: string
}

/** 询价行买家视图（白名单：绝不含 adminNote / costRatePermille / 供应商真名与联系方式） */
export interface InquirySelfVo {
  id: string
  quoteId: string
  modelId: string
  modelName: string
  modelDisplayName: string
  vendor: string
  sourceType: string
  cloudVendor: string
  region: string
  discountPermille: number
  supplierCode: string
  supplierShortName: string
  monthlyCents: number
  company: string
  note: string
  expectDelivery: string
  status: string
  closedReason: string | null
  lastAt: Date
  createTime: Date
}

/** 交付信息（买家视图：key 明文实时解密 + no-store；不含成本折扣与内部备注） */
export interface InquiryDeliveryVo {
  apiKey: string
  baseUrl: string
  quantity: number
  ratePermille: number
  keyValidUntil: string | null
  filledAt: Date
}

/** 询价详情买家视图（附已交付信息） */
export interface InquirySelfDetailVo extends InquirySelfVo {
  contactWx: string
  contactPhone: string
  contactEmail: string
  delivery: InquiryDeliveryVo | null
}

/** 询价行运营视图（含联系方式与内部备注；供应商仍脱敏为编号简称） */
export interface InquiryAdminVo {
  id: string
  memberId: string
  memberNickname: string | null
  quoteId: string
  modelName: string
  modelDisplayName: string
  vendor: string
  sourceType: string
  cloudVendor: string
  region: string
  discountPermille: number
  supplierCode: string
  supplierShortName: string
  monthlyCents: number
  contactWx: string
  contactPhone: string
  contactEmail: string
  company: string
  note: string
  expectDelivery: string
  status: string
  closedReason: string | null
  adminNote: string
  lastAt: Date
  createTime: Date
}

/** 状态选项（队列 tab 与筛选） */
export const INQUIRY_STATUS_OPTIONS: readonly { value: string, label: string }[] = [
  { value: INQUIRY_STATUS.PENDING, label: '待跟进' },
  { value: INQUIRY_STATUS.CONTACTED, label: '已联系' },
  { value: INQUIRY_STATUS.QUOTED, label: '已报价' },
  { value: INQUIRY_STATUS.PAID, label: '待交付' },
  { value: INQUIRY_STATUS.DELIVERED, label: '已交付' },
  { value: INQUIRY_STATUS.COMPLETED, label: '已完成' },
  { value: INQUIRY_STATUS.CLOSED, label: '已关闭' },
]
