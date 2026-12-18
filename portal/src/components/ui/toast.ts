/*
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 全局 toast（UI/UX 重构设计 §4 UiMessage）：模块级响应式队列 + UiToastHost 渲染，
 * 顶部滑入自动消失；success / error / warning 三语义
 */
import { reactive } from 'vue'

export interface ToastItem {
  id: number
  type: 'success' | 'error' | 'warning'
  message: string
}

const state = reactive<{ items: ToastItem[] }>({ items: [] })
let seq = 0

function push(type: ToastItem['type'], message: string): void {
  const id = ++seq
  state.items.push({ id, type, message })
  setTimeout(() => dismiss(id), 3200)
}

function dismiss(id: number): void {
  const index = state.items.findIndex(item => item.id === id)
  if (index >= 0) {
    state.items.splice(index, 1)
  }
}

export const toast = {
  state,
  dismiss,
  success: (message: string) => push('success', message),
  error: (message: string) => push('error', message),
  warning: (message: string) => push('warning', message),
}
