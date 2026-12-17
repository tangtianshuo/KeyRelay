import { describe, expect, it } from 'vitest'

import {
  canPause,
  canPutOnSale,
  canSubmitReview,
  canTakeDown,
  isRedemptionEditable,
  productBadgeClass,
  productStatusText,
  supplierStatusText,
} from './product-status'

describe('商品状态映射', () => {
  it('七种商品状态均有中文文案与徽章配色，未知状态原样回显并归入中性灰', () => {
    for (const status of ['draft', 'pending', 'approved', 'on_sale', 'rejected', 'paused', 'off_sale']) {
      expect(productStatusText(status)).not.toBe(status)
      expect(productBadgeClass(status)).toMatch(/^portal-badge-/)
    }
    expect(productStatusText('unknown_state')).toBe('unknown_state')
    expect(productBadgeClass('unknown_state')).toBe('portal-badge-muted')
  })

  it('供应商状态均有中文文案，未知状态原样回显', () => {
    for (const status of ['none', 'pending', 'approved', 'rejected', 'disabled']) {
      expect(supplierStatusText(status)).not.toBe(status)
    }
    expect(supplierStatusText('unknown')).toBe('unknown')
  })
})

describe('商品行操作可用性（状态机契约守护）', () => {
  const matrix: Record<string, { submit: boolean, onSale: boolean, pause: boolean, takeDown: boolean }> = {
    draft: { submit: true, onSale: false, pause: false, takeDown: false },
    pending: { submit: false, onSale: false, pause: false, takeDown: false },
    approved: { submit: false, onSale: true, pause: false, takeDown: false },
    on_sale: { submit: false, onSale: false, pause: true, takeDown: true },
    rejected: { submit: true, onSale: false, pause: false, takeDown: false },
    paused: { submit: false, onSale: true, pause: false, takeDown: true },
    off_sale: { submit: false, onSale: false, pause: false, takeDown: false },
  }

  it('按状态机启用行操作：提交审核 / 上架恢复 / 暂停 / 下架', () => {
    for (const [status, expected] of Object.entries(matrix)) {
      expect(canSubmitReview(status)).toBe(expected.submit)
      expect(canPutOnSale(status)).toBe(expected.onSale)
      expect(canPause(status)).toBe(expected.pause)
      expect(canTakeDown(status)).toBe(expected.takeDown)
    }
  })

  it('兑换相关字段仅草稿与驳回态可编辑（其余状态服务端锁定，前端同步禁改）', () => {
    expect(isRedemptionEditable('draft')).toBe(true)
    expect(isRedemptionEditable('rejected')).toBe(true)
    for (const status of ['pending', 'approved', 'on_sale', 'paused', 'off_sale']) {
      expect(isRedemptionEditable(status)).toBe(false)
    }
  })
})
