/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 支付宝当面付渠道适配器（M3）：官方 alipay-sdk 封装——alipay.trade.precreate 预下单 /
 * alipay.trade.query 查单 / checkNotifySignV2 异步通知验签；金额元字符串 ↔ 分换算集中在适配器内；
 * 商城核对契约映射：trade_status → paid / closedUnpaid / unknown 三态
 */
import { Logger } from '@nestjs/common'
import { AlipaySdk } from 'alipay-sdk'
import { readFileSync } from 'node:fs'

import type { AlipayChannelConfig } from './pay-config'
import type {
  ChannelCallbackResult,
  ChannelCreateResult,
  ChannelQueryResult,
  PaymentProvider,
} from './payment-provider'

/** 元字符串 → 分（Math.round 消浮点误差；渠道金额两位小数，换算无损） */
export function yuanToFen(yuan: string): number {
  return Math.round(Number(yuan) * 100)
}

/**
 * 支付宝查单响应 → 商城三态（抽纯函数供单测）：
 * TRADE_SUCCESS / TRADE_FINISHED 已付；TRADE_CLOSED 确定关闭未付；
 * 交易不存在（code 40004）且本地支付截止已过 = 确认未付；WAIT_BUYER_PAY 保持等待。
 */
export function parseAlipayQueryResult(raw: Record<string, unknown>, localExpired: boolean): ChannelQueryResult {
  if (raw.code === '40004') {
    // 渠道侧无此交易（未产生过支付行为）
    if (localExpired) {
      return { paid: false, closedUnpaid: true, note: '支付宝查无此交易且本地支付截止已过，确认未付' }
    }
    return { paid: false, unknown: true, note: '支付宝暂未查到交易' }
  }
  if (raw.code !== '10000') {
    return { paid: false, unknown: true, note: `支付宝查单失败：${typeof raw.code === 'string' ? raw.code : '?'}` }
  }
  const tradeStatus = typeof raw.trade_status === 'string' ? raw.trade_status : 'UNKNOWN'
  const paid = tradeStatus === 'TRADE_SUCCESS' || tradeStatus === 'TRADE_FINISHED'
  if (tradeStatus === 'TRADE_CLOSED') {
    return { paid: false, closedUnpaid: true, note: '支付宝交易已关闭' }
  }
  return {
    paid,
    tradeNo: paid && typeof raw.trade_no === 'string' ? raw.trade_no : undefined,
    channelOrderNo: typeof raw.out_trade_no === 'string' ? raw.out_trade_no : undefined,
    received: paid && typeof raw.total_amount === 'string' ? yuanToFen(raw.total_amount) : undefined,
    paidAt: paid ? new Date() : undefined,
    note: tradeStatus,
  }
}

/** 支付宝异步通知报文映射（验签通过后调用；缺订单号返回 null；note 为渠道状态摘要） */
export function mapAlipayNotification(body: Record<string, unknown>): { orderNo: string, tradeNo?: string, received?: number, note?: string } | null {
  const orderNo = typeof body.out_trade_no === 'string' ? body.out_trade_no : ''
  if (!orderNo) {
    return null
  }
  const tradeStatus = typeof body.trade_status === 'string' ? body.trade_status : 'UNKNOWN'
  const paid = tradeStatus === 'TRADE_SUCCESS' || tradeStatus === 'TRADE_FINISHED'
  if (!paid) {
    return { orderNo, note: tradeStatus }
  }
  return {
    orderNo,
    tradeNo: typeof body.trade_no === 'string' ? body.trade_no : undefined,
    received: typeof body.total_amount === 'string' ? yuanToFen(body.total_amount) : undefined,
  }
}

export class AlipayProvider implements PaymentProvider {
  private readonly logger = new Logger(AlipayProvider.name)
  private readonly sdk: AlipaySdk
  readonly channel = 'alipay'

  constructor(config: AlipayChannelConfig) {
    this.sdk = new AlipaySdk({
      appId: config.appId,
      privateKey: readFileSync(config.privateKeyPath, 'utf-8'),
      // 支付宝公钥：响应验签与异步通知验签
      alipayPublicKey: readFileSync(config.publicKeyPath, 'utf-8'),
      gateway: config.gateway,
      // 保持渠道原生 snake_case 字段（qr_code / trade_status / total_amount）
      camelcase: false,
    })
  }

  /** 当面付预下单：返回 qr_code 扫码地址 */
  async createOrder(input: { orderNo: string, payable: number, notifyUrl?: string }): Promise<ChannelCreateResult> {
    const result = await this.sdk.exec('alipay.trade.precreate', {
      bizContent: {
        out_trade_no: input.orderNo,
        // 渠道金额为元字符串（两位小数）
        total_amount: (input.payable / 100).toFixed(2),
        subject: 'KeyRelay 订单支付',
        // 渠道二维码有效期略长于本地 15 分钟支付截止
        timeout_express: '16m',
      },
      // notifyUrl 为网关公共参数；未配置不传（回落渠道控制台默认）
      ...(input.notifyUrl ? { notifyUrl: input.notifyUrl } : {}),
    })
    if (result?.code !== '10000' || typeof result.qr_code !== 'string' || !result.qr_code) {
      throw new Error(`支付宝当面付预下单失败：${JSON.stringify(result)}`)
    }
    return { payUrl: result.qr_code, channelOrderNo: input.orderNo }
  }

  /** 查单：trade_status 三态映射（交易不存在 + 本地超时 = 确认未付） */
  async queryOrder(payment: { channelOrderNo: string | null, expired?: boolean }): Promise<ChannelQueryResult> {
    if (!payment.channelOrderNo) {
      return { paid: false, unknown: true, note: '无渠道商户订单号，无法查单' }
    }
    try {
      const raw = await this.sdk.exec('alipay.trade.query', {
        bizContent: { out_trade_no: payment.channelOrderNo },
      })
      return parseAlipayQueryResult(raw, payment.expired ?? false)
    }
    catch (err) {
      this.logger.warn(`支付宝查单异常：${(err as Error)?.message ?? err}`)
      return { paid: false, unknown: true, note: '支付宝查单异常' }
    }
  }

  /** 渠道侧关单：当面付随 timeout_express 自动失效，无需显式关闭（无强制关单语义） */
  closeOrder(_payment: { channelOrderNo: string | null }): Promise<void> {
    void _payment
    return Promise.resolve()
  }

  /**
   * 异步通知验签与解析：form-urlencoded 表单体 → checkNotifySignV2 验签 → 标准化结果；
   * 验签失败 / 报文异常返回 invalid
   */
  verifyCallback(rawBody: string): Promise<ChannelCallbackResult> {
    const body: Record<string, string> = {}
    for (const [key, value] of new URLSearchParams(rawBody)) {
      body[key] = value
    }
    // checkNotifySignV2 为同步验签（SDK V2 接口）
    if (!this.sdk.checkNotifySignV2(body)) {
      this.logger.warn('支付宝异步通知验签失败')
      return Promise.resolve({ channelOrderNo: '', invalid: true, note: '验签失败' })
    }
    const notification = mapAlipayNotification(body)
    if (!notification) {
      this.logger.warn('支付宝通知报文缺少 out_trade_no')
      return Promise.resolve({ channelOrderNo: '', invalid: true, note: '缺少订单号' })
    }
    if (!notification.tradeNo) {
      // 非成功态通知（如 TRADE_CLOSED）：按无效处理（关单走查单链路，通知不做关单依据）
      return Promise.resolve({ channelOrderNo: '', invalid: true, note: `非成功态通知 ${body.trade_status ?? ''}` })
    }
    return Promise.resolve({
      channelOrderNo: notification.orderNo,
      tradeNo: notification.tradeNo,
      received: notification.received,
    })
  }

  /** 裸应答契约（纯文本 success / failure） */
  callbackReply(success: boolean): { body: string, contentType: string } {
    return { body: success ? 'success' : 'failure', contentType: 'text/plain' }
  }
}
