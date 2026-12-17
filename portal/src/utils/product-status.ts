/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 商品与供应商状态映射及行操作可用性判定（状态机见商城核心设计 §2.1 / §2.2），
 * 供应商工作台据此渲染状态标签文案 / 徽章配色与操作按钮
 */

/** 商品状态 → 中文文案 */
export const PRODUCT_STATUS_TEXT: Record<string, string> = {
  draft: '草稿',
  pending: '待审核',
  approved: '已过审',
  on_sale: '在售',
  rejected: '已驳回',
  paused: '已暂停',
  off_sale: '已下架',
}

/** 商品状态 → 徽章配色类（portal-badge-*) */
export const PRODUCT_BADGE_CLASS: Record<string, string> = {
  draft: 'portal-badge-muted',
  pending: 'portal-badge-warning',
  approved: 'portal-badge-info',
  on_sale: 'portal-badge-success',
  rejected: 'portal-badge-danger',
  paused: 'portal-badge-warning',
  off_sale: 'portal-badge-muted',
}

/** 供应商主体状态 → 中文文案（none 为无主体占位） */
export const SUPPLIER_STATUS_TEXT: Record<string, string> = {
  none: '未入驻',
  pending: '审核中',
  approved: '已通过',
  rejected: '已驳回',
  disabled: '已停用',
}

/** 商品状态文案：未知状态原样回显（后端新增状态时前端不致空白） */
export function productStatusText(status: string): string {
  return PRODUCT_STATUS_TEXT[status] ?? status
}

/** 商品徽章类：未知状态归入中性灰 */
export function productBadgeClass(status: string): string {
  return PRODUCT_BADGE_CLASS[status] ?? 'portal-badge-muted'
}

/** 供应商状态文案：未知状态原样回显 */
export function supplierStatusText(status: string): string {
  return SUPPLIER_STATUS_TEXT[status] ?? status
}

/** 可提交审核：草稿 / 已驳回 */
export function canSubmitReview(status: string): boolean {
  return status === 'draft' || status === 'rejected'
}

/** 可上架 / 恢复：已过审（首次上架）/ 已暂停（恢复） */
export function canPutOnSale(status: string): boolean {
  return status === 'approved' || status === 'paused'
}

/** 可暂停供货：在售 */
export function canPause(status: string): boolean {
  return status === 'on_sale'
}

/** 可下架：在售 / 已暂停 */
export function canTakeDown(status: string): boolean {
  return status === 'on_sale' || status === 'paused'
}

/** 兑换相关字段（兑换体系 / 规格 / 兑换说明）仅草稿与驳回态可改，其余状态服务端锁定不生效 */
export function isRedemptionEditable(status: string): boolean {
  return status === 'draft' || status === 'rejected'
}
