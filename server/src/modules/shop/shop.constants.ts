/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: shop 模块常量：供应商 / 商品 / 卡密 / 批次状态机取值与导入域参数（商城核心设计 §2）
 */

// ===== 供应商状态 =====
export const SUPPLIER_STATUS = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  DISABLED: 'disabled',
} as const

// ===== 商品状态 =====
export const PRODUCT_STATUS = {
  DRAFT: 'draft',
  PENDING: 'pending',
  APPROVED: 'approved',
  ON_SALE: 'on_sale',
  REJECTED: 'rejected',
  PAUSED: 'paused',
  OFF_SALE: 'off_sale',
} as const

/** 可被买家下单的商品状态集合 */
export const ORDERABLE_PRODUCT_STATUS: readonly string[] = [PRODUCT_STATUS.ON_SALE]

/** 供应商可修改兑换体系 / 规格 / 说明等兑换字段的状态集合（修改后仍需重新审核的语义由服务层约束） */
export const EDITABLE_REDEMPTION_STATUS: readonly string[] = [PRODUCT_STATUS.DRAFT, PRODUCT_STATUS.REJECTED]

// ===== 卡密状态 =====
export const KEY_STATUS = {
  AVAILABLE: 'available',
  RESERVED: 'reserved',
  DELIVERED: 'delivered',
  DISABLED: 'disabled',
} as const

// ===== 导入域参数 =====
/** 单批次卡密行数上限（防止单请求过长事务；更大批量分多次导入） */
export const IMPORT_MAX_LINES = 5000

/** 单行卡密长度边界（超长 / 空行按无效行拒收，不参与指纹计算） */
export const IMPORT_KEY_MIN_LENGTH = 4
export const IMPORT_KEY_MAX_LENGTH = 128

// ===== 订单域参数 =====
/** 订单支付截止时长（毫秒），默认 15 分钟 */
export const ORDER_PAY_DEADLINE_MS = 15 * 60 * 1000

/** 单会员同时在付订单上限（防占满库存） */
export const ORDER_PENDING_PAY_LIMIT = 5

// ===== 订单状态 =====
export const ORDER_STATUS = {
  PENDING_PAY: 'pending_pay',
  PAID: 'paid',
  CLOSED: 'closed',
  REFUND_PENDING: 'refund_pending',
  REFUNDED: 'refunded',
} as const

// ===== 工单状态 =====
export const CASE_STATUS = {
  OPEN: 'open',
  REFUNDING: 'refunding',
  RESOLVED_REFUNDED: 'resolved_refunded',
  REJECTED: 'rejected',
  CLOSED: 'closed',
} as const

/** 工单问题类型 */
export const CASE_ISSUE_TYPE = {
  INVALID: 'invalid',
  NOT_RECEIVED: 'not_received',
  OTHER: 'other',
} as const
