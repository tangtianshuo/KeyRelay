/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 供应商状态 → 展示文案与 ElTag 配色映射（shop 状态不走字典表，列表页与审核弹窗共用；取值域见 server shop.constants）
 */

/** 状态展示元信息（ElTag 合法 type 子集） */
export interface StatusMeta {
  label: string
  type: 'success' | 'warning' | 'danger' | 'info'
}

export const SUPPLIER_STATUS_META: Record<string, StatusMeta> = {
  pending: { label: '待审核', type: 'warning' },
  approved: { label: '已通过', type: 'success' },
  rejected: { label: '已驳回', type: 'danger' },
  disabled: { label: '已停用', type: 'info' },
}

/** 状态筛选下拉选项（由 META 派生，避免双处维护） */
export const SUPPLIER_STATUS_OPTIONS = Object.entries(SUPPLIER_STATUS_META).map(
  ([value, meta]) => ({ value, label: meta.label }),
)
