/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: Mock 支付渠道（仅非生产注册）：内存态模拟下单 / 查单 / 回调，支持三态切换——支撑 M2 交易演练（回调丢失、查单超时、确认关闭）与自动化测试
 */
import { Injectable } from '@nestjs/common'

import type {
  ChannelCallbackResult,
  ChannelCreateResult,
  ChannelQueryResult,
  PaymentProvider,
} from './payment-provider'

/** 内存渠道交易状态：paid 已付 / closed 已关未付 / unknown 结果不明（演练可显式置态） */
type MockTradeState = 'pending' | 'paid' | 'closed' | 'unknown'

/** Mock 交易记录 */
interface MockTrade {
  state: MockTradeState
  payable: number
  tradeNo: string | null
  paidAt: Date | null
}

@Injectable()
export class MockPaymentProvider implements PaymentProvider {
  readonly channel = 'mock'

  /** 内存交易表（进程态，重启即清——演练与测试专用，永不进生产） */
  private readonly trades = new Map<string, MockTrade>()
  private seq = 0

  /** 渠道下单：登记一笔 pending 交易，返回 mock 协议二维码串 */
  createOrder(input: { orderNo: string, payable: number }): Promise<ChannelCreateResult> {
    this.trades.set(input.orderNo, { state: 'pending', payable: input.payable, tradeNo: null, paidAt: null })
    return Promise.resolve({ payUrl: `mock://pay/${input.orderNo}`, channelOrderNo: input.orderNo })
  }

  /** 查单：按内存状态如实上报三态（unknown 由演练显式注入，模拟渠道超时 / 暂未查到） */
  queryOrder(payment: { channelOrderNo: string | null, payable?: number, expired?: boolean }): Promise<ChannelQueryResult> {
    const trade = payment.channelOrderNo ? this.trades.get(payment.channelOrderNo) : undefined
    if (!trade || trade.state === 'unknown') {
      return Promise.resolve({ paid: false, unknown: true, note: 'mock 渠道暂未查到交易' })
    }
    if (trade.state === 'closed') {
      return Promise.resolve({ paid: false, closedUnpaid: true, note: 'mock 渠道交易已关闭' })
    }
    if (trade.state === 'paid') {
      return Promise.resolve({
        paid: true,
        tradeNo: trade.tradeNo ?? undefined,
        channelOrderNo: payment.channelOrderNo ?? undefined,
        received: trade.payable,
        paidAt: trade.paidAt ?? new Date(),
      })
    }
    // pending：渠道侧还在等待支付
    return Promise.resolve({ paid: false, note: 'mock 渠道待支付' })
  }

  /** Mock 渠道关单：pending → closed（已付不可关——与真实渠道语义一致） */
  closeOrder(payment: { channelOrderNo: string | null }): Promise<void> {
    const trade = payment.channelOrderNo ? this.trades.get(payment.channelOrderNo) : undefined
    if (trade?.state === 'pending') {
      trade.state = 'closed'
    }
    return Promise.resolve()
  }

  /** 回调验签（mock 无签名，直接提取字段） */
  verifyCallback(rawBody: string): Promise<ChannelCallbackResult> {
    try {
      const payload = JSON.parse(rawBody) as { orderNo?: string, tradeNo?: string }
      if (!payload.orderNo) {
        return Promise.resolve({ channelOrderNo: '', invalid: true, note: 'mock 回调缺少订单号' })
      }
      const trade = this.trades.get(payload.orderNo)
      if (!trade) {
        return Promise.resolve({ channelOrderNo: payload.orderNo, invalid: true, note: 'mock 回调指向未知交易' })
      }
      trade.state = 'paid'
      trade.tradeNo = payload.tradeNo ?? `mock-${payload.orderNo}-${++this.seq}`
      trade.paidAt = new Date()
      return Promise.resolve({
        channelOrderNo: payload.orderNo,
        tradeNo: trade.tradeNo,
        received: trade.payable,
        paidAt: trade.paidAt,
      })
    }
    catch {
      return Promise.resolve({ channelOrderNo: '', invalid: true, note: 'mock 回调报文非法' })
    }
  }

  /** 裸应答契约（对齐微信 JSON 风格） */
  callbackReply(success: boolean): { body: string, contentType: string } {
    return { body: JSON.stringify({ code: success ? 'SUCCESS' : 'FAIL' }), contentType: 'application/json' }
  }

  // ===== 演练钩子（仅非生产注册，测试与 M2 交易演练专用）=====

  /** 模拟支付成功（mock-settle 端点调用）：pending → paid */
  settle(orderNo: string): boolean {
    const trade = this.trades.get(orderNo)
    if (trade?.state !== 'pending') {
      return false
    }
    trade.state = 'paid'
    // 流水号携带订单号（orderNo 全局唯一）——进程重启 seq 重置也不会与库中历史流水冲突
    trade.tradeNo = `mock-${orderNo}-${++this.seq}`
    trade.paidAt = new Date()
    return true
  }

  /** 演练注入：置为结果不明（模拟查单超时 / 暂未查到） */
  markUnknown(orderNo: string): boolean {
    const trade = this.trades.get(orderNo)
    if (!trade) {
      return false
    }
    trade.state = 'unknown'
    return true
  }

  /** 演练注入：渠道侧关单（模拟买家放弃支付后渠道关闭；pending / unknown 均可转入——暂未查到不等于交易未发生） */
  markClosed(orderNo: string): boolean {
    const trade = this.trades.get(orderNo)
    if (!trade || (trade.state !== 'pending' && trade.state !== 'unknown')) {
      return false
    }
    trade.state = 'closed'
    return true
  }

  /** @internal 演练注入：篡改交易应收金额（核对不符场景专用，仅测试内使用） */
  exposeTrade(orderNo: string): MockTrade | undefined {
    return this.trades.get(orderNo)
  }

  /** 迟到的成功回调（演练用）：已关闭交易收到成功通知——服务侧必须转人工，禁止重取原码 */
  settleAfterClose(orderNo: string): boolean {
    const trade = this.trades.get(orderNo)
    if (trade?.state !== 'closed') {
      return false
    }
    trade.state = 'paid'
    trade.tradeNo = `mock-late-${orderNo}-${++this.seq}`
    trade.paidAt = new Date()
    return true
  }
}
