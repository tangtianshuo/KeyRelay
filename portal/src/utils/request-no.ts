/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 买家请求标识生成：buy-<日期>-<随机>（下单幂等键，同标识重复提交服务端返回原单；提交前可手工改写）
 */

/** 生成下单请求标识：buy-YYYYMMDD-<6 位随机>，随机段补齐保证格式稳定 */
export function generateBuyRequestNo(): string {
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  const random = Math.random().toString(36).slice(2, 8).padEnd(6, '0')
  return `buy-${day}-${random}`
}
