/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 支付渠道适配层契约：渠道协议实现与商城交付解耦（渠道只答「查单结果」，交付由 shop 订单服务负责——商城核心设计 §1 / §4）
 */

/** 渠道查单结果四态（规划 §4：布尔已付不够用——须区分确定关闭与结果不明） */
export interface ChannelQueryResult {
  /** 渠道侧已支付（含金额与流水号，核对由 payment 服务执行） */
  paid: boolean
  /** 渠道侧确定已关闭且未支付（唯一允许关单释放的情形） */
  closedUnpaid?: boolean
  /** 渠道结果不明（超时 / 暂未查到 / 报文缺失）——不得据此关单 */
  unknown?: boolean
  /** 渠道流水号（已支付时回填，唯一交易号核对字段） */
  tradeNo?: string
  /** 渠道商户订单号（回显核对） */
  channelOrderNo?: string
  /** 实收金额（分） */
  received?: number
  /** 渠道侧支付完成时间 */
  paidAt?: Date
  /** 结果摘要（脱敏，供事件留痕） */
  note?: string
}

/** 渠道下单出参：返回给前端的支付发起参数（mock 为二维码串占位；微信为 code_url；支付宝为二维码串） */
export interface ChannelCreateResult {
  /** 支付入口（扫码地址 / 支付链接） */
  payUrl: string
  /** 渠道商户订单号（我方单号透传，回显核对用） */
  channelOrderNo?: string
}

/** 渠道异步通知验签结果 */
export interface ChannelCallbackResult {
  /** 通知指向的渠道商户订单号 */
  channelOrderNo: string
  /** 渠道流水号 */
  tradeNo?: string
  /** 实收金额（分） */
  received?: number
  /** 支付完成时间 */
  paidAt?: Date
  /** 验签失败 / 报文非法（应答渠道失败，不落核对） */
  invalid?: boolean
  note?: string
}

/**
 * 支付渠道适配器：渠道协议的唯一实现点（下单 / 查单 / 关单 / 回调验签）。
 * 商城订单服务只消费该接口，不感知渠道细节；超时与金额核对在 payment 服务统一执行。
 */
export interface PaymentProvider {
  /** 渠道标识（payment.channel 字段取值） */
  readonly channel: string

  /** 渠道下单（预下单，返回支付入口；渠道配置缺失应抛业务错误而非静默降级） */
  createOrder(input: { orderNo: string, payable: number, notifyUrl?: string }): Promise<ChannelCreateResult>

  /**
   * 主动查单：核对三态（paid / closedUnpaid / unknown）由渠道实现如实上报。
   * expired = 订单本地支付截止已过——渠道「查无此交易」时据此判定确定未付（关单确定性来源），否则只能记 unknown
   */
  queryOrder(payment: { channelOrderNo: string | null, payable: number, expired?: boolean }): Promise<ChannelQueryResult>

  /** 主动关单（渠道侧撤销未支付交易；不支持时实现为空操作） */
  closeOrder(payment: { channelOrderNo: string | null }): Promise<void>

  /** 异步通知验签与字段提取（验签失败返回 invalid，不落任何核对结果） */
  verifyCallback(rawBody: string, headers: Record<string, unknown>): Promise<ChannelCallbackResult>

  /** 渠道侧应答报文（裸响应：微信 JSON、支付宝纯文本） */
  callbackReply(success: boolean): { body: string, contentType: string }
}

/** 渠道注册表：按渠道标识解析适配器（启动期装配，未注册渠道回调直接拒绝） */
export class PaymentProviderRegistry {
  private readonly providers = new Map<string, PaymentProvider>()

  register(provider: PaymentProvider): void {
    if (this.providers.has(provider.channel)) {
      throw new Error(`支付渠道 ${provider.channel} 重复注册`)
    }
    this.providers.set(provider.channel, provider)
  }

  resolve(channel: string): PaymentProvider | null {
    return this.providers.get(channel) ?? null
  }

  list(): string[] {
    return [...this.providers.keys()]
  }
}

/** 注册表注入 token（支付模块装配期按配置注册渠道实现） */
export const PAYMENT_PROVIDER_REGISTRY = Symbol('PAYMENT_PROVIDER_REGISTRY')
