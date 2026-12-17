import { describe, expect, it } from 'vitest'

import { formatCountdown, formatDateTime } from './datetime'

describe('倒计时文案', () => {
  it('不足一小时输出 mm:ss，跨小时输出 hh:mm:ss，非正数归零', () => {
    expect(formatCountdown(0)).toBe('00:00')
    expect(formatCountdown(-5)).toBe('00:00')
    expect(formatCountdown(65)).toBe('01:05')
    expect(formatCountdown(600.9)).toBe('10:00')
    expect(formatCountdown(3600)).toBe('01:00:00')
    expect(formatCountdown(3661)).toBe('01:01:01')
  })

  it('非有限数值（NaN 等）归零兜底', () => {
    expect(formatCountdown(Number.NaN)).toBe('00:00')
  })
})

describe('时间展示', () => {
  it('空值与非法时间显示占位符', () => {
    expect(formatDateTime(null)).toBe('—')
    expect(formatDateTime(undefined)).toBe('—')
    expect(formatDateTime('not-a-date')).toBe('—')
  })

  it('合法 ISO 时间输出非占位符文案', () => {
    expect(formatDateTime('2026-12-17T08:00:00Z')).not.toBe('—')
  })
})
