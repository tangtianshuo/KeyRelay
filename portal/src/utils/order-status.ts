/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 订单与售后工单状态映射（商城核心设计 §2.5 / §2.7）：状态值 → 中文文案与徽章配色，
 * 未知状态原样回显，后端新增状态时前端不致空白
 */

/** 订单状态 → 中文文案 */
export const ORDER_STATUS_TEXT: Record<string, string> = {
  pending_pay: '待支付',
  paid: '已完成',
  closed: '已关闭',
  refund_pending: '退款处理中',
  refunded: '已退款',
}

/** 订单状态 → 徽章配色类（portal-badge-*） */
export const ORDER_BADGE_CLASS: Record<string, string> = {
  pending_pay: 'portal-badge-warning',
  paid: 'portal-badge-success',
  closed: 'portal-badge-muted',
  refund_pending: 'portal-badge-info',
  refunded: 'portal-badge-muted',
}

/** 工单状态 → 中文文案 */
export const CASE_STATUS_TEXT: Record<string, string> = {
  open: '待处理',
  refunding: '退款核对中',
  resolved_refunded: '已退款',
  rejected: '已驳回',
  closed: '已关闭',
}

/** 工单状态 → 徽章配色类（portal-badge-*） */
export const CASE_BADGE_CLASS: Record<string, string> = {
  open: 'portal-badge-warning',
  refunding: 'portal-badge-info',
  resolved_refunded: 'portal-badge-success',
  rejected: 'portal-badge-danger',
  closed: 'portal-badge-muted',
}

/** 工单问题类型 → 中文文案 */
export const CASE_ISSUE_TYPE_TEXT: Record<string, string> = {
  invalid: '码无效',
  not_received: '未收到',
  other: '其他',
}

/** 订单状态文案：未知状态原样回显 */
export function orderStatusText(status: string): string {
  return ORDER_STATUS_TEXT[status] ?? status
}

/** 订单徽章类：未知状态归入中性灰 */
export function orderBadgeClass(status: string): string {
  return ORDER_BADGE_CLASS[status] ?? 'portal-badge-muted'
}

/** 工单状态文案：未知状态原样回显 */
export function caseStatusText(status: string): string {
  return CASE_STATUS_TEXT[status] ?? status
}

/** 工单徽章类：未知状态归入中性灰 */
export function caseBadgeClass(status: string): string {
  return CASE_BADGE_CLASS[status] ?? 'portal-badge-muted'
}

/** 工单问题类型文案：未知类型原样回显 */
export function caseIssueTypeText(issueType: string): string {
  return CASE_ISSUE_TYPE_TEXT[issueType] ?? issueType
}

/** UiBadge 语义（Tailwind 体系）：订单状态 → success / warning / danger / info / neutral（UI/UX 重构 §4） */
export type UiBadgeVariant = 'success' | 'warning' | 'danger' | 'info' | 'neutral'

export const ORDER_BADGE_VARIANT: Record<string, UiBadgeVariant> = {
  pending_pay: 'warning',
  paid: 'success',
  closed: 'neutral',
  refund_pending: 'info',
  refunded: 'neutral',
}

/** 订单徽章语义：未知状态归入中性 */
export function orderBadgeVariant(status: string): UiBadgeVariant {
  return ORDER_BADGE_VARIANT[status] ?? 'neutral'
}

export const CASE_BADGE_VARIANT: Record<string, UiBadgeVariant> = {
  open: 'warning',
  refunding: 'info',
  resolved_refunded: 'success',
  rejected: 'danger',
  closed: 'neutral',
}

/** 工单徽章语义：未知状态归入中性 */
export function caseBadgeVariant(status: string): UiBadgeVariant {
  return CASE_BADGE_VARIANT[status] ?? 'neutral'
}
