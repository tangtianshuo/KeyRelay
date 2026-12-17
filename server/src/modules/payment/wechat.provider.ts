/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 微信支付 Native 渠道适配器（M3）：SDK wechatpay-node-v3 封装——预下单 / 查单 / 关单 + 回调验签解密；
 * 验签凭据双模：公钥模式注入 SDK 证书表（子类合法访问 protected static），平台证书模式由 SDK 自动拉取；
 * 商城核对契约映射：trade_state → paid / closedUnpaid / unknown 三态（交易不存在 + 本地已超时 = 确认未付关闭）
 */
import { Logger } from '@nestjs/common'
import { createPrivateKey, createPublicKey } from 'node:crypto'
import { readFileSync } from 'node:fs'
import Pay from 'wechatpay-node-v3'

import { isWechatPublicKeyMode, type WechatPayChannelConfig } from './pay-config'
import type {
  ChannelCallbackResult,
  ChannelCreateResult,
  ChannelQueryResult,
  PaymentProvider,
} from './payment-provider'

/** SDK Native 下单参数类型（export = 模块无具名导出，经方法签名提取） */
type WechatNativeParams = Parameters<Pay['transactions_native']>[0]

/** 暴露静态证书表注入能力的 SDK 子类（protected static 经子类合法访问）：公钥模式注入后不再自动拉取 */
class WxPayWithInject extends Pay {
  injectVerifyKey(serial: string, publicKeyPem: string): void {
    // SDK 内部 certificates 为「serial → PEM 字符串」的普通对象（verifySign 按 Wechatpay-Serial 头取用）
    WxPayWithInject.certificates[serial] = publicKeyPem
  }
}

/** 微信查单 / 回调解密后的业务字段 */
interface WechatTradeFields {
  out_trade_no?: string
  transaction_id?: string
  trade_state?: string
  amount?: { total?: number }
}

/**
 * 微信 trade_state → 商城三态映射（抽纯函数供单测）：
 * SUCCESS 已付；CLOSED / REVOKED 确定关闭未付；交易不存在（ORDERNOTEXIST）且本地支付截止已过 = 确认未付；
 * 其余（NOTPAY / USERPAYING / PAYERROR）保持等待不关单。
 */
export function mapWechatTradeState(tradeState: string, localExpired: boolean): ChannelQueryResult {
  if (tradeState === 'SUCCESS') {
    return { paid: true, channelOrderNo: undefined }
  }
  if (tradeState === 'CLOSED' || tradeState === 'REVOKED') {
    return { paid: false, closedUnpaid: true, note: `微信交易状态 ${tradeState}` }
  }
  if (tradeState === 'ORDERNOTEXIST' && localExpired) {
    return { paid: false, closedUnpaid: true, note: '微信查无此交易且本地支付截止已过，确认未付' }
  }
  return { paid: false, note: `微信交易状态 ${tradeState || 'UNKNOWN'}` }
}

/** 微信查单响应 → 商城核对结果（缺 trade_state 抛错由调用方记为结果不明） */
export function parseWechatQueryResult(data: unknown, localExpired: boolean): ChannelQueryResult {
  const raw = (data ?? {}) as WechatTradeFields & Record<string, unknown>
  const tradeState = raw.trade_state
  if (!tradeState) {
    throw new Error(`微信查单未返回 trade_state：${JSON.stringify(raw)}`)
  }
  const base = mapWechatTradeState(tradeState, localExpired)
  return {
    ...base,
    tradeNo: base.paid ? raw.transaction_id : undefined,
    channelOrderNo: raw.out_trade_no,
    received: base.paid ? raw.amount?.total : undefined,
  }
}

export class WechatPayProvider implements PaymentProvider {
  private readonly logger = new Logger(WechatPayProvider.name)
  private readonly wxpay: WxPayWithInject
  readonly channel = 'wechat'

  constructor(private readonly config: WechatPayChannelConfig) {
    const privateKeyPem = readFileSync(config.privateKeyPath)
    this.wxpay = new WxPayWithInject({
      appid: config.appId,
      mchid: config.mchId,
      serial_no: config.certSerial,
      // 商户 API 证书公钥由私钥推导（apiclient_cert.pem 与 apiclient_key.pem 公钥部分一致，SPKI 等价）
      publicKey: Buffer.from(
        createPublicKey(createPrivateKey(privateKeyPem)).export({ type: 'spki', format: 'pem' }) as string,
        'utf-8',
      ),
      privateKey: privateKeyPem,
      // APIv3 密钥：回调解密与验签时平台证书自动拉取兜底
      key: config.apiv3Key,
    })
    if (isWechatPublicKeyMode(config)) {
      this.wxpay.injectVerifyKey(config.publicKeySerial, readFileSync(config.publicKeyPath, 'utf-8'))
      this.logger.log('微信回调验签：公钥模式（注入微信支付公钥）')
    }
    else {
      this.logger.log('微信回调验签：平台证书模式（首次验签时自动拉取平台证书）')
    }
  }

  /** Native 预下单：返回 code_url 扫码地址；notify_url 未配置不传（回落商户平台默认） */
  async createOrder(input: { orderNo: string, payable: number, notifyUrl?: string }): Promise<ChannelCreateResult> {
    const result = await this.wxpay.transactions_native({
      description: 'KeyRelay 订单支付',
      out_trade_no: input.orderNo,
      // 渠道二维码过期与本地 15 分钟支付截止对齐；RFC3339 格式
      time_expire: new Date(Date.now() + 16 * 60 * 1000).toISOString(),
      ...(input.notifyUrl ? { notify_url: input.notifyUrl } : {}),
      amount: { total: input.payable },
    } as WechatNativeParams)
    const data: unknown = result?.data
    const codeUrl = (data as { code_url?: unknown } | null | undefined)?.code_url
    if (typeof codeUrl !== 'string' || !codeUrl) {
      throw new Error(`微信 Native 预下单失败：${JSON.stringify(result)}`)
    }
    return { payUrl: codeUrl, channelOrderNo: input.orderNo }
  }

  /** 查单：SDK 统一 { status, data } 包装；trade_state 三态映射（交易不存在 + 本地超时 = 确认未付） */
  async queryOrder(payment: { channelOrderNo: string | null, expired?: boolean }): Promise<ChannelQueryResult> {
    if (!payment.channelOrderNo) {
      return { paid: false, unknown: true, note: '无渠道商户订单号，无法查单' }
    }
    try {
      const result = await this.wxpay.query({ out_trade_no: payment.channelOrderNo })
      return parseWechatQueryResult(result?.data, payment.expired ?? false)
    }
    catch (err) {
      // 查单异常（网络 / 报文）一律结果不明，不得据此关单
      this.logger.warn(`微信查单异常：${(err as Error)?.message ?? err}`)
      return { paid: false, unknown: true, note: '微信查单异常' }
    }
  }

  /** 渠道侧关单（幂等，重复关不报错） */
  async closeOrder(payment: { channelOrderNo: string | null }): Promise<void> {
    if (!payment.channelOrderNo) {
      return
    }
    try {
      await this.wxpay.close(payment.channelOrderNo)
    }
    catch (err) {
      // 关单失败不阻断本地关单（渠道单随 time_expire 自动失效）
      this.logger.warn(`微信关单失败（渠道单将随有效期自动失效）：${(err as Error)?.message ?? err}`)
    }
  }

  /**
   * 回调验签与解析：四头齐取 → verifySign（rawBody 原始字节）→ decipher_gcm 解密业务报文 →
   * 标准化结果；验签 / 解密 / 报文异常一律返回 invalid（调用方按失败应答并留事件）
   */
  async verifyCallback(rawBody: string, headers: Record<string, unknown>): Promise<ChannelCallbackResult> {
    const readHeader = (name: string): string | null => {
      const value = headers[name]
      return typeof value === 'string' && value !== '' ? value : null
    }
    const timestamp = readHeader('wechatpay-timestamp')
    const nonce = readHeader('wechatpay-nonce')
    const serial = readHeader('wechatpay-serial')
    const signature = readHeader('wechatpay-signature')
    if (!timestamp || !nonce || !serial || !signature) {
      this.logger.warn('微信回调缺少 Wechatpay-* 验签头')
      return { channelOrderNo: '', invalid: true, note: '缺少验签头' }
    }
    let verified = false
    try {
      verified = await this.wxpay.verifySign({ timestamp, nonce, body: rawBody, serial, signature, apiSecret: this.config.apiv3Key })
    }
    catch (error) {
      this.logger.warn(`微信回调验签异常：${error instanceof Error ? error.message : String(error)}`)
      return { channelOrderNo: '', invalid: true, note: '验签异常' }
    }
    if (!verified) {
      this.logger.warn('微信回调验签失败（签名不匹配）')
      return { channelOrderNo: '', invalid: true, note: '验签失败' }
    }

    let notification: WechatTradeFields | null = null
    try {
      const envelope = JSON.parse(rawBody) as { resource?: { ciphertext?: string, associated_data?: string, nonce?: string } }
      const resource = envelope.resource
      if (!resource?.ciphertext || !resource.associated_data || !resource.nonce) {
        throw new Error('回调报文缺少 resource 密文段')
      }
      notification = this.wxpay.decipher_gcm<WechatTradeFields>(
        resource.ciphertext,
        resource.associated_data,
        resource.nonce,
        this.config.apiv3Key,
      )
    }
    catch (error) {
      this.logger.warn(`微信回调解密 / 解析失败：${error instanceof Error ? error.message : String(error)}`)
      return { channelOrderNo: '', invalid: true, note: '解密失败' }
    }
    const orderNo = notification.out_trade_no
    if (!orderNo) {
      this.logger.warn('微信回调报文缺少 out_trade_no')
      return { channelOrderNo: '', invalid: true, note: '缺少订单号' }
    }
    return {
      channelOrderNo: orderNo,
      tradeNo: notification.transaction_id,
      received: notification.amount?.total,
      note: notification.trade_state,
    }
  }

  /** 裸应答契约（v3：JSON SUCCESS / FAIL） */
  callbackReply(success: boolean): { body: string, contentType: string } {
    return { body: JSON.stringify({ code: success ? 'SUCCESS' : 'FAIL' }), contentType: 'application/json' }
  }
}
