/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 供应商门户接口：入驻申请 / 自视角主体、商品 CRUD 与状态流转、卡密批次导入与查看（会员会话，服务端反查主体——商城核心设计 §3.3）
 */
import { request } from './http'

/** 供应商自视角出参（无主体时 status=none；不含运营内部信息） */
export interface SupplierSelfVo {
  id: string | null
  displayName: string | null
  status: string
  rejectReason: string | null
}

/** 入驻申请入参（联系说明仅运营可见） */
export interface SupplierApplyPayload {
  displayName: string
  contactNote?: string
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

/** 我的供应商主体与状态 */
export function getSupplierSelf(): Promise<SupplierSelfVo> {
  return request('/api/supply/me')
}

/** 入驻申请（一会员一份；pending / rejected / disabled 可更新资料重新进入待审） */
export function applySupplier(payload: SupplierApplyPayload): Promise<SupplierSelfVo> {
  return request('/api/supply/applications', { method: 'POST', body: payload })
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
