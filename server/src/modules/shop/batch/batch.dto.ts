/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 批次导入 DTO：导入入参（卡密明文数组一次性入参，随请求体传输不落日志）与统计出参（商城核心设计 §2.3 / §3.3）
 */
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { ArrayMaxSize, IsArray, IsInt, IsNotEmpty, IsOptional, IsString, Max, Min } from 'class-validator'

/** 卡密导入入参 */
export class BatchImportDto {
  @ApiProperty({ description: '卡密明文数组（每行一枚，发行方大小写规则原样保留）', type: [String] })
  @IsArray()
  @ArrayMaxSize(5000, { message: '单批次最多 5000 行，更大批量请分多次导入' })
  @IsString({ each: true })
  keys!: string[]

  @ApiProperty({ description: '本批供货价（分）' })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  supplyPrice!: number

  @ApiPropertyOptional({ description: '批次有效期（ISO 8601，可空 = 长期）' })
  @IsOptional()
  @IsString()
  expiresAt?: string

  @ApiProperty({ description: '批次请求号（幂等：同号重复提交返回原批次结果）', maxLength: 64 })
  @IsString()
  @IsNotEmpty({ message: '批次请求号不能为空' })
  requestNo!: string
}

/** 批次出参（统计口径，不含卡密原文） */
export interface BatchVo {
  id: string
  productId: string
  supplyPrice: number
  expiresAt: string | null
  requestNo: string
  total: number
  success: number
  duplicate: number
  invalid: number
  failedLines: { line: number, reason: string }[]
  createTime: Date
}
