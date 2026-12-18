<!--
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 边框光束：一道品牌色光点沿卡片边框循环巡游（InspiraUI 招牌效果）——
 * 叠加于 relative 容器内使用，pointer-events-none 不干扰交互（UI/UX 重构设计 §5）
-->
<template>
  <div class="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
    <!-- 光束本体：品牌色发光点沿偏移路径巡游 -->
    <div
      class="absolute size-[60px] rounded-full blur-[2px]"
      :style="{
        offsetPath: `rect(0 auto 100% 0 round ${radius})`,
        animation: `ui-border-beam ${duration}s linear infinite`,
        background: 'var(--ui-primary)',
        boxShadow: '0 0 12px 2px var(--ui-primary)',
      }"
    />
  </div>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
  /** 圆角（与宿主卡片圆角一致，光束拐角顺滑） */
  radius?: string
  /** 一圈时长（秒） */
  duration?: number
}>(), {
  radius: '12px',
  duration: 5,
})
</script>
