/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 商品域 DTO：供应商创建 / 修改入参、审核定价入参、门展与运营出参（商城核心设计 §2.2 / §3.1 / §3.3 / §3.4）
 */
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator'

/** 商品创建 / 修改入参（供应商侧；兑换字段修改受状态锁定） */
export class ProductSaveDto {
  @ApiProperty({ description: '名称', maxLength: 128 })
  @IsString()
  @IsNotEmpty({ message: '名称不能为空' })
  @MaxLength(128)
  title!: string

  @ApiPropertyOptional({ description: '摘要', maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  summary?: string

  @ApiProperty({ description: '分类', maxLength: 32 })
  @IsString()
  @IsNotEmpty({ message: '分类不能为空' })
  @MaxLength(32)
  category!: string

  @ApiProperty({ description: '兑换体系（同体系内卡密跨商品去重）', maxLength: 64 })
  @IsString()
  @IsNotEmpty({ message: '兑换体系不能为空' })
  @MaxLength(64)
  redemptionFamily!: string

  @ApiProperty({ description: '规格描述', maxLength: 128 })
  @IsString()
  @IsNotEmpty({ message: '规格不能为空' })
  @MaxLength(128)
  spec!: string

  @ApiPropertyOptional({ description: '适用地区说明', maxLength: 64 })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  region?: string

  @ApiProperty({ description: '兑换说明', maxLength: 2000 })
  @IsString()
  @IsNotEmpty({ message: '兑换说明不能为空' })
  @MaxLength(2000)
  usageNote!: string

  @ApiPropertyOptional({ description: '售后条件说明', maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  afterSaleNote?: string
}

/** 商品审核定价入参（运营） */
export class ProductReviewDto {
  @ApiProperty({ description: '审核结论：approved 通过并定价 / rejected 驳回', enum: ['approved', 'rejected'] })
  @IsIn(['approved', 'rejected'])
  decision!: 'approved' | 'rejected'

  @ApiPropertyOptional({ description: '零售价（分，通过时必填正整数）' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100_000_000)
  retailPrice?: number

  @ApiPropertyOptional({ description: '驳回原因（驳回必填）', maxLength: 255 })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string
}

/** 卡密状态计数（商品详情内联） */
export interface KeyCountVo {
  available: number
  reserved: number
  delivered: number
  disabled: number
}

/** 门展列表行 / 详情（公开，不含供货价与内部状态） */
export interface StoreProductVo {
  id: string
  title: string
  summary: string | null
  category: string
  spec: string
  region: string | null
  usageNote: string
  afterSaleNote: string | null
  retailPrice: number
  supplierName: string
  inStock: boolean
}

/** 供应商 / 运营视角商品行 */
export interface ManageProductVo {
  id: string
  supplierId: string
  supplierName: string | null
  title: string
  summary: string | null
  category: string
  redemptionFamily: string
  spec: string
  region: string | null
  usageNote: string
  afterSaleNote: string | null
  retailPrice: number | null
  supplyPrice: number | null
  status: string
  rejectReason: string | null
  reviewedAt: Date | null
  keyCount: KeyCountVo | null
  createTime: Date
}

/** 分页查询公共入参（运营 / 供应商共用） */
export class ProductPageParam {
  @ApiPropertyOptional({ description: '页码，默认 1' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageNo?: number

  @ApiPropertyOptional({ description: '页大小，默认 10' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageSize?: number

  @ApiPropertyOptional({ description: '关键字（名称匹配）' })
  @IsOptional()
  @IsString()
  keyword?: string
}

/** 通用 id 路由参数 */
export class IdParamDto {
  @ApiProperty({ description: 'id' })
  @IsUUID()
  id!: string
}
