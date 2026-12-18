<!--
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 全局 toast 渲染宿主（挂在 App 根部）：顶部居中滑入、自动消失（toast.ts 队列驱动）
-->
<template>
  <Teleport to="body">
    <div class="pointer-events-none fixed inset-x-0 top-4 z-[60] flex flex-col items-center gap-2">
      <AnimatePresence>
        <motion.div
          v-for="item in toast.state.items"
          :key="item.id"
          class="pointer-events-auto flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-sm shadow-lg"
          :initial="{ opacity: 0, y: -16 }"
          :animate="{ opacity: 1, y: 0 }"
          :exit="{ opacity: 0, y: -16 }"
          :transition="{ type: 'spring', stiffness: 400, damping: 32 }"
        >
          <span
            class="size-2 rounded-full"
            :class="{
              'bg-success': item.type === 'success',
              'bg-danger': item.type === 'error',
              'bg-warning': item.type === 'warning',
            }"
          />
          <span class="text-fg">{{ item.message }}</span>
        </motion.div>
      </AnimatePresence>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { AnimatePresence, motion } from 'motion-v'

import { toast } from './toast'

defineOptions({ name: 'UiToastHost' })
</script>
