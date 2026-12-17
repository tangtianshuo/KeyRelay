import { describe, expect, it } from 'vitest'

import { caseIssueTypeText, caseStatusText, orderBadgeClass, orderStatusText } from './order-status'

describe('订单状态映射', () => {
  it('五种订单状态均有中文文案（与商城核心设计 §2.5 的映射契约一致）', () => {
    expect(orderStatusText('pending_pay')).toBe('待支付')
    expect(orderStatusText('paid')).toBe('已完成')
    expect(orderStatusText('closed')).toBe('已关闭')
    expect(orderStatusText('refund_pending')).toBe('退款处理中')
    expect(orderStatusText('refunded')).toBe('已退款')
  })

  it('未知订单状态原样回显，后端新增状态时前端不致空白', () => {
    expect(orderStatusText('future_state')).toBe('future_state')
    expect(orderBadgeClass('future_state')).toBe('portal-badge-muted')
  })
})

describe('工单状态与问题类型映射', () => {
  it('五种工单状态均有中文文案（与商城核心设计 §2.7 的映射契约一致）', () => {
    expect(caseStatusText('open')).toBe('待处理')
    expect(caseStatusText('refunding')).toBe('退款核对中')
    expect(caseStatusText('resolved_refunded')).toBe('已退款')
    expect(caseStatusText('rejected')).toBe('已驳回')
    expect(caseStatusText('closed')).toBe('已关闭')
  })

  it('三种问题类型均有中文文案，未知类型原样回显', () => {
    expect(caseIssueTypeText('invalid')).toBe('码无效')
    expect(caseIssueTypeText('not_received')).toBe('未收到')
    expect(caseIssueTypeText('other')).toBe('其他')
    expect(caseIssueTypeText('unknown')).toBe('unknown')
  })
})
