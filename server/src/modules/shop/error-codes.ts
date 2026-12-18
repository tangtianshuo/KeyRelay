/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: shop 模块错误码常量表（模块段 007，段位登记表见 docs/指南/统一响应与异常处理设计.md）
 */
import { ErrorCode } from '../../common/errors/error-code'

/**
 * shop 模块（模块段 007）分域错误码。
 *
 * 子域划分：001 供应商 / 002 商品 / 003 导入批次 / 004 卡密 / 005 订单 / 006 售后工单 / 007 模型库 / 008 报价 / 009 询价；
 * 数值 = 模块段 3 × 10^8 + 子域号 × 10^5 + 序号（如 700100001）。
 */
export const ShopErrorCode = {
  // ===== 子域 001：供应商 =====
  /** 供应商不存在 */
  SUPPLIER_NOT_EXISTS: new ErrorCode(700100001, '供应商不存在'),
  /** 已存在供应商主体（账号已开通，一个会员至多一份） */
  SUPPLIER_ALREADY_EXISTS: new ErrorCode(700100002, '该账号已开通供应商功能'),
  /** 供应商主体已暂停（只读：报价禁改禁新增，恢复后可用） */
  SUPPLIER_SUSPENDED: new ErrorCode(700100003, '供应商主体已暂停，请联系平台恢复后再操作'),
  /** 供应商联系方式缺失（后台至少保留一项，公开页不下发） */
  SUPPLIER_CONTACT_REQUIRED: new ErrorCode(700100004, '联系方式至少保留一项（手机号 / 邮箱 / 微信等）'),
  /** 供应商注册联系方式缺失（注册时手机号 / 邮箱至少一项） */
  SUPPLIER_REGISTER_CONTACT_REQUIRED: new ErrorCode(700100005, '注册须填写手机号或邮箱（至少一项，用于接收平台通知）'),
  /** 售卖能力取值非法（枚举外取值） */
  SUPPLIER_CAPABILITY_INVALID: new ErrorCode(700100006, '售卖能力取值非法'),
  /** 预付 / 账期结算参数不完整 */
  SUPPLIER_SETTLE_PARAM_INVALID: new ErrorCode(700100007, '结算方式参数不完整'),
  /** 专票税率缺失 */
  SUPPLIER_INVOICE_RATE_REQUIRED: new ErrorCode(700100008, '开专票须填写税率'),
  // ===== 子域 002：商品 =====
  /** 商品不存在 */
  PRODUCT_NOT_EXISTS: new ErrorCode(700200001, '商品不存在'),
  /** 非本人商品（供应商只能操作自有商品） */
  PRODUCT_NOT_OWNED: new ErrorCode(700200002, '商品不存在'),
  /** 当前状态下不允许该操作（状态机违例） */
  PRODUCT_STATUS_FORBIDDEN: new ErrorCode(700200003, '商品当前状态不允许该操作'),
  /** 兑换相关字段仅草稿 / 驳回态可改 */
  PRODUCT_REDEMPTION_LOCKED: new ErrorCode(700200004, '兑换相关字段当前状态不可修改'),
  /** 商品仍在售（删除 / 停用前置校验） */
  PRODUCT_ON_SALE: new ErrorCode(700200005, '在售商品不可执行该操作，请先下架'),
  /** 零售价非法（审核定价须为正整数分） */
  PRODUCT_PRICE_INVALID: new ErrorCode(700200006, '零售价非法'),
  /** 商品未过审不可上架 */
  PRODUCT_NOT_APPROVED: new ErrorCode(700200007, '商品尚未通过审核，不可上架'),
  // ===== 子域 003：导入批次 =====
  /** 批次请求号已使用（幂等拒绝，返回原批次结果） */
  BATCH_REQUEST_NO_CONFLICT: new ErrorCode(700300001, '批次请求号已使用'),
  /** 批次不存在 */
  BATCH_NOT_EXISTS: new ErrorCode(700300002, '导入批次不存在'),
  // ===== 子域 004：卡密 =====
  /** 卡密行格式非法（导入返回失败行） */
  KEY_LINE_INVALID: new ErrorCode(700400001, '卡密行格式非法'),
  /** 卡密与既有库重复（同兑换体系内指纹冲突，导入返回失败行） */
  KEY_DUPLICATED: new ErrorCode(700400002, '卡密与已有库存重复'),
  /** 无可用卡密（售罄） */
  KEY_NO_AVAILABLE: new ErrorCode(700400003, '商品已售罄'),
  // ===== 子域 005：订单 =====
  /** 订单不存在 */
  ORDER_NOT_EXISTS: new ErrorCode(700500001, '订单不存在'),
  /** 非本人订单（买家侧越权统一文案，不泄露订单存在性） */
  ORDER_NOT_OWNED: new ErrorCode(700500002, '订单不存在'),
  /** 请求标识重复（防重复下单；同标识不同参数拒绝） */
  ORDER_REQUEST_NO_CONFLICT: new ErrorCode(700500003, '请求标识已使用，请勿重复下单'),
  /** 价格已变动（expectedPrice 与当前零售价不符） */
  ORDER_PRICE_CHANGED: new ErrorCode(700500004, '商品价格已变动，请重新确认'),
  /** 商品当前不可购买（下架 / 暂停 / 未过审） */
  ORDER_PRODUCT_NOT_ORDERABLE: new ErrorCode(700500005, '商品当前不可购买'),
  /** 在付订单达到上限 */
  ORDER_PENDING_LIMIT: new ErrorCode(700500006, '在付订单已达上限，请先完成或等待关闭'),
  /** 订单状态不允许该操作（状态机违例） */
  ORDER_STATUS_FORBIDDEN: new ErrorCode(700500007, '订单当前状态不允许该操作'),
  /** 取码资格不满足（未支付 / 已退款等） */
  ORDER_REVEAL_FORBIDDEN: new ErrorCode(700500008, '订单当前不可取码'),
  // ===== 子域 006：售后工单 =====
  /** 工单不存在 */
  CASE_NOT_EXISTS: new ErrorCode(700600001, '工单不存在'),
  /** 已有进行中的工单（防重复开单） */
  CASE_ALREADY_OPEN: new ErrorCode(700600002, '该订单已有处理中的售后工单'),
  /** 工单状态不允许该操作 */
  CASE_STATUS_FORBIDDEN: new ErrorCode(700600003, '工单当前状态不允许该操作'),
  // ===== 子域 007：模型库 =====
  /** 模型不存在（报价引用校验） */
  MODEL_NOT_EXISTS: new ErrorCode(700700001, '模型不存在或已下架'),
  /** 模型重复（同厂商同标识唯一） */
  MODEL_DUPLICATED: new ErrorCode(700700002, '该厂商下已存在同名模型'),
  // ===== 子域 008：报价 =====
  /** 报价不存在（含越权访问统一文案，不泄露存在性） */
  QUOTE_NOT_EXISTS: new ErrorCode(700800001, '报价不存在'),
  /** 同五元组报价已存在（供应商×模型×来源×云厂商×版本唯一） */
  QUOTE_DUPLICATED: new ErrorCode(700800002, '同一模型、来源与版本下已有报价，请直接修改原报价'),
  /** 引用的模型不存在或已下架 */
  QUOTE_MODEL_INVALID: new ErrorCode(700800003, '模型不存在或已下架，请重新选择'),
  /** 折扣超出边界（千分比 1~1000） */
  QUOTE_DISCOUNT_INVALID: new ErrorCode(700800004, '折扣须在 0.1 折至原价之间'),
  /** 云厂商缺失（来源为云厂商时必填） */
  QUOTE_CLOUD_VENDOR_REQUIRED: new ErrorCode(700800005, '来源为云厂商时须填写云厂商名称'),
  /** 当前状态不允许该操作（暂停态改价、过期态直接重新上架等） */
  QUOTE_STATUS_FORBIDDEN: new ErrorCode(700800006, '报价当前状态不允许该操作'),
  /** 有效期非法（须晚于当前时刻） */
  QUOTE_VALID_UNTIL_INVALID: new ErrorCode(700800007, '报价有效期须晚于当前时间'),
  // ===== 子域 009：询价 =====
  /** 报价当前不可询（暂停 / 过期 / 供应商主体非在售） */
  INQUIRY_QUOTE_NOT_OPEN: new ErrorCode(700900001, '该报价当前不可询价，请选择其他在售报价'),
  /** 24h 内重复询价（同会员同报价存在进行中询价单） */
  INQUIRY_DUPLICATED: new ErrorCode(700900002, '您对该报价已有处理中的询价单，请勿重复提交'),
  /** 联系方式缺失（微信 / 手机 / 邮箱至少一项） */
  INQUIRY_CONTACT_REQUIRED: new ErrorCode(700900003, '联系方式至少填写一项（微信 / 手机 / 邮箱）'),
  /** 询价单不存在（含越权访问统一文案） */
  INQUIRY_NOT_EXISTS: new ErrorCode(700900004, '询价单不存在'),
  /** 询价单状态不允许该操作（状态机违例 / 已交付不可关闭） */
  INQUIRY_STATUS_FORBIDDEN: new ErrorCode(700900005, '询价单当前状态不允许该操作'),
  /** 关闭原因缺失（流失必填） */
  INQUIRY_CLOSE_REASON_REQUIRED: new ErrorCode(700900006, '关闭询价单须填写原因'),
  /** 交付参数缺失（key / 折扣等） */
  INQUIRY_DELIVER_PARAM_INVALID: new ErrorCode(700900007, '交付参数不完整'),
} as const
