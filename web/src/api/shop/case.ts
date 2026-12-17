/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 商城售后工单运营接口封装：分页 / 登记退款 / 驳回（契约对齐 server 工单管理端接口——商城核心设计 §3.4）
 */
import type { PageParam, PageResult } from '@/api/http'
import { http } from '@/api/http'

/** 工单行（运营视角；时间为 ISO 字符串） */
export interface CaseVO {
  id: string
  /** 关联订单 id */
  orderId: string
  orderNo: string
  /** 问题类型：invalid 码无效 / not_received 未收到 / other 其他 */
  issueType: string
  description: string
  /** 处理状态：open / refunding / resolved_refunded / rejected / closed */
  status: string
  /** 运营处理备注（登记退款备注 / 驳回原因） */
  decisionNote: string | null
  /** 渠道退款凭据号（人工在渠道后台退款后登记） */
  refundChannelNo: string | null
  handledAt: string | null
  createTime: string
}

/** 工单分页查询条件：状态过滤 */
export interface CasePageParam extends Partial<PageParam> {
  status?: string
}

/** 登记退款请求体：渠道退款凭据号必填，备注选填 */
export interface CaseRefundData {
  refundChannelNo: string
  note?: string
}

/** 工单驳回请求体：原因必填 */
export interface CaseRejectData {
  note: string
}

/** 工单分页（创建时间倒序） */
export async function getCasePage(params: CasePageParam): Promise<PageResult<CaseVO>> {
  const { data } = await http.get<PageResult<CaseVO>>('/shop/cases', { params })
  return data
}

/** 登记退款并结单（人工渠道退款后凭据登记；订单置已退款、卡密停用不回库） */
export async function refundCase(id: string, payload: CaseRefundData): Promise<void> {
  await http.put<null>(`/shop/cases/${id}/refund`, payload)
}

/** 驳回工单（核实码有效等情形，原因必填） */
export async function rejectCase(id: string, payload: CaseRejectData): Promise<void> {
  await http.put<null>(`/shop/cases/${id}/reject`, payload)
}
