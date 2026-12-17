import { describe, expect, it } from 'vitest'

import { formatCents, parseYuanToCents } from './money'

describe('金额换算（整数分 ↔ 元）', () => {
  it('分转元保留两位小数，未定价（空值）显示占位符', () => {
    expect(formatCents(12345)).toBe('123.45')
    expect(formatCents(5)).toBe('0.05')
    expect(formatCents(0)).toBe('0.00')
    expect(formatCents(null)).toBe('—')
    expect(formatCents(undefined)).toBe('—')
  })

  it('元输入转整数分并四舍五入，空串与非法输入返回 null', () => {
    expect(parseYuanToCents('12.5')).toBe(1250)
    expect(parseYuanToCents('0.1')).toBe(10)
    expect(parseYuanToCents('12.345')).toBe(1235)
    expect(parseYuanToCents('0')).toBe(0)
    expect(parseYuanToCents('')).toBeNull()
    expect(parseYuanToCents('abc')).toBeNull()
  })
})
