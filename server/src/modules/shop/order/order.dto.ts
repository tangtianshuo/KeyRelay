/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 订单域 DTO：下单入参、买家与运营出参（商城核心设计 §3.2 / §3.4 / §4）
 */
import { ApiProperty } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator'

/** 下单入参（买家；会员身份从会话取得） */
export class CreateOrderDto {
  @ApiProperty({ description: '商品 id' })
  @IsUUID()
  productId!: string

  @ApiProperty({ description: '买家确认的价格（分；与服务端当前零售价不符即拒绝）' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100_000_000)
  expectedPrice!: number

  @ApiProperty({ description: '支付渠道（mock / wechat / alipay）' })
  @IsIn(['mock', 'wechat', 'alipay'])
  channel!: 'mock' | 'wechat' | 'alipay'

  @ApiProperty({ description: '买家请求标识（幂等防重复下单）', maxLength: 64 })
  @IsString()
  @IsNotEmpty({ message: '请求标识不能为空' })
  @MaxLength(64)
  requestNo!: string
}

/** 下单出参 */
export interface CreateOrderVo {
  orderNo: string
  unitPrice: number
  payDeadline: Date
  channel: string
  payUrl: string
}

/** 买家订单行 */
export interface MemberOrderVo {
  orderNo: string
  productId: string
  productTitle: string
  spec: string
  unitPrice: number
  status: string
  payDeadline: Date
  paidAt: Date | null
  canReveal: boolean
  createTime: Date
}

/** 取码出参（no-store 响应体；重复查看返回同一码） */
export interface RevealVo {
  orderNo: string
  key: string
  usageNote: string
  afterSaleNote: string | null
}

/** 运营订单行（含成本与支付核对） */
export interface AdminOrderVo {
  id: string
  orderNo: string
  memberId: string
  supplierName: string | null
  productTitle: string
  spec: string
  unitPrice: number
  supplyPrice: number
  status: string
  channel: string | null
  verifyStatus: string | null
  verifyNote: string | null
  payDeadline: Date
  paidAt: Date | null
  createTime: Date
}

/** 事件时间线行 */
export interface EventVo {
  action: string
  actorType: string
  detail: Record<string, unknown> | null
  createTime: Date
}
