/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 售后工单 DTO：买家开单入参 / 出参、运营退款登记入参（商城核心设计 §2.7 / §3.2 / §3.4）
 */
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator'

/** 工单提交入参（买家） */
export class CreateCaseDto {
  @ApiProperty({ description: '问题类型：invalid 码无效 / not_received 未收到 / other 其他', enum: ['invalid', 'not_received', 'other'] })
  @IsIn(['invalid', 'not_received', 'other'])
  issueType!: 'invalid' | 'not_received' | 'other'

  @ApiProperty({ description: '问题描述', maxLength: 1000 })
  @IsString()
  @IsNotEmpty({ message: '问题描述不能为空' })
  @MaxLength(1000)
  description!: string
}

/** 退款登记入参（运营；人工在渠道后台退款后凭据登记） */
export class CaseRefundDto {
  @ApiProperty({ description: '渠道退款凭据号', maxLength: 64 })
  @IsString()
  @IsNotEmpty({ message: '退款凭据号不能为空' })
  @MaxLength(64)
  refundChannelNo!: string

  @ApiPropertyOptional({ description: '处理备注', maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string
}

/** 工单驳回入参（运营；驳回必填原因） */
export class CaseRejectDto {
  @ApiProperty({ description: '驳回原因', maxLength: 500 })
  @IsString()
  @IsNotEmpty({ message: '驳回原因不能为空' })
  @MaxLength(500)
  note!: string
}

/** 买家工单行 */
export interface MemberCaseVo {
  id: string
  orderNo: string
  issueType: string
  description: string
  status: string
  decisionNote: string | null
  handledAt: Date | null
  createTime: Date
}
