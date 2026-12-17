/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 订单域展示映射：订单状态 / 支付核对状态 / 渠道 / 事件动作与操作者文案（shop 状态不走字典表，订单查询页与支付异常页共用；取值域见 server shop 模块）
 */

/** 状态展示元信息（ElTag 合法 type 子集） */
export interface StatusMeta {
  label: string
  type: 'primary' | 'success' | 'warning' | 'danger' | 'info'
}

/** 订单生命周期状态（商城核心设计 §2.5 五态） */
export const ORDER_STATUS_META: Record<string, StatusMeta> = {
  pending_pay: { label: '待支付', type: 'warning' },
  paid: { label: '已支付', type: 'success' },
  closed: { label: '已关闭', type: 'info' },
  refund_pending: { label: '退款处理中', type: 'danger' },
  refunded: { label: '已退款', type: 'primary' },
}

/** 订单状态筛选下拉选项（由 META 派生，避免双处维护） */
export const ORDER_STATUS_OPTIONS = Object.entries(ORDER_STATUS_META).map(
  ([value, meta]) => ({ value, label: meta.label }),
)

/** 支付核对状态（商城核心设计 §2.6 四态；无支付单为 null，展示占位符） */
export const VERIFY_STATUS_META: Record<string, StatusMeta> = {
  pending: { label: '待核对', type: 'info' },
  matched: { label: '已核对', type: 'success' },
  mismatch: { label: '不符', type: 'danger' },
  unknown: { label: '不明', type: 'warning' },
}

/** 支付渠道文案（纯文案展示，不配 tag 色） */
export const CHANNEL_LABELS: Record<string, string> = {
  mock: '模拟',
  wechat: '微信',
  alipay: '支付宝',
}

/** 事件动作文案（值域随交易流程扩展，未登记动作原样展示） */
export const EVENT_ACTION_LABELS: Record<string, string> = {
  create: '创建订单',
  reserve: '预留卡密',
  pay_matched: '支付核对通过',
  pay_mismatch: '支付核对不符',
  late_payment: '关单后到账',
  close_expired: '超时关单',
  close_check_unknown: '关单查证不明',
  channel_create_failed: '渠道下单失败',
  reveal: '取码',
  reveal_inconsistent: '取码状态异常',
  callback_invalid: '回调校验失败',
  callback_unknown_order: '回调未知订单',
  case_open: '开售后工单',
  case_reject: '工单驳回',
  refund_confirm: '退款确认',
}

/** 事件操作者文案 */
export const ACTOR_TYPE_LABELS: Record<string, string> = {
  member: '买家',
  supplier: '供应商',
  operator: '运营',
  system: '系统',
  channel: '渠道',
}
