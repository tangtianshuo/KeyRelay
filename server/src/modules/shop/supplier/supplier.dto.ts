/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 供应商域 DTO：入驻申请入参、审核入参、列表与详情出参（商城核心设计 §2.1 / §3.3 / §3.4）
 */
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator'

/** 入驻申请入参（会员会话身份，服务端反查供应商主体） */
export class SupplierApplyDto {
  @ApiProperty({ description: '展示名', maxLength: 64 })
  @IsString()
  @IsNotEmpty({ message: '展示名不能为空' })
  @MaxLength(64)
  displayName!: string

  @ApiPropertyOptional({ description: '联系说明（仅运营可见）', maxLength: 255 })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  contactNote?: string
}

/** 入驻审核入参 */
export class SupplierReviewDto {
  @ApiProperty({ description: '审核结论：approved 通过 / rejected 驳回 / disabled 停用', enum: ['approved', 'rejected', 'disabled'] })
  @IsIn(['approved', 'rejected', 'disabled'])
  decision!: 'approved' | 'rejected' | 'disabled'

  @ApiPropertyOptional({ description: '驳回 / 停用原因（驳回与停用必填）', maxLength: 255 })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string
}

/** 供应商出参（运营视角：含会员标识与联系说明） */
export interface SupplierAdminVo {
  id: string
  memberId: string
  memberNickname: string | null
  displayName: string
  contactNote: string | null
  status: string
  rejectReason: string | null
  reviewedAt: Date | null
  createTime: Date
}

/** 供应商自视角出参（不含运营内部信息） */
export interface SupplierSelfVo {
  id: string | null
  displayName: string | null
  status: string
  rejectReason: string | null
}
