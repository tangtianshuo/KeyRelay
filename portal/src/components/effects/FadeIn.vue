<!--
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 入场动效：淡入 + 上移；stagger 模式（FadeInGroup 包裹）子项按索引交错入场
 * （InspiraUI 招牌列表入场，UI/UX 重构设计 §5）
-->
<template>
  <motion.div
    :initial="{ opacity: 0, y: 18 }"
    :while-in-view="{ opacity: 1, y: 0 }"
    :transition="{ duration: 0.55, delay: delay + (index ?? 0) * stagger, ease: 'easeOut' }"
    :in-view-options="{ once: true, margin: '-40px' }"
  >
    <slot />
  </motion.div>
</template>

<script setup lang="ts">
import { motion } from 'motion-v'

defineOptions({ name: 'FadeIn', inheritAttrs: false })

withDefaults(defineProps<{
  /** 组内索引（父级手动分配或经 FadeInGroup 派发） */
  index?: number
  /** 基础延迟（秒） */
  delay?: number
  /** 交错间隔（秒，stagger 模式生效） */
  stagger?: number
}>(), {
  index: 0,
  delay: 0,
  stagger: 0.08,
})
</script>
