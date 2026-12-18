/*
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 供应商域 DTO（v2 报价分发模式）：资料更新入参、运营状态管控入参、管理列表与本人资料出参
 * （供应商端重新设计 §5.2 / §7）
 */
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator'

import {
  SUPPLIER_INVOICE_TYPE,
  SUPPLIER_LEAD_TIME,
  SUPPLIER_SETTLE_MODE,
  SUPPLIER_SOURCE_TYPE,
  SUPPLIER_VERSION,
} from '../shop.constants'

/** 资料更新入参（分组更新：资质全选填随时补、联系方式至少一项、售卖能力结构化枚举校验） */
export class SupplierProfileUpdateDto {
  @ApiPropertyOptional({ description: '公开简称（大厅脱敏展示）', maxLength: 64 })
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: '简称不能为空白' })
  @MaxLength(64)
  shortName?: string

  // ===== 资质组（全选填）=====
  @ApiPropertyOptional({ description: '主体类型：corp 企业 / person 个人 / 空（未填）', enum: ['', 'corp', 'person'] })
  @IsOptional()
  @IsIn(['', 'corp', 'person'], { message: '主体类型取值非法' })
  subjectType?: string

  @ApiPropertyOptional({ description: '企业主体全称', maxLength: 128 })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  corpName?: string

  @ApiPropertyOptional({ description: '统一社会信用代码', maxLength: 64 })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  creditCode?: string

  @ApiPropertyOptional({ description: '营业执照图 URL', maxLength: 512 })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  licenseUrl?: string

  @ApiPropertyOptional({ description: '法人', maxLength: 64 })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  legalPerson?: string

  @ApiPropertyOptional({ description: '企业注册地', maxLength: 128 })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  corpRegion?: string

  @ApiPropertyOptional({ description: '个人姓名', maxLength: 64 })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  personName?: string

  @ApiPropertyOptional({ description: '个人身份证后四位', maxLength: 4 })
  @IsOptional()
  @IsString()
  @MaxLength(4)
  personIdLast4?: string

  @ApiPropertyOptional({ description: '营业执照到期时间（填了才提醒）' })
  @IsOptional()
  @IsDateString({}, { message: '营业执照到期时间格式非法' })
  licenseExpiresAt?: string

  // ===== 联系方式组（更新后至少一项）=====
  @ApiPropertyOptional({ description: '微信 / 企业微信', maxLength: 64 })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  contactWx?: string

  @ApiPropertyOptional({ description: '手机号', maxLength: 32 })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  contactPhone?: string

  @ApiPropertyOptional({ description: '邮箱', maxLength: 128 })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  contactEmail?: string

  @ApiPropertyOptional({ description: 'Telegram / 其他 IM', maxLength: 64 })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  contactTg?: string

  @ApiPropertyOptional({ description: '备用联系人', maxLength: 128 })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  contactBackup?: string

  // ===== 售卖能力组（结构化枚举）=====
  @ApiPropertyOptional({ description: '官 key 来源类型清单', enum: ['direct', 'cloud'], isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2, { message: '来源类型最多两项' })
  @IsIn([SUPPLIER_SOURCE_TYPE.DIRECT, SUPPLIER_SOURCE_TYPE.CLOUD], { each: true, message: '来源类型取值非法' })
  keySourceTypes?: string[]

  @ApiPropertyOptional({ description: '云厂商清单（azure/aws/gcp/aliyun/tencent/volc/baidu...）' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20, { message: '云厂商最多 20 项' })
  @IsString({ each: true, message: '云厂商取值非法' })
  cloudVendors?: string[]

  @ApiPropertyOptional({ description: '版本：cn 国内 / overseas 海外 / both 双版本', enum: Object.values(SUPPLIER_VERSION) })
  @IsOptional()
  @IsIn(Object.values(SUPPLIER_VERSION), { message: '版本取值非法' })
  versions?: string

  @ApiPropertyOptional({ description: '海外可用' })
  @IsOptional()
  @IsBoolean()
  overseasAvailable?: boolean

  @ApiPropertyOptional({ description: '能否直接提供 key（现货）' })
  @IsOptional()
  @IsBoolean()
  canSupplyKey?: boolean

  @ApiPropertyOptional({ description: '交付时效：instant/1h/sameday/1_3d/scheduled', enum: Object.values(SUPPLIER_LEAD_TIME) })
  @IsOptional()
  @IsIn(Object.values(SUPPLIER_LEAD_TIME), { message: '交付时效取值非法' })
  leadTime?: string

  @ApiPropertyOptional({ description: '是否支持对公' })
  @IsOptional()
  @IsBoolean()
  corpPay?: boolean

  @ApiPropertyOptional({ description: '开票：none/normal/special', enum: Object.values(SUPPLIER_INVOICE_TYPE) })
  @IsOptional()
  @IsIn(Object.values(SUPPLIER_INVOICE_TYPE), { message: '开票类型取值非法' })
  invoiceType?: string

  @ApiPropertyOptional({ description: '专票税率（千分比，开专票时必填）' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1000)
  invoiceRatePermille?: number

  @ApiPropertyOptional({ description: '结算方式：cash 现结 / prepay 预付 / credit 账期', enum: Object.values(SUPPLIER_SETTLE_MODE) })
  @IsOptional()
  @IsIn(Object.values(SUPPLIER_SETTLE_MODE), { message: '结算方式取值非法' })
  settleMode?: string

  @ApiPropertyOptional({ description: '预付比例（千分比，预付结算必填）' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  prepayPermille?: number

  @ApiPropertyOptional({ description: '预付金额门槛（分，预付结算必填）' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  prepayThresholdCents?: number

  @ApiPropertyOptional({ description: '账期天数（账期结算必填）' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  creditDays?: number

  @ApiPropertyOptional({ description: '起订量：最低月消耗（按原价计，分）' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  minMonthlyCents?: number
}

/** 运营供应商状态管控入参 */
export class SupplierSetStatusDto {
  @ApiProperty({ description: '动作：suspend 暂停 / resume 恢复 / blacklist 拉黑 / unblacklist 解除', enum: ['suspend', 'resume', 'blacklist', 'unblacklist'] })
  @IsIn(['suspend', 'resume', 'blacklist', 'unblacklist'], { message: '管控动作取值非法' })
  action!: 'suspend' | 'resume' | 'blacklist' | 'unblacklist'

  @ApiPropertyOptional({ description: '原因（暂停 / 拉黑建议填写，写入管理员备注）', maxLength: 255 })
  @IsOptional()
  @IsString()
  @MinLength(1, { message: '原因不能为空白' })
  @MaxLength(255)
  reason?: string
}

/** 供应商本人资料出参（全部自有信息可见；不含管理员内部备注） */
export interface SupplierProfileVo {
  id: string
  code: string
  shortName: string
  subjectType: string
  corpName: string
  creditCode: string
  licenseUrl: string
  legalPerson: string
  corpRegion: string
  personName: string
  personIdLast4: string
  licenseExpiresAt: Date | null
  contactWx: string
  contactPhone: string
  contactEmail: string
  contactTg: string
  contactBackup: string
  keySourceTypes: string[]
  cloudVendors: string[]
  versions: string
  overseasAvailable: boolean
  canSupplyKey: boolean
  leadTime: string
  corpPay: boolean
  invoiceType: string
  invoiceRatePermille: number | null
  settleMode: string
  prepayPermille: number | null
  prepayThresholdCents: number | null
  creditDays: number | null
  minMonthlyCents: number | null
  status: string
  createTime: Date
}

/** 供应商管理列表行（运营视角：含联系方式与管理员备注） */
export interface SupplierAdminVo {
  id: string
  memberId: string
  memberNickname: string | null
  code: string
  shortName: string
  subjectType: string
  corpName: string
  contactWx: string
  contactPhone: string
  contactEmail: string
  contactTg: string
  status: string
  adminNote: string
  createTime: Date
}
