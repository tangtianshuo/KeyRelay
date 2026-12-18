<!--
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 按钮组件（InspiraUI 风格）：primary 变体带 shimmer 高光扫过动效，按压缩放反馈；
 * 变体 primary / secondary / ghost / danger，尺寸 sm / md / lg（UI/UX 重构设计 §4）
-->
<template>
  <button
    :type="type"
    :disabled="disabled || loading"
    :class="cn(
      'relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-lg font-medium',
      'transition-all duration-200 active:scale-[0.97]',
      'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
      'disabled:pointer-events-none disabled:opacity-50',
      sizeMap[size],
      variantMap[variant],
    )"
  >
    <!-- shimmer 高光（primary 专属：一道斜向光带周期扫过） -->
    <span
      v-if="variant === 'primary' && !disabled && !loading"
      class="pointer-events-none absolute inset-0 overflow-hidden rounded-lg"
    >
      <span class="absolute inset-y-0 w-1/3 animate-[ui-shimmer_2.8s_ease-in-out_infinite] bg-gradient-to-r from-transparent via-white/25 to-transparent" />
    </span>
    <span v-if="loading" class="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
    <slot />
  </button>
</template>

<script setup lang="ts">
import { cn } from '@/lib/utils'

defineOptions({ name: 'UiButton' })

withDefaults(defineProps<{
  type?: 'button' | 'submit'
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  disabled?: boolean
  loading?: boolean
}>(), {
  type: 'button',
  variant: 'secondary',
  size: 'md',
})

const sizeMap = {
  sm: 'h-8 px-3 text-[13px]',
  md: 'h-10 px-4 text-sm',
  lg: 'h-11 px-6 text-[15px]',
}

const variantMap = {
  primary: 'bg-primary text-primary-fg shadow-sm hover:brightness-110',
  secondary: 'border border-border bg-card text-fg hover:border-primary/50 hover:text-primary',
  ghost: 'text-fg hover:bg-primary-soft hover:text-primary',
  danger: 'bg-danger/10 text-danger hover:bg-danger/20',
}
</script>
