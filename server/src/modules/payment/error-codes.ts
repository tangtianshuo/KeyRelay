/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: payment 模块错误码常量表（模块段 008，段位登记表见 docs/指南/统一响应与异常处理设计.md）
 */
import { ErrorCode } from '../../common/errors/error-code'

/**
 * payment 模块（模块段 008）分域错误码。
 *
 * 子域划分：001 渠道 / 002 核对；
 * 数值 = 模块段 3 × 10^8 + 子域号 × 10^5 + 序号（如 800100001）。
 */
export const PaymentErrorCode = {
  // ===== 子域 001：渠道 =====
  /** 支付渠道暂不可用（未配置 / 未注册） */
  PAY_CHANNEL_UNAVAILABLE: new ErrorCode(800100001, '支付渠道暂不可用'),
  /** 模拟支付仅限非生产环境（mock-settle 端点生产 404 级拒绝） */
  PAY_MOCK_FORBIDDEN: new ErrorCode(800100002, '模拟支付仅限非生产环境'),
  /** 渠道通知报文非法（验签失败） */
  PAY_CALLBACK_INVALID: new ErrorCode(800100003, '支付通知报文非法'),
  // ===== 子域 002：核对 =====
  /** 收款信息与订单不符（金额 / 商户订单号 / 流水缺失） */
  PAY_VERIFY_MISMATCH: new ErrorCode(800200001, '收款信息与订单不符'),
} as const
