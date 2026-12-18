<!--
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 侧滑抽屉（InspiraUI 风格）：motion-v 滑入过渡 + 遮罩模糊，右侧滑出，ESC 关闭
 * （UI/UX 重构设计 §4）
-->
<template>
  <Teleport to="body">
    <AnimatePresence>
      <motion.div
        v-if="open"
        class="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm"
        :initial="{ opacity: 0 }"
        :animate="{ opacity: 1 }"
        :exit="{ opacity: 0 }"
        :transition="{ duration: 0.2 }"
        @click.self="emit('close')"
      >
        <motion.div
          class="absolute inset-y-0 right-0 flex w-[520px] max-w-[92vw] flex-col border-l border-border bg-card shadow-2xl"
          :initial="{ x: '100%' }"
          :animate="{ x: 0 }"
          :exit="{ x: '100%' }"
          :transition="{ type: 'spring', stiffness: 320, damping: 34 }"
          role="dialog"
          aria-modal="true"
        >
          <div class="flex items-center justify-between border-b border-border px-5 py-3.5">
            <h3 class="m-0 text-base font-semibold text-fg">
              {{ title }}
            </h3>
            <button
              class="grid size-7 place-items-center rounded-lg text-muted transition hover:bg-primary-soft hover:text-primary"
              type="button"
              aria-label="关闭"
              @click="emit('close')"
            >
              ×
            </button>
          </div>
          <div class="min-h-0 flex-1 overflow-y-auto p-5">
            <slot />
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  </Teleport>
</template>

<script setup lang="ts">
import { AnimatePresence, motion } from 'motion-v'
import { onUnmounted, watch } from 'vue'

defineOptions({ name: 'UiDrawer' })

const props = defineProps<{
  open: boolean
  title?: string
}>()

const emit = defineEmits<{ close: [] }>()

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    emit('close')
  }
}
watch(() => props.open, (open) => {
  if (open) {
    window.addEventListener('keydown', onKeydown)
  } else {
    window.removeEventListener('keydown', onKeydown)
  }
})
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
</script>
