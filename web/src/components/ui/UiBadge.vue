<!--
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 状态徽章（InspiraUI 风格）：success / warning / danger / info / neutral 五语义，
 * 圆角胶囊 + 语义点（UI/UX 重构设计 §4）
-->
<template>
  <span
    :class="cn(
      'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
      variantMap[variant],
    )"
  >
    <span class="size-1.5 rounded-full bg-current" />
    <slot />
  </span>
</template>

<script setup lang="ts">
import { cn } from '@/lib/utils'

defineOptions({ name: 'UiBadge' })

withDefaults(defineProps<{
  variant?: 'success' | 'warning' | 'danger' | 'info' | 'neutral'
}>(), {
  variant: 'neutral',
})

const variantMap = {
  success: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  warning: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  danger: 'bg-red-500/10 text-red-600 dark:text-red-400',
  info: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
  neutral: 'bg-muted/10 text-muted',
}
</script>
