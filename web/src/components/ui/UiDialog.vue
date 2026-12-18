<!--
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 弹窗组件（InspiraUI 风格）：motion-v 进出场（缩放 + 淡入）、遮罩模糊、ESC 关闭
 * （UI/UX 重构设计 §4）
-->
<template>
  <Teleport to="body">
    <AnimatePresence>
      <motion.div
        v-if="open"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
        :initial="{ opacity: 0 }"
        :animate="{ opacity: 1 }"
        :exit="{ opacity: 0 }"
        :transition="{ duration: 0.2 }"
        @click.self="emit('close')"
      >
        <motion.div
          class="w-full rounded-xl border border-border bg-card p-5 shadow-2xl"
          :class="wide ? 'max-w-2xl' : 'max-w-md'"
          :initial="{ opacity: 0, scale: 0.95, y: 12 }"
          :animate="{ opacity: 1, scale: 1, y: 0 }"
          :exit="{ opacity: 0, scale: 0.95, y: 12 }"
          :transition="{ type: 'spring', stiffness: 380, damping: 30 }"
          role="dialog"
          aria-modal="true"
        >
          <h3 class="mb-4 text-base font-semibold text-fg">
            {{ title }}
          </h3>
          <slot />
        </motion.div>
      </motion.div>
    </AnimatePresence>
  </Teleport>
</template>

<script setup lang="ts">
import { AnimatePresence, motion } from 'motion-v'
import { onUnmounted, watch } from 'vue'

defineOptions({ name: 'UiDialog' })

const props = withDefaults(defineProps<{
  open: boolean
  title?: string
  wide?: boolean
}>(), {
  title: '',
})

const emit = defineEmits<{ close: [] }>()

// ESC 关闭（打开期间监听，关闭即解绑）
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
