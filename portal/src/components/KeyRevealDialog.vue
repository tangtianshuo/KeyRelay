<!--
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 取码弹层：调取码接口展示明文卡密（大号等宽字体 + 一键复制）与兑换 / 售后说明，
 * 并警示请勿泄露；父级以 v-if 挂载，每次打开重新调接口（服务端幂等返回同一码），
 * 明文仅存内存态，绝不写入 localStorage / 日志 / 路由参数
-->
<template>
  <div class="portal-dialog-mask" @click.self="emit('close')">
    <div class="portal-dialog portal-key-dialog" role="dialog" aria-modal="true">
      <div class="portal-dialog-header">
        <h2 class="portal-dialog-title">
          查看卡密
        </h2>
        <button class="portal-dialog-close" type="button" aria-label="关闭" @click="emit('close')">
          ×
        </button>
      </div>
      <div class="portal-dialog-body">
        <p v-if="loading" class="portal-muted">
          正在取码…
        </p>

        <template v-else-if="revealed">
          <p v-if="productTitle" class="portal-muted">
            {{ productTitle }}
          </p>
          <div class="portal-key-value">
            {{ revealed.key }}
          </div>
          <div class="portal-key-actions">
            <button class="portal-button portal-button-sm" type="button" @click="copyKey">
              {{ copied ? '已复制' : '一键复制' }}
            </button>
            <span v-if="copyError" class="portal-field-error">{{ copyError }}</span>
          </div>
          <div class="portal-key-warning">
            请勿泄露卡密：卡密等同资产，泄露导致的损失由持有人自行承担；如有异常请及时提交售后工单。
          </div>
          <section class="portal-detail-note">
            <h3>兑换说明</h3>
            <p>{{ revealed.usageNote }}</p>
          </section>
          <section v-if="revealed.afterSaleNote" class="portal-detail-note">
            <h3>售后说明</h3>
            <p>{{ revealed.afterSaleNote }}</p>
          </section>
        </template>

        <template v-else>
          <p class="portal-alert portal-alert-danger">
            {{ error }}
          </p>
          <div class="portal-dialog-footer">
            <button class="portal-button portal-button-secondary" type="button" @click="emit('close')">
              关闭
            </button>
            <button class="portal-button" type="button" @click="load">
              重试
            </button>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

import { resolveErrorMessage } from '@/api/http'
import { revealOrderKey } from '@/api/store'
import type { RevealVo } from '@/api/store'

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
