<!--
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 取码弹层（Tailwind + UiDialog 体系；保留 portal-dialog / portal-mono 类作 e2e 选择器钩子）：
 * 调取码接口展示明文卡密（大号等宽 + 一键复制）与兑换 / 售后说明，警示请勿泄露；
 * 父级以 v-if 挂载，每次打开重新调接口（服务端幂等返回同一码），明文仅存内存态
-->
<template>
  <UiDialog :open="true" title="查看卡密" @close="emit('close')">
    <div class="portal-dialog">
      <p v-if="loading" class="text-sm text-muted">
        正在取码…
      </p>

      <template v-else-if="revealed">
        <p v-if="productTitle" class="mb-2 text-[13px] text-muted">
          {{ productTitle }}
        </p>
        <div class="portal-mono rounded-lg border border-border bg-bg p-4 text-center text-lg font-bold break-all text-fg">
          {{ revealed.key }}
        </div>
        <div class="mt-3 flex items-center gap-2">
          <UiButton size="sm" variant="primary" @click="copyKey">
            {{ copied ? '已复制' : '一键复制' }}
          </UiButton>
          <span v-if="copyError" class="text-xs text-danger">{{ copyError }}</span>
        </div>
        <div class="mt-3 rounded-lg bg-warning/10 px-3 py-2 text-xs text-warning">
          请勿泄露卡密：卡密等同资产，泄露导致的损失由持有人自行承担；如有异常请及时提交售后工单。
        </div>
        <section class="mt-3">
          <h3 class="mb-1 text-[13px] font-semibold text-muted">
            兑换说明
          </h3>
          <p class="m-0 text-sm text-fg">
            {{ revealed.usageNote }}
          </p>
        </section>
        <section v-if="revealed.afterSaleNote" class="mt-3">
          <h3 class="mb-1 text-[13px] font-semibold text-muted">
            售后说明
          </h3>
          <p class="m-0 text-sm text-fg">
            {{ revealed.afterSaleNote }}
          </p>
        </section>
      </template>

      <template v-else>
        <p class="rounded-lg bg-danger/10 px-3 py-2 text-xs text-danger">
          {{ error }}
        </p>
        <div class="mt-3 flex justify-end gap-2">
          <UiButton @click="emit('close')">
            关闭
          </UiButton>
          <UiButton variant="primary" @click="load">
            重试
          </UiButton>
        </div>
      </template>
    </div>
  </UiDialog>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

import { resolveErrorMessage } from '@/api/http'
import { revealOrderKey } from '@/api/store'
import type { RevealVo } from '@/api/store'
import UiButton from '@/components/ui/UiButton.vue'
import UiDialog from '@/components/ui/UiDialog.vue'

defineOptions({ name: 'KeyRevealDialog' })

const props = defineProps<{
  /** 取码目标订单号（本人已支付订单） */
  orderNo: string
  /** 商品标题（展示辅助，可省略） */
  productTitle?: string
}>()

const emit = defineEmits<{ close: [] }>()

const loading = ref(true)
const error = ref('')
/** 明文卡密与说明：仅内存态（关闭弹层即随组件卸载释放） */
const revealed = ref<RevealVo | null>(null)
const copied = ref(false)
const copyError = ref('')
let copiedTimer: ReturnType<typeof setTimeout> | undefined

/** 每次挂载重新调取码接口（重复查看服务端幂等返回同一码） */
async function load() {
  loading.value = true
  error.value = ''
  try {
    revealed.value = await revealOrderKey(props.orderNo)
  } catch (err) {
    revealed.value = null
    error.value = resolveErrorMessage(err, '取码失败，请稍后重试')
  } finally {
    loading.value = false
  }
}

/** 复制明文卡密到剪贴板：Clipboard API 失败（权限 / 非安全上下文）时提示手动复制 */
async function copyKey() {
  if (!revealed.value) {
    return
  }
  try {
    await navigator.clipboard.writeText(revealed.value.key)
    copyError.value = ''
    copied.value = true
    if (copiedTimer) {
      clearTimeout(copiedTimer)
    }
    copiedTimer = setTimeout(() => {
      copied.value = false
    }, 2000)
  } catch {
    copied.value = false
    copyError.value = '复制失败，请手动选中卡密复制'
  }
}

onMounted(() => {
  void load()
})

onBeforeUnmount(() => {
  if (copiedTimer) {
    clearTimeout(copiedTimer)
  }
})
</script>
