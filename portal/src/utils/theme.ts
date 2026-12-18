/*
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 明暗主题切换（UI/UX 重构设计 §3）：localStorage 持久化 + html.dark class 生效；
 * 首次访问跟随系统偏好；SSR 无关（纯 SPA），读取容错（私有窗口 / 清存储场景回退明色）
 */
type ThemeMode = 'light' | 'dark'

const STORAGE_KEY = 'PORTAL_THEME'

export function getStoredTheme(): ThemeMode {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored === 'dark' || stored === 'light') {
      return stored
    }
  } catch {
    // 存储不可用：回退系统偏好
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

/** 应用主题到 html（.dark class 驱动 Tailwind dark 变体与语义变量切换） */
export function applyTheme(mode: ThemeMode): void {
  document.documentElement.classList.toggle('dark', mode === 'dark')
}

export function setTheme(mode: ThemeMode): void {
  applyTheme(mode)
  try {
    localStorage.setItem(STORAGE_KEY, mode)
  } catch {
    // 存储不可用：仅内存态生效
  }
}

/** 初始化（App 挂载时调用）：恢复存储或跟随系统，并监听系统偏好变化（无显式选择时跟随） */
export function initTheme(): void {
  applyTheme(getStoredTheme())
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener('change', (event) => {
    try {
      if (!localStorage.getItem(STORAGE_KEY)) {
        applyTheme(event.matches ? 'dark' : 'light')
      }
    } catch {
      // 存储不可用时同样跟随系统
    }
  })
}
