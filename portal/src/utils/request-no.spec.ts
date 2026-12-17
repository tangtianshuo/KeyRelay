import { describe, expect, it } from 'vitest'

import { generateBuyRequestNo } from './request-no'

describe('下单请求标识生成', () => {
  it('格式为 buy-<8 位日期>-<6 位随机>，可直接作为下单幂等请求标识', () => {
    expect(generateBuyRequestNo()).toMatch(/^buy-\d{8}-[a-z0-9]{6}$/)
  })

  it('随机段补齐到 6 位且连续生成不重复', () => {
    const generated = Array.from({ length: 50 }, () => generateBuyRequestNo())
    expect(new Set(generated).size).toBe(50)
  })
})
