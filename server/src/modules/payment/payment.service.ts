/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 支付服务：回调处理（先持久化再应答）/ 主动查单推进（退避节流）/ sweep 兜底（先查后关）/ mock 结算（商城核心设计 §4.3 / §4.4）
 */
import { Inject, Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { InjectRepository } from '@nestjs/typeorm'
import type { Repository } from 'typeorm'

import { PaymentErrorCode } from './error-codes'
import type { MockPaymentProvider } from './mock.provider'
import {
  PAYMENT_PROVIDER_REGISTRY,
  type ChannelCallbackResult,
  type PaymentProviderRegistry,
} from './payment-provider'
import { businessError } from '../../common/exceptions/business-error'
import { ShopEventEntity } from '../shop/entities/event.entity'
import { ShopPaymentEntity } from '../shop/entities/payment.entity'
import { ShopErrorCode } from '../shop/error-codes'
import { OrderService } from '../shop/order/order.service'

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name)

  constructor(
    private readonly configService: ConfigService,
    @Inject(PAYMENT_PROVIDER_REGISTRY)
    private readonly providerRegistry: PaymentProviderRegistry,
    private readonly orderService: OrderService,
    @InjectRepository(ShopPaymentEntity)
    private readonly paymentRepository: Repository<ShopPaymentEntity>,
    @InjectRepository(ShopEventEntity)
    private readonly eventRepository: Repository<ShopEventEntity>,
  ) {}

  /**
   * 渠道异步通知处理（先持久化处理结果再应答渠道——处理异常也不丢通知）：
   * 验签失败落事件并应答失败；有效通知走统一核对交付（重复通知幂等返回原结果）。
   */
  async handleCallback(channel: string, rawBody: string, headers: Record<string, unknown>): Promise<{ success: boolean, reply: { body: string, contentType: string } }> {
    const provider = this.providerRegistry.resolve(channel)
    const failReply = provider?.callbackReply(false) ?? { body: 'FAIL', contentType: 'text/plain' }
    if (!provider) {
      this.logger.warn(`未注册渠道的支付通知：${channel}`)
      return { success: false, reply: failReply }
    }
    let result: ChannelCallbackResult
    try {
      result = await provider.verifyCallback(rawBody, headers)
    }
    catch (err) {
      this.logger.error(`渠道通知验签异常：${channel}`, (err as Error)?.stack)
      return { success: false, reply: failReply }
    }
    if (result.invalid) {
      await this.recordEvent('callback_invalid', null, { channel, note: result.note ?? null })
      return { success: false, reply: failReply }
    }
    // 通知按渠道商户订单号定位支付单；未知订单号的事件单独落行供追查（§3.4 表格语义）
    const payment = await this.paymentRepository.findOne({ where: { channelOrderNo: result.channelOrderNo } })
    if (!payment) {
      await this.recordEvent('callback_unknown_order', null, {
        channel,
        channelOrderNo: result.channelOrderNo,
        tradeNo: result.tradeNo ?? null,
      })
      return { success: false, reply: failReply }
    }
    const order = await this.orderService.findOrderByNoById(payment.orderId)
    if (!order) {
      await this.recordEvent('callback_unknown_order', payment.id, {
        channel,
        channelOrderNo: result.channelOrderNo,
        note: '支付单存在但订单缺失',
      })
      return { success: false, reply: failReply }
    }
    // 统一核对交付（幂等：重复通知第二次条件更新 affected=0 直接返回原结果）
    await this.orderService.verifyAndDeliver(order, payment, {
      paid: true,
      tradeNo: result.tradeNo,
      channelOrderNo: result.channelOrderNo,
      received: result.received,
      paidAt: result.paidAt,
      note: result.note,
    })
    return { success: true, reply: provider.callbackReply(true) }
  }

  /**
   * 主动查单推进（买家轮询端点顺带触发；退避节流——nextCheckAt 未到直接跳过）：
   * paid → 核对交付；unknown → 标记并安排退避；closedUnpaid 不自动关单（关单仅走超时确认链路）。
   */
  async checkPayment(orderNo: string): Promise<void> {
    const order = await this.orderService.findOrderByNo(orderNo)
    if (!order) {
      throw businessError(ShopErrorCode.ORDER_NOT_EXISTS.message, {
        code: ShopErrorCode.ORDER_NOT_EXISTS,
      })
    }
    const payment = await this.paymentRepository.findOne({ where: { orderId: order.id } })
    if (!payment || payment.verifyStatus === 'matched') {
      return
    }
    // 节流：上次查单安排的退避窗口未到则跳过（回调驱动的交付不受此限制）
    if (payment.nextCheckAt && payment.nextCheckAt.getTime() > Date.now()) {
      return
    }
    await this.queryAndAdvance(order, payment)
  }

  /** sweep 兜底：超时订单逐单先查后关（每小时定时任务与手动触发共用） */
  async sweepOnce(): Promise<{ closed: string[] }> {
    const closed = await this.orderService.closeExpiredOrders()
    return { closed }
  }

  /** mock 结算（仅非生产；演练与自动化测试专用）：渠道侧置已付 → 强制查单走统一核对交付 */
  async mockSettle(orderNo: string): Promise<void> {
    const provider = this.mockProviderOrThrow()
    provider.settle(orderNo)
    await this.forceCheck(orderNo)
  }

  /** 演练钩子：置渠道结果不明（查单超时模拟） */
  mockMarkUnknown(orderNo: string): void {
    this.mockProviderOrThrow().markUnknown(orderNo)
  }

  /** 演练钩子：渠道侧关单 */
  mockMarkClosed(orderNo: string): void {
    this.mockProviderOrThrow().markClosed(orderNo)
  }

  /** 演练钩子：已关闭交易收到迟到的成功通知——统一核对链路必须转人工（late_payment 事件），不重取原码 */
  async mockLateSettle(orderNo: string): Promise<void> {
    const provider = this.mockProviderOrThrow()
    provider.settleAfterClose(orderNo)
    await this.forceCheck(orderNo)
  }

  // ===== 私有 =====

  private mockProviderOrThrow(): MockPaymentProvider {
    const provider = this.providerRegistry.resolve('mock')
    if (!provider) {
      throw businessError(PaymentErrorCode.PAY_MOCK_FORBIDDEN.message, {
        code: PaymentErrorCode.PAY_MOCK_FORBIDDEN,
      })
    }
    return provider as MockPaymentProvider
  }

  /** 查单并推进状态（paid 交付 / unknown 退避；closedUnpaid 留给关单链路） */
  private async queryAndAdvance(order: NonNullable<Awaited<ReturnType<OrderService['findOrderByNo']>>>, payment: ShopPaymentEntity): Promise<void> {
    const provider = this.providerRegistry.resolve(payment.channel)
    if (!provider) {
      return
    }
    const result = await provider.queryOrder({ channelOrderNo: payment.channelOrderNo, payable: payment.payable })
    if (result.paid) {
      await this.orderService.verifyAndDeliver(order, payment, result)
      return
    }
    if (result.unknown) {
      await this.orderService.markVerifyUnknown(payment, result.note ?? '渠道结果不明')
    }
  }

  /** 绕过节流的强制查单（mock 演练链路用） */
  private async forceCheck(orderNo: string): Promise<void> {
    const order = await this.orderService.findOrderByNo(orderNo)
    if (!order) {
      throw businessError(ShopErrorCode.ORDER_NOT_EXISTS.message, {
        code: ShopErrorCode.ORDER_NOT_EXISTS,
      })
    }
    const payment = await this.paymentRepository.findOne({ where: { orderId: order.id } })
    if (!payment) {
      return
    }
    await this.queryAndAdvance(order, payment)
  }

  private async recordEvent(action: string, paymentId: string | null, detail: Record<string, unknown>): Promise<void> {
    await this.eventRepository.insert({
      bizType: 'payment',
      bizId: paymentId,
      actorType: 'channel',
      actorId: null,
      action,
      detail,
    } as never)
  }
}
