/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 支付入口控制器：渠道回调（裸响应契约）/ 买家支付状态轮询 / mock 演练钩子（仅非生产注册——商城核心设计 §3.5）
 */
import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common'
import type { RawBodyRequest } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { ApiOperation, ApiTags } from '@nestjs/swagger'
import type { Request } from 'express'

import { PaymentService } from './payment.service'
import { OperateLog } from '../../common/decorators/operate-log.decorator'
import { Public } from '../../common/decorators/public.decorator'
import { SkipSignature } from '../../common/signature/decorators/skip-signature.decorator'
import { CurrentMember, type AuthMember } from '../member/auth/current-member.decorator'
import { MemberAuthGuard } from '../member/auth/member-auth.guard'
import { OrderService } from '../shop/order/order.service'
import { SHOP_PERMISSION_CODES } from '../shop/permissions'
import { RequirePermissions } from '../system/permissions'

@ApiTags('支付')
@Controller('pay')
export class PaymentController {
  constructor(
    private readonly paymentService: PaymentService,
    private readonly orderService: OrderService,
    private readonly configService: ConfigService,
  ) {}

  /** 渠道异步通知：免会员态免签名（渠道侧验签），裸响应（微信 JSON / 支付宝纯文本），先持久化处理结果再应答 */
  @ApiOperation({ summary: '渠道支付异步通知（裸响应契约）' })
  @Public()
  @SkipSignature()
  @Post('callback/:channel')
  async callback(
    @Param('channel') channel: string,
    @Req() request: RawBodyRequest<Request>,
  ): Promise<string> {
    const rawBody = request.rawBody?.toString('utf8') ?? ''
    const headers = { ...request.headers }
    const result = await this.paymentService.handleCallback(channel, rawBody, headers)
    return result.reply.body
  }

  /** 买家支付状态轮询（顺带触发一次查单推进，退避节流内跳过） */
  @ApiOperation({ summary: '支付状态轮询（本人订单；顺带触发查单，退避节流）' })
  @Public()
  @SkipSignature()
  @UseGuards(MemberAuthGuard)
  @Get('status/:orderNo')
  async payStatus(
    @CurrentMember() member: AuthMember,
    @Param('orderNo') orderNo: string,
  ): Promise<{ status: string, payDeadline: Date, paid: boolean }> {
    await this.paymentService.checkPayment(orderNo)
    return this.orderService.getPayState(member.id, orderNo)
  }

  /** 超时关单兜底手动触发（逐单先查后关，仅确认未付才释放；定时任务每小时自动执行） */
  @ApiOperation({ summary: '超时关单兜底手动触发（运营）' })
  @OperateLog('商城支付', '超时关单兜底')
  @RequirePermissions(SHOP_PERMISSION_CODES.ORDER_QUERY)
  @Post('orders/sweep')
  async sweep(): Promise<{ closed: string[] }> {
    return this.paymentService.sweepOnce()
  }

  // ===== mock 演练钩子（仅非生产注册：演练与自动化测试专用，生产不可达）=====

  @ApiOperation({ summary: '[mock] 模拟支付成功' })
  @Public()
  @SkipSignature()
  @Post('mock/settle')
  async mockSettle(@Body() dto: { orderNo: string }): Promise<{ ok: boolean }> {
    this.assertMockAllowed()
    await this.paymentService.mockSettle(dto.orderNo)
    return { ok: true }
  }

  @ApiOperation({ summary: '[mock] 演练注入：渠道结果不明' })
  @Public()
  @SkipSignature()
  @Post('mock/mark-unknown')
  mockMarkUnknown(@Body() dto: { orderNo: string }): { ok: boolean } {
    this.assertMockAllowed()
    this.paymentService.mockMarkUnknown(dto.orderNo)
    return { ok: true }
  }

  @ApiOperation({ summary: '[mock] 演练注入：渠道侧关单' })
  @Public()
  @SkipSignature()
  @Post('mock/mark-closed')
  mockMarkClosed(@Body() dto: { orderNo: string }): { ok: boolean } {
    this.assertMockAllowed()
    this.paymentService.mockMarkClosed(dto.orderNo)
    return { ok: true }
  }

  @ApiOperation({ summary: '[mock] 演练注入：已关闭交易收到迟到的成功通知' })
  @Public()
  @SkipSignature()
  @Post('mock/late-settle')
  async mockLateSettle(@Body() dto: { orderNo: string }): Promise<{ ok: boolean }> {
    this.assertMockAllowed()
    await this.paymentService.mockLateSettle(dto.orderNo)
    return { ok: true }
  }

  private assertMockAllowed(): void {
    if (this.configService.get<string>('env') === 'production') {
      throw new Error('模拟支付钩子仅限非生产环境')
    }
  }
}
