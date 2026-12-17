/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 时间展示工具：ISO 时间 → 本地化文案、剩余秒数 → 倒计时文案（非法输入统一占位 / 归零）
 */

/** ISO 时间转本地展示；空值或非法值显示占位符（后端时间字段 JSON 序列化为字符串） */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) {
    return '—'
  }
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('zh-CN', { hour12: false })
}

/** 剩余秒数转倒计时文案：不足一小时 mm:ss，跨小时 hh:mm:ss；非正数归零（tabular 渲染交由样式） */
export function formatCountdown(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0
  const h = Math.floor(safe / 3600)
  const m = Math.floor((safe % 3600) / 60)
  const s = safe % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${String(h).padStart(2, '0')}:${mm}:${ss}` : `${mm}:${ss}`
}
