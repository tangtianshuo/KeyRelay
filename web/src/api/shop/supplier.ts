/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 商城供应商运营接口封装：分页查询与入驻审核（契约对齐 server 供应商管理端接口——商城核心设计 §3.4）
 */
import type { PageParam, PageResult } from '@/api/http'
import { http } from '@/api/http'

/** 审核结论：approved 通过 / rejected 驳回 / disabled 停用（后两者必填原因，前端与服务端双重校验） */
export type SupplierReviewDecision = 'approved' | 'rejected' | 'disabled'

/** 供应商行（运营视角：含会员昵称与仅运营可见的联系说明；时间为 ISO 字符串） */
export interface SupplierVO {
  id: string
  memberId: string
  memberNickname: string | null
  displayName: string
  contactNote: string | null
  status: string
  rejectReason: string | null
  reviewedAt: string | null
  createTime: string
}

/** 分页查询条件：关键字匹配展示名 / 会员昵称（后端现版无状态过滤参数，状态筛选由页面在本页数据上完成） */
export interface SupplierPageParam extends Partial<PageParam> {
  keyword?: string
}

/** 入驻审核请求体 */
export interface SupplierReviewData {
  decision: SupplierReviewDecision
  /** 驳回 / 停用原因（最长 255，通过时忽略） */
  reason?: string
}

/** 供应商分页（申请时间倒序） */
export async function getSupplierPage(params: SupplierPageParam): Promise<PageResult<SupplierVO>> {
  const { data } = await http.get<PageResult<SupplierVO>>('/shop/suppliers', { params })
  return data
}

/** 入驻审核（approved / rejected / disabled 三结论） */
export async function reviewSupplier(id: string, payload: SupplierReviewData): Promise<void> {
  await http.put<null>(`/shop/suppliers/${id}/review`, payload)
}
