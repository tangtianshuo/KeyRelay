<!--
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 卡片组件（InspiraUI 风格）：圆角 + 细边框 + hover 升起；可选鼠标跟随光斑（spotlight）
 * 与边框光束（border-beam）——重点卡片（报价卡 / 工作台核心卡）的招牌效果（UI/UX 重构设计 §4 / §5）
-->
<template>
  <div
    :class="cn(
      'relative rounded-xl border border-border bg-card transition-all duration-300',
      hoverable && 'hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg hover:shadow-primary/5',
      spotlight && 'group/spot overflow-hidden',
    )"
  >
    <!-- 鼠标跟随光斑：径向渐变随指针位置淡入 -->
    <div
      v-if="spotlight"
      class="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover/spot:opacity-100"
      :style="{ background: `radial-gradient(320px circle at ${spotX}px ${spotY}px, var(--ui-primary-soft), transparent 65%)` }"
      @mousemove="onMove"
    />
    <slot />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'

import { cn } from '@/lib/utils'

defineOptions({ name: 'UiCard' })

withDefaults(defineProps<{
  hoverable?: boolean
  spotlight?: boolean
}>(), {
  hoverable: false,
  spotlight: false,
})

const spotX = ref(0)
const spotY = ref(0)

function onMove(event: MouseEvent): void {
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  spotX.value = event.clientX - rect.left
  spotY.value = event.clientY - rect.top
}
</script>
