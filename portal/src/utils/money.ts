/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 金额换算工具：后端一律整数分，展示分转元、录入元转分（四舍五入到分）
 */

/** 分转元展示：null / undefined 显示占位符「—」（如未定价商品） */
export function formatCents(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) {
    return '—'
  }
  return (cents / 100).toFixed(2)
}

/** 元输入转整数分：非法输入返回 null（调用方据此给格式错误提示） */
export function parseYuanToCents(input: string): number | null {
  if (input.trim() === '') {
    return null
  }
  const value = Number(input)
  if (!Number.isFinite(value)) {
    return null
  }
  return Math.round(value * 100)
}
