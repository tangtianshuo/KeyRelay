/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 登录跳转工具：会话失效时整页跳转登录页并携回跳地址（BASE_URL 兼容 /portal/ 子路径部署）
 */

/** 会话失效跳转登录页：当前路径（含查询串）经 encode 后作为 redirect 回跳参数 */
export function redirectToLogin(): void {
  const base = import.meta.env.BASE_URL
  const current = `${window.location.pathname}${window.location.search}`
  window.location.href = `${base}login?redirect=${encodeURIComponent(current)}`
}
