/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 商城订单运营接口封装：分页 / 详情与事件时间线 / 支付异常列表（契约对齐 server 订单管理端接口——商城核心设计 §3.4）
 */
import type { PageParam, PageResult } from '@/api/http'
import { http } from '@/api/http'

/** 订单行（运营视角；金额一律整数分，时间为 ISO 字符串） */
export interface OrderVO {
  id: string
  /** 订单号（KR + 日期 + 随机，唯一） */
  orderNo: string
  /** 买家会员 id */
  memberId: string
  supplierName: string | null
  /** 商品名称快照（下架后订单仍完整可读） */
  productTitle: string
  /** 规格快照 */
  spec: string
  /** 成交价（分）= 下单时商品零售价快照 */
  unitPrice: number
  /** 成本快照（分）= 对应批次供货价 */
  supplyPrice: number
  /** 订单状态：pending_pay / paid / closed / refund_pending / refunded */
  status: string
  /** 支付渠道（mock / wechat / alipay；未创建支付单为 null） */
  channel: string | null
  /** 支付核对状态（pending / matched / mismatch / unknown；无支付单为 null） */
  verifyStatus: string | null
  /** 核对不符 / 异常原因说明 */
  verifyNote: string | null
  /** 支付截止（默认 15 分钟，超时进入关单流程） */
  payDeadline: string
  paidAt: string | null
  createTime: string
}

/** 事件时间线行（脱敏明细，不含卡密明文） */
export interface OrderEventVO {
  /** 动作（create / pay_matched / close_expired / reveal / refund_confirm 等） */
  action: string
  /** 操作者类型：member / supplier / operator / system / channel */
  actorType: string
  /** 脱敏明细（渠道报文摘要等） */
  detail: Record<string, unknown> | null
  createTime: string
}

/** 订单详情：完整字段 + 事件时间线 */
export interface OrderDetailVO {
  order: OrderVO
  events: OrderEventVO[]
}

/** 订单分页查询条件：关键字 = 订单号，状态过滤 */
export interface OrderPageParam extends Partial<PageParam> {
  keyword?: string
  status?: string
}

/** 订单分页（创建时间倒序，全状态） */
export async function getOrderPage(params: OrderPageParam): Promise<PageResult<OrderVO>> {
  const { data } = await http.get<PageResult<OrderVO>>('/shop/orders', { params })
  return data
}

/** 订单详情（含事件时间线） */
export async function getOrderDetail(id: string): Promise<OrderDetailVO> {
  const { data } = await http.get<OrderDetailVO>(`/shop/orders/${id}`)
  return data
}

/** 支付异常分页（核对不符 / 结果不明 / 长时间预留；仅分页参数） */
export async function getAnomalyPage(params: Partial<PageParam>): Promise<PageResult<OrderVO>> {
  const { data } = await http.get<PageResult<OrderVO>>('/shop/anomalies', { params })
  return data
}
