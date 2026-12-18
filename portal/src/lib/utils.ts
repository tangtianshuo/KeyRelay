/*
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: UI 工具：cn() 条件类名合并（clsx + tailwind-merge——tailwind 类冲突按后者覆盖），
 * 全站 UI 组件集与页面共用（UI/UX 重构设计 §2）
 */
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}
