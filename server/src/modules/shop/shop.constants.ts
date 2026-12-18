/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: shop 模块常量：供应商 / 报价 / 模型 / 商品 / 卡密 / 批次状态机取值与导入域参数
 * （商城核心设计 §2；供应商端重新设计（报价分发模式）§4）
 */

// ===== 供应商状态（v2 报价分发模式：审核制闸门后移，管理员只剩暂停 / 拉黑）=====
export const SUPPLIER_STATUS = {
  /** 在售：全功能（报价增改、大厅展示） */
  ACTIVE: 'active',
  /** 暂停：登录只读，报价禁改禁新增，大厅灰显下架 */
  SUSPENDED: 'suspended',
  /** 拉黑：登录拒绝（会员同步禁用、会话吊销），全部报价下架 */
  BLACKLISTED: 'blacklisted',
} as const

/** 供应商售卖能力：官 key 来源类型 */
export const SUPPLIER_SOURCE_TYPE = {
  DIRECT: 'direct',
  CLOUD: 'cloud',
} as const

/** 供应商售卖能力：版本维度 */
export const SUPPLIER_VERSION = {
  CN: 'cn',
  OVERSEAS: 'overseas',
  BOTH: 'both',
} as const

/** 交付时效取值 */
export const SUPPLIER_LEAD_TIME = {
  INSTANT: 'instant',
  HOUR_1: '1h',
  SAME_DAY: 'sameday',
  DAY_1_3: '1_3d',
  SCHEDULED: 'scheduled',
} as const

/** 开票类型 */
export const SUPPLIER_INVOICE_TYPE = {
  NONE: 'none',
  NORMAL: 'normal',
  SPECIAL: 'special',
} as const

/** 结算方式 */
export const SUPPLIER_SETTLE_MODE = {
  CASH: 'cash',
  PREPAY: 'prepay',
  CREDIT: 'credit',
} as const

// ===== 报价状态 =====
export const QUOTE_STATUS = {
  ACTIVE: 'active',
  PAUSED: 'paused',
  EXPIRED: 'expired',
} as const

/** 报价来源类型（报价级：原厂 / 云厂商） */
export const QUOTE_SOURCE_TYPE = {
  DIRECT: 'direct',
  CLOUD: 'cloud',
  /** 管理员代录标识（created_by_type） */
  SUPPLIER: 'supplier',
  ADMIN: 'admin',
} as const

/** 报价版本维度（国内 / 海外——与供应商「海外可用」是两个独立维度） */
export const QUOTE_REGION = {
  CN: 'cn',
  OVERSEAS: 'overseas',
} as const

/** 报价折扣边界（千分比：1 = 0.1 折，1000 = 原价） */
export const QUOTE_DISCOUNT_MIN_PERMILLE = 1
export const QUOTE_DISCOUNT_MAX_PERMILLE = 1000

/** 报价默认有效期（天） */
export const QUOTE_DEFAULT_VALID_DAYS = 30

// ===== 模型状态 =====
export const MODEL_STATUS = {
  ACTIVE: 'active',
  OFF: 'off',
} as const

// ===== 询价单状态（沿链前进或关闭，不回退——报价大厅与询价单设计 §4）=====
export const INQUIRY_STATUS = {
  PENDING: 'pending',
  CONTACTED: 'contacted',
  QUOTED: 'quoted',
  PAID: 'paid',
  DELIVERED: 'delivered',
  COMPLETED: 'completed',
  CLOSED: 'closed',
} as const

/** 状态推进的合法前驱（deliver 单独走交付事务） */
export const INQUIRY_NEXT_STATUS: Record<string, string> = {
  [INQUIRY_STATUS.PENDING]: INQUIRY_STATUS.CONTACTED,
  [INQUIRY_STATUS.CONTACTED]: INQUIRY_STATUS.QUOTED,
  [INQUIRY_STATUS.QUOTED]: INQUIRY_STATUS.PAID,
  [INQUIRY_STATUS.DELIVERED]: INQUIRY_STATUS.COMPLETED,
}

/** 询价进行中状态（24h 去重口径：同会员同报价存在其一即拒绝重复提交） */
export const INQUIRY_OPEN_STATUS: readonly string[] = [
  INQUIRY_STATUS.PENDING,
  INQUIRY_STATUS.CONTACTED,
  INQUIRY_STATUS.QUOTED,
  INQUIRY_STATUS.PAID,
]

/** 询价关闭原因选项（流失必填） */
export const INQUIRY_CLOSE_REASONS = ['价格不合适', '已从别处买', '需求取消', '联系不上'] as const

/** 改价审计事件（shop_event.biz_type 取值） */
export const SHOP_EVENT_BIZ_TYPE_QUOTE = 'quote'

/** 询价域事件（shop_event.biz_type 取值） */
export const SHOP_EVENT_BIZ_TYPE_INQUIRY = 'inquiry'

// ===== 商品状态（自营特例模式，保留不变）=====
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
