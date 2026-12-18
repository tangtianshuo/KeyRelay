/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 供应商状态 → 展示文案与 ElTag 配色映射（v2：active 在售 / suspended 暂停 / blacklisted 拉黑；取值域见 server shop.constants）
 */

/** 状态展示元信息（ElTag 合法 type 子集） */
export interface StatusMeta {
  label: string
  type: 'success' | 'warning' | 'danger' | 'info'
}

export const SUPPLIER_STATUS_META: Record<string, StatusMeta> = {
  active: { label: '在售', type: 'success' },
  suspended: { label: '已暂停', type: 'warning' },
  blacklisted: { label: '已拉黑', type: 'danger' },
}

/** 状态筛选下拉选项（由 META 派生，避免双处维护） */
export const SUPPLIER_STATUS_OPTIONS = Object.entries(SUPPLIER_STATUS_META).map(
  ([value, meta]) => ({ value, label: meta.label }),
)
