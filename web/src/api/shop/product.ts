/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 商城商品运营接口封装：全状态分页 / 审核定价 / 强管控 / 导入批次查询（契约对齐 server 商品管理端接口——商城核心设计 §3.4）
 */
import type { PageParam, PageResult } from '@/api/http'
import { http } from '@/api/http'

/** 审核结论：approved 通过并定价 / rejected 驳回（仅待审核态可提交） */
export type ProductReviewDecision = 'approved' | 'rejected'

/** 卡密状态计数（商品行内联四态统计） */
export interface KeyCountVO {
  available: number
  reserved: number
  delivered: number
  disabled: number
}

/** 商品行（运营视角；金额一律整数分，时间为 ISO 字符串） */
export interface ProductVO {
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
  /** 零售价（分）：运营审核定价写入，未定价为 null */
  retailPrice: number | null
  /** 参考供货价（分）：最近批次供货价冗余 */
  supplyPrice: number | null
  status: string
  rejectReason: string | null
  reviewedAt: string | null
  keyCount: KeyCountVO | null
  createTime: string
}

/** 分页查询条件：关键字匹配名称，状态 / 供应商过滤（全状态可见） */
export interface ProductPageParam extends Partial<PageParam> {
  keyword?: string
  status?: string
  supplierId?: string
}

/** 商品审核定价请求体（通过时必带正整数零售价——分；驳回时必填原因） */
export interface ProductReviewData {
  decision: ProductReviewDecision
  /** 零售价（分），decision = approved 时必填 */
  retailPrice?: number
  /** 驳回原因（最长 255），decision = rejected 时必填 */
  reason?: string
}

/** 批次失败行明细（行号 + 原因，不含卡密原文） */
export interface BatchFailedLine {
  line: number
  reason: string
}

/** 导入批次（统计口径，无卡密原文；接口一次返回全量不分页） */
export interface BatchVO {
  id: string
  productId: string
  /** 本批供货价（分） */
  supplyPrice: number
  expiresAt: string | null
  /** 批次请求号（供应商维度幂等唯一） */
  requestNo: string
  total: number
  success: number
  duplicate: number
  invalid: number
  failedLines: BatchFailedLine[]
  createTime: string
}

/** 商品分页（申请时间倒序，全状态） */
export async function getProductPage(params: ProductPageParam): Promise<PageResult<ProductVO>> {
  const { data } = await http.get<PageResult<ProductVO>>('/shop/products', { params })
  return data
}

/** 审核定价（approved 定价通过 / rejected 驳回） */
export async function reviewProduct(id: string, payload: ProductReviewData): Promise<void> {
  await http.put<null>(`/shop/products/${id}/review`, payload)
}

/** 强管控：暂停供货（on_sale / paused 可调） */
export async function pauseProduct(id: string): Promise<void> {
  await http.post<null>(`/shop/products/${id}/pause`)
}

/** 强管控：下架（on_sale / paused 可调，门展不可见但历史订单仍可查） */
export async function offSaleProduct(id: string): Promise<void> {
  await http.post<null>(`/shop/products/${id}/off-sale`)
}

/** 商品导入批次列表（统计口径，无卡密原文） */
export async function getProductBatches(id: string): Promise<BatchVO[]> {
  const { data } = await http.get<BatchVO[]>(`/shop/products/${id}/batches`)
  return data!
}
