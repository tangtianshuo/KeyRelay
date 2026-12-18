/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 商城门展与买家接口：在售目录 / 详情、下单 / 我的订单 / 取码（no-store）/ 售后工单、
 * 支付状态轮询与 mock 演练钩子（会员接口经 http 客户端自动携带令牌——商城核心设计 §3.1 / §3.2 / §3.5）
 */
import { request } from './http'

/** 门展商品行 / 详情（公开，不含供货价与内部状态；inStock 为布尔库存提示，不暴露精确数量） */
export interface StoreProductVo {
  id: string
  title: string
  summary: string | null
  category: string
  spec: string
  region: string | null
  usageNote: string
  afterSaleNote: string | null
  retailPrice: number
  supplierName: string
  inStock: boolean
}

/** 门展分页结果 */
export interface StoreProductPage {
  list: StoreProductVo[]
  total: number
}

/** 下单入参（expectedPrice 为买家确认价（分），与服务端现价不符即拒绝） */
export interface CreateOrderPayload {
  productId: string
  expectedPrice: number
  channel: 'mock' | 'wechat' | 'alipay'
  requestNo: string
}

/** 下单出参（同 requestNo 幂等返回原单时 payUrl 为空，端上以轮询接口续付；时间字段为 ISO 字符串） */
export interface CreateOrderVo {
  orderNo: string
  unitPrice: number
  payDeadline: string
  channel: string
  payUrl: string
}

/** 买家订单行（商品字段为下单快照，下架后仍完整可读） */
export interface MemberOrderVo {
  orderNo: string
  productId: string
  productTitle: string
  spec: string
  unitPrice: number
  status: string
  payDeadline: string
  paidAt: string | null
  canReveal: boolean
  createTime: string
}

/** 订单分页结果 */
export interface OrderPage {
  list: MemberOrderVo[]
  total: number
}

/** 取码出参（响应 no-store；明文仅在内存态展示，绝不落盘 / 进日志 / 进路由） */
export interface RevealVo {
  orderNo: string
  key: string
  usageNote: string
  afterSaleNote: string | null
}

/** 售后工单提交入参 */
export interface CreateCasePayload {
  issueType: 'invalid' | 'not_received' | 'other'
  description: string
}

/** 买家工单行 */
export interface MemberCaseVo {
  id: string
  orderNo: string
  issueType: string
  description: string
  status: string
  decisionNote: string | null
  handledAt: string | null
  createTime: string
}

/** 工单分页结果 */
export interface CasePage {
  list: MemberCaseVo[]
  total: number
}

/** 支付状态轮询出参（服务端顺带触发一次查单推进） */
export interface PayStateVo {
  status: string
  payDeadline: string
  paid: boolean
}

/** 在售目录分页（keyword 匹配名称 / 规格，category 精确筛选） */
export function getStoreProducts(params: {
  pageNo: number
  pageSize: number
  keyword?: string
  category?: string
}): Promise<StoreProductPage> {
  const query = new URLSearchParams({
    pageNo: String(params.pageNo),
    pageSize: String(params.pageSize),
  })
  if (params.keyword?.trim()) {
    query.set('keyword', params.keyword.trim())
  }
  if (params.category?.trim()) {
    query.set('category', params.category.trim())
  }
  return request(`/api/store/products?${query.toString()}`)
}

/** 商品详情（非在售按不存在处理，游客不可见下架与暂停商品） */
export function getStoreProduct(id: string): Promise<StoreProductVo> {
  return request(`/api/store/products/${id}`)
}

/** 下单（幂等：同 requestNo 同商品返回原单，不同商品拒绝） */
export function createOrder(payload: CreateOrderPayload): Promise<CreateOrderVo> {
  return request('/api/store/orders', { method: 'POST', body: payload })
}

/** 我的订单分页（按下单时间倒序） */
export function getMemberOrders(pageNo: number, pageSize: number): Promise<OrderPage> {
  return request(`/api/store/orders?pageNo=${pageNo}&pageSize=${pageSize}`)
}

/** 订单详情（本人；越权统一按不存在处理） */
export function getMemberOrder(orderNo: string): Promise<MemberOrderVo> {
  return request(`/api/store/orders/${orderNo}`)
}

/** 取码（本人 + 已支付才可；重复查看返回同一码；响应 no-store 不落缓存） */
export function revealOrderKey(orderNo: string): Promise<RevealVo> {
  return request(`/api/store/orders/${orderNo}/reveal`, { method: 'POST' })
}

/** 提交售后工单（仅已支付订单；一单至多一个进行中工单） */
export function openOrderCase(orderNo: string, payload: CreateCasePayload): Promise<MemberCaseVo> {
  return request(`/api/store/orders/${orderNo}/cases`, { method: 'POST', body: payload })
}

/** 我的工单分页 */
export function getMemberCases(pageNo: number, pageSize: number): Promise<CasePage> {
  return request(`/api/store/cases?pageNo=${pageNo}&pageSize=${pageSize}`)
}

/** 支付状态轮询（服务端顺带查单，10s 双窗节流内跳过） */
export function getPayState(orderNo: string): Promise<PayStateVo> {
  return request(`/api/pay/status/${orderNo}`)
}

/** mock 演练钩子：模拟支付成功（仅非生产环境注册，生产不可达） */
export function mockSettleOrder(orderNo: string): Promise<{ ok: boolean }> {
  return request('/api/pay/mock/settle', { method: 'POST', body: { orderNo } })
}

// ===== 报价大厅（公开白名单）与询价（登录采购人——报价大厅与询价单设计 §5）=====

/** 报价大厅卡片（公开白名单 VO：供应商只出编号与简称，绝无真名 / 联系方式 / 内部备注） */
export interface HallQuoteVo {
  id: string
  modelId: string
  vendor: string
  modelName: string
  modelDisplayName: string
  sourceType: string
  cloudVendor: string
  region: string
  /** 折扣千分比（350 = 3.5 折；大厅只显折扣不显折后价——平台不维护官方价目） */
  discountPermille: number
  taxIncluded: boolean
  supplierCode: string
  supplierShortName: string
  canSupplyKey: boolean
  overseasAvailable: boolean
  corpPay: boolean
  invoiceType: string
  leadTime: string
  publicNote: string
  updateTime: string
  validUntil: string
}

export interface HallQuotePage {
  list: HallQuoteVo[]
  total: number
}

/** 大厅筛选条件（全部可选；折扣区间为千分比边界） */
export interface HallQuoteQuery {
  vendor?: string
  sourceType?: string
  cloudVendor?: string
  region?: string
  discountMin?: number
  discountMax?: number
  keyword?: string
  overseasOnly?: boolean
  pageNo: number
  pageSize: number
}

/** 报价大厅分页（公开接口，未登录可浏览；分页硬上限 50/页防爬） */
export function getHallQuotes(query: HallQuoteQuery): Promise<HallQuotePage> {
  const q = new URLSearchParams({
    pageNo: String(query.pageNo),
    pageSize: String(query.pageSize),
  })
  if (query.vendor) q.set('vendor', query.vendor)
  if (query.sourceType) q.set('sourceType', query.sourceType)
  if (query.cloudVendor) q.set('cloudVendor', query.cloudVendor)
  if (query.region) q.set('region', query.region)
  if (query.discountMin !== undefined) q.set('discountMin', String(query.discountMin))
  if (query.discountMax !== undefined) q.set('discountMax', String(query.discountMax))
  if (query.keyword?.trim()) q.set('keyword', query.keyword.trim())
  // 海外可用为供应商级标签：前端置高优先直供 / 海外过滤时叠加关键字语义有限，
  // P0 服务端支持 vendor / sourceType / region / 折扣区间 / 关键字；海外可用与标签筛选本地过滤
  return request(`/api/store/quotes?${q.toString()}`, { skipAuthRetry: true })
}

/** 询价提交入参（联系方式三选一以上；月消耗按官方原价计） */
export interface InquiryCreatePayload {
  quoteId: string
  monthlyCents: number
  contactWx?: string
  contactPhone?: string
  contactEmail?: string
  company?: string
  note?: string
  expectDelivery?: string
}

/** 提交询价（登录采购人；24h 去重——同报价进行中询价返回业务码） */
export function createInquiry(payload: InquiryCreatePayload): Promise<{ id: string }> {
  return request('/api/store/inquiries', { method: 'POST', body: payload })
}

/** 我的询价行（白名单：无内部备注与成本折扣；供应商脱敏为编号简称） */
export interface InquiryVo {
  id: string
  quoteId: string
  modelId: string
  modelName: string
  modelDisplayName: string
  vendor: string
  sourceType: string
  cloudVendor: string
  region: string
  discountPermille: number
  supplierCode: string
  supplierShortName: string
  monthlyCents: number
  company: string
  note: string
  expectDelivery: string
  status: string
  closedReason: string | null
  lastAt: string
  createTime: string
}

export interface InquiryPage {
  list: InquiryVo[]
  total: number
}

/** 我的询价分页 */
export function getInquiryPage(params: { pageNo: number, pageSize: number, status?: string }): Promise<InquiryPage> {
  const q = new URLSearchParams({ pageNo: String(params.pageNo), pageSize: String(params.pageSize) })
  if (params.status) q.set('status', params.status)
  return request(`/api/store/inquiries?${q.toString()}`)
}

/** 交付信息（key 明文实时解密——详情响应 no-store；不含成本折扣与内部备注） */
export interface InquiryDelivery {
  apiKey: string
  baseUrl: string
  quantity: number
  /** 实际成交折扣（千分比，对客） */
  ratePermille: number
  keyValidUntil: string | null
  filledAt: string
}

export interface InquiryDetail extends InquiryVo {
  contactWx: string
  contactPhone: string
  contactEmail: string
  delivery: InquiryDelivery | null
}

/** 询价详情（已交付附 key 明文；响应 no-store） */
export function getInquiryDetail(id: string): Promise<InquiryDetail> {
  return request(`/api/store/inquiries/${id}`)
}
