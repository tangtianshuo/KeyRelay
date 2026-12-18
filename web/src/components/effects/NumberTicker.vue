<!--
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 数字滚动：进入视口时从 0 滚动到目标值（弹簧缓动）——关键数字的强调表达
 * （UI/UX 重构设计 §5 NumberTicker）
-->
<template>
  <span class="font-mono-ui tabular-nums">{{ displayValue }}</span>
</template>

<script setup lang="ts">
import { animate } from 'motion-v'
import { onMounted, ref } from 'vue'

defineOptions({ name: 'NumberTicker' })

const props = defineProps<{
  value: number
  /** 小数位（折扣一位小数） */
  decimals?: number
  /** 时长（秒） */
  duration?: number
}>()

const displayValue = ref((0).toFixed(props.decimals ?? 0))

onMounted(() => {
  animate(0, props.value, {
    duration: props.duration ?? 1.2,
    ease: 'easeOut',
    onUpdate: (latest) => {
      displayValue.value = latest.toFixed(props.decimals ?? 0)
    },
  })
})
</script>
