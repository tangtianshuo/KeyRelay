/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 售后工单展示映射：工单处理状态配色 / 问题类型文案（shop 状态不走字典表；取值域见 server shop 模块——商城核心设计 §2.7）
 */

/** 状态展示元信息（ElTag 合法 type 子集） */
export interface StatusMeta {
  label: string
  type: 'primary' | 'success' | 'warning' | 'danger' | 'info'
}

/** 工单处理状态（五态：待处理 / 退款核对中 / 已退款 / 已驳回 / 已关闭） */
export const CASE_STATUS_META: Record<string, StatusMeta> = {
  open: { label: '待处理', type: 'danger' },
  refunding: { label: '退款核对中', type: 'warning' },
  resolved_refunded: { label: '已退款', type: 'success' },
  rejected: { label: '已驳回', type: 'info' },
  closed: { label: '已关闭', type: 'info' },
}

/** 工单状态筛选下拉选项（由 META 派生，避免双处维护） */
export const CASE_STATUS_OPTIONS = Object.entries(CASE_STATUS_META).map(
  ([value, meta]) => ({ value, label: meta.label }),
)

/** 问题类型文案（纯文案展示，不配 tag 色） */
export const ISSUE_TYPE_LABELS: Record<string, string> = {
  invalid: '码无效',
  not_received: '未收到',
  other: '其他',
}
