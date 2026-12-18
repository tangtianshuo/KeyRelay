/*
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 询价跟进运营接口封装：队列 / 详情 / 状态推进 / 关闭 / 交付填 key
 * （契约对齐 server 询价管理端接口——报价大厅与询价单设计 §5.2）
 */
import type { PageParam, PageResult } from '@/api/http'
import { http } from '@/api/http'

/** 询价行（运营视角：含买家联系方式与内部备注；供应商仍脱敏为编号简称） */
export interface InquiryVO {
  id: string
  memberId: string
  memberNickname: string | null
  quoteId: string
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
  contactWx: string
  contactPhone: string
  contactEmail: string
  company: string
  note: string
  expectDelivery: string
  status: string
  closedReason: string | null
  adminNote: string
  lastAt: string
  createTime: string
}

export interface InquiryPageParam extends Partial<PageParam> {
  status?: string
  keyword?: string
}

/** 状态推进入参（沿链前进） */
export type InquiryAdvanceStatus = 'contacted' | 'quoted' | 'paid' | 'completed'

/** 交付入参（key 多行换行分隔；对客与成本折扣千分比双落——毛利回溯） */
export interface InquiryDeliverData {
  apiKey: string
  baseUrl?: string
  ratePermille: number
  costRatePermille: number
  keyValidUntil?: string
  adminNote?: string
}

/** 跟进队列分页（状态筛选；最久未动优先） */
export async function getInquiryPage(params: InquiryPageParam): Promise<PageResult<InquiryVO>> {
  const { data } = await http.get<PageResult<InquiryVO>>('/shop/inquiries', { params })
  return data
}

/** 状态推进 */
export async function advanceInquiry(id: string, status: InquiryAdvanceStatus): Promise<void> {
  await http.put<null>(`/shop/inquiries/${id}/status`, { status })
}

/** 关闭询价单（原因必填） */
export async function closeInquiry(id: string, reason: string): Promise<void> {
  await http.put<null>(`/shop/inquiries/${id}/close`, { reason })
}

/** 交付填 key（同事务落单 + paid→delivered 条件更新；重复交付服务端拦截） */
export async function deliverInquiry(id: string, payload: InquiryDeliverData): Promise<void> {
  await http.post<null>(`/shop/inquiries/${id}/deliver`, payload)
}
