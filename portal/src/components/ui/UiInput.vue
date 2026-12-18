<!--
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 输入控件（InspiraUI 风格）：输入框 / 下拉 / 多行文本三形态；焦点时品牌色环呼吸
 * （UI/UX 重构设计 §4）
-->
<template>
  <input
    v-if="as !== 'select' && as !== 'textarea'"
    v-bind="$attrs"
    :value="modelValue"
    :type="type"
    :placeholder="placeholder"
    :maxlength="maxlength"
    :disabled="disabled"
    :class="cn(baseClasses, 'px-3', $attrs.class as string | undefined)"
    @input="onInput"
  >
  <select
    v-else-if="as === 'select'"
    v-bind="$attrs"
    :value="modelValue"
    :disabled="disabled"
    :class="cn(baseClasses, 'px-3', $attrs.class as string | undefined)"
    @change="onInput"
  >
    <slot />
  </select>
  <textarea
    v-else
    v-bind="$attrs"
    :value="modelValue"
    :placeholder="placeholder"
    :maxlength="maxlength"
    :rows="rows ?? 3"
    :class="cn(baseClasses, 'px-3 py-2', $attrs.class as string | undefined)"
    @input="onInput"
  />
</template>

<script setup lang="ts">
import { cn } from '@/lib/utils'

defineOptions({ name: 'UiInput', inheritAttrs: false })

withDefaults(defineProps<{
  modelValue?: string | number
  as?: 'input' | 'select' | 'textarea'
  type?: string
  placeholder?: string
  maxlength?: number | string
  rows?: number
  disabled?: boolean
}>(), {
  modelValue: '',
  as: 'input',
  type: 'text',
  placeholder: '',
  maxlength: undefined,
  rows: undefined,
})

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

function onInput(event: Event): void {
  emit('update:modelValue', (event.target as HTMLInputElement).value)
}

const baseClasses = [
  'h-10 w-full rounded-lg border border-border bg-card text-sm text-fg',
  'placeholder:text-muted/70',
  'transition-all duration-200',
  'focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none',
  'disabled:cursor-not-allowed disabled:opacity-50',
]
</script>
