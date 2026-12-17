/*
 * 作者: Harley-xk
 * 创建: 2026-09-28
 *
 * 描述: 展示格式化工具：毫秒时间戳或 ISO 时间字符串转日期时间文案、金额分转元文案
 */

/** 毫秒时间戳或 ISO 时间字符串 → yyyy-MM-dd HH:mm:ss（空值返回占位符） */
export function formatDateTime(timestamp: number | string | null | undefined): string {
  if (!timestamp) {
    return '-'
  }
  const date = new Date(timestamp)
  const pad = (value: number): string => String(value).padStart(2, '0')
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  )
}

/** ApphubTable / vxe-table 时间列通用 formatter（cellValue 为毫秒时间戳或 ISO 字符串，签名适配 vxe formatter） */
export function dateTimeFormatter({ cellValue }: { cellValue: number | string | null | undefined }): string {
  return formatDateTime(cellValue)
}

/** 金额整数分 → 元文案（固定两位小数；空值返回占位符） */
export function formatPrice(fen: number | null | undefined): string {
  if (fen === null || fen === undefined) {
    return '-'
  }
  return (fen / 100).toFixed(2)
}

/** ApphubTable / vxe-table 金额列通用 formatter（cellValue 为整数分，签名适配 vxe formatter） */
export function priceFormatter({ cellValue }: { cellValue: number | null | undefined }): string {
  return formatPrice(cellValue)
}
