/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 供应商门户接口：入驻申请 / 自视角主体、商品 CRUD 与状态流转、卡密批次导入与查看（会员会话 + supplier 角色强校验——供应商端重新设计 §5；自营商品 API 保留为平台自营特例）
 */
import { request } from './http'

/** 供应商资料出参（资质 / 联系方式 / 售卖能力全量；不含管理员内部备注——可见性红线） */
export interface SupplierProfileVo {
  id: string
  code: string
  shortName: string
  subjectType: string
  corpName: string
  creditCode: string
  licenseUrl: string
  legalPerson: string
  corpRegion: string
  personName: string
  personIdLast4: string
  licenseExpiresAt: string | null
  contactWx: string
  contactPhone: string
  contactEmail: string
  contactTg: string
  contactBackup: string
  keySourceTypes: string[]
  cloudVendors: string[]
  versions: string
  overseasAvailable: boolean
  canSupplyKey: boolean
  leadTime: string
  corpPay: boolean
  invoiceType: string
  invoiceRatePermille: number | null
  settleMode: string
  prepayPermille: number | null
  prepayThresholdCents: number | null
  creditDays: number | null
  minMonthlyCents: number | null
  status: string
  createTime: string
}

/** 资料更新入参（分组增量合并：未传字段服务端不动） */
export type SupplierProfileUpdatePayload = Partial<{
  shortName: string
  subjectType: '' | 'corp' | 'person'
  corpName: string
  creditCode: string
  licenseUrl: string
  legalPerson: string
  corpRegion: string
  personName: string
  personIdLast4: string
  licenseExpiresAt: string | null
  contactWx: string
  contactPhone: string
  contactEmail: string
  contactTg: string
  contactBackup: string
  keySourceTypes: string[]
  cloudVendors: string[]
  versions: 'cn' | 'overseas' | 'both'
  overseasAvailable: boolean
  canSupplyKey: boolean
  leadTime: string
  corpPay: boolean
  invoiceType: 'none' | 'normal' | 'special'
  invoiceRatePermille: number
  settleMode: 'cash' | 'prepay' | 'credit'
  prepayPermille: number
  prepayThresholdCents: number
  creditDays: number
  minMonthlyCents: number
}>

/** 我的供应商资料 */
export function getSupplierProfile(): Promise<SupplierProfileVo> {
  return request('/api/supply/profile')
}

/** 更新我的资料（改动即时生效；联系方式至少保留一项） */
export function updateSupplierProfile(payload: SupplierProfileUpdatePayload): Promise<SupplierProfileVo> {
  return request('/api/supply/profile', { method: 'PUT', body: payload })
}

/** 报价出参（供应商视角；含模型信息与有效期倒计时） */
export interface QuoteSelfVo {
  id: string
  modelId: string
  modelName: string
  modelDisplayName: string
  vendor: string
  sourceType: string
  cloudVendor: string
  region: string
  discountPermille: number
  taxIncluded: boolean
  status: string
  validUntil: string
  publicNote: string
  updateTime: string
}

/** 报价新增入参（字段齐全即上架无审核：模型在库 / 云厂商必填 / 折扣千分比边界） */
export interface QuoteCreatePayload {
  modelId: string
  sourceType: 'direct' | 'cloud'
  cloudVendor?: string
  region: 'cn' | 'overseas'
  /** 折扣千分比（350 = 3.5 折；前端录入 0.35 换算） */
  discountPermille: number
  taxIncluded?: boolean
  validDays?: number
  publicNote?: string
}

/** 报价修改入参（改价即时生效并留审计） */
export interface QuoteUpdatePayload {
  discountPermille?: number
  taxIncluded?: boolean
  publicNote?: string
}

export interface QuotePage {
  list: QuoteSelfVo[]
  total: number
}

/** 我的报价分页（在售 / 暂停 / 已过期筛选） */
export function getQuotePage(params: { pageNo: number, pageSize: number, status?: string }): Promise<QuotePage> {
  const query = new URLSearchParams({
    pageNo: String(params.pageNo),
    pageSize: String(params.pageSize),
  })
  if (params.status) {
    query.set('status', params.status)
  }
  return request(`/api/supply/quotes?${query.toString()}`)
}

/** 模型选项（新增报价时从平台模型库选择；不允许自由输入） */
export interface ModelOption {
  id: string
  vendor: string
  name: string
  displayName: string
}

/** 可选模型清单（在库模型字典：新增报价从平台模型库选择） */
export function listSelectableModels(): Promise<ModelOption[]> {
  return request('/api/supply/quotes/models')
}

/** 新增报价（成功即上架大厅） */
export function createQuote(payload: QuoteCreatePayload): Promise<QuoteSelfVo> {
  return request('/api/supply/quotes', { method: 'POST', body: payload })
}

/** 修改报价（折扣 / 含税 / 可见备注；过期态须先延期） */
export function updateQuote(id: string, payload: QuoteUpdatePayload): Promise<QuoteSelfVo> {
  return request(`/api/supply/quotes/${id}`, { method: 'PUT', body: payload })
}

/** 暂停报价（大厅即时下架） */
export function pauseQuote(id: string): Promise<void> {
  return request(`/api/supply/quotes/${id}/pause`, { method: 'POST' })
}

/** 重新上架（有效期未过方可） */
export function resumeQuote(id: string): Promise<void> {
  return request(`/api/supply/quotes/${id}/resume`, { method: 'POST' })
}

/** 延长有效期（过期报价延期即复活在售） */
export function extendQuote(id: string, days: number): Promise<void> {
  return request(`/api/supply/quotes/${id}/extend`, { method: 'POST', body: { days } })
}

/** 卡密状态计数（商品行内联） */
export interface KeyCountVo {
  available: number
  reserved: number
  delivered: number
  disabled: number
}

/** 供应商视角商品行（retailPrice 由运营审核定价写入，未定价为 null） */
export interface ManageProductVo {
  id: string
  supplierId: string
  supplierName: string | null
  title: string
  summary: string | null
  category: string
  redemptionFamily: string
  spec: string
  region: string | null
  usageNote: string
  afterSaleNote: string | null
  retailPrice: number | null
  supplyPrice: number | null
  status: string
  rejectReason: string | null
  reviewedAt: string | null
  keyCount: KeyCountVo | null
  createTime: string
}

/** 商品创建 / 修改入参（可选字段缺省发送时 JSON 序列化自动剔除） */
export interface ProductSavePayload {
  title: string
  summary?: string
  category: string
  redemptionFamily: string
  spec: string
  region?: string
  usageNote: string
  afterSaleNote?: string
}

/** 商品分页结果 */
export interface ProductPage {
  list: ManageProductVo[]
  total: number
}

/** 卡密批次出参（统计口径，无卡密原文；failedLines 不含明文） */
export interface BatchVo {
  id: string
  productId: string
  supplyPrice: number
  expiresAt: string | null
  requestNo: string
  total: number
  success: number
  duplicate: number
  invalid: number
  failedLines: { line: number, reason: string }[]
  createTime: string
}

/** 卡密导入入参（幂等：同 requestNo 返回原批次结果） */
export interface BatchImportPayload {
  keys: string[]
  supplyPrice: number
  expiresAt?: string
  requestNo: string
}

/** 我的商品分页（keyword 名称匹配） */
export function getProductPage(params: { pageNo: number, pageSize: number, keyword?: string }): Promise<ProductPage> {
  const query = new URLSearchParams({
    pageNo: String(params.pageNo),
    pageSize: String(params.pageSize),
  })
  if (params.keyword?.trim()) {
    query.set('keyword', params.keyword.trim())
  }
  return request(`/api/supply/products?${query.toString()}`)
}

/** 创建商品（草稿） */
export function createProduct(payload: ProductSavePayload): Promise<{ id: string }> {
  return request('/api/supply/products', { method: 'POST', body: payload })
}

/** 修改商品（兑换字段仅草稿 / 驳回态生效；其余状态修改后置回待审核） */
export function updateProduct(id: string, payload: ProductSavePayload): Promise<void> {
  return request(`/api/supply/products/${id}`, { method: 'PUT', body: payload })
}

/** 提交审核（草稿 / 驳回态） */
export function submitProduct(id: string): Promise<void> {
  return request(`/api/supply/products/${id}/submit`, { method: 'POST' })
}

/** 上架（已过审）/ 恢复（暂停态） */
export function putProductOnSale(id: string): Promise<void> {
  return request(`/api/supply/products/${id}/on-sale`, { method: 'POST' })
}

/** 暂停供货（阻止新单，已预留订单继续核对支付） */
export function pauseProduct(id: string): Promise<void> {
  return request(`/api/supply/products/${id}/pause`, { method: 'POST' })
}

/** 下架（门展不可见，历史订单仍可查） */
export function takeDownProduct(id: string): Promise<void> {
  return request(`/api/supply/products/${id}/take-down`, { method: 'POST' })
}

/** 导入卡密批次（单事务入库，返回统计与失败行号；不可撤销） */
export function importProductBatch(id: string, payload: BatchImportPayload): Promise<BatchVo> {
  return request(`/api/supply/products/${id}/batches`, { method: 'POST', body: payload })
}

/** 批次列表（统计，无卡密原文） */
export function listProductBatches(id: string): Promise<BatchVo[]> {
  return request(`/api/supply/products/${id}/batches`)
}
