<!--
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 结算页（Tailwind 体系）：订单确认（商品 / 单价 / 请求标识防重复下单）→ 提交进入支付结果页；
 * 价格变动 / 售罄等服务端拒绝以业务文案展示
-->
<template>
  <main class="ui-container min-h-screen py-8">
    <div class="mx-auto max-w-xl">
      <button class="mb-4 text-[13px] text-muted hover:text-primary" type="button" @click="backHome">
        ← 返回首页
      </button>

      <p v-if="error" class="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
        {{ error }}
      </p>

      <UiCard v-if="product" class="p-6">
        <h1 class="mb-5 text-lg font-bold text-fg">
          确认订单
        </h1>
        <div class="flex flex-col gap-2.5 text-sm">
          <div class="flex justify-between">
            <span class="text-muted">商品</span>
            <span class="font-medium text-fg">{{ product.title }}</span>
          </div>
          <div class="flex justify-between">
            <span class="text-muted">规格</span>
            <span>{{ product.spec }}</span>
          </div>
          <div class="flex justify-between border-t border-dashed border-border pt-2.5">
            <span class="text-muted">应付金额</span>
            <span class="font-mono-ui text-lg font-black text-primary">¥{{ formatCents(product.retailPrice) }}</span>
          </div>
        </div>

        <label class="mt-5 block">
          <span class="mb-1.5 block text-[13px] font-medium text-muted">请求标识（防重复下单，自动生成可修改）</span>
          <UiInput v-model="requestNo" maxlength="64" placeholder="同标识重复提交返回原订单" />
        </label>

        <p v-if="submitError" class="mt-3 rounded-lg bg-danger/10 px-3 py-2 text-xs text-danger">
          {{ submitError }}
        </p>
        <UiButton
          variant="primary"
          size="lg"
          class="mt-4 w-full"
          :loading="submitting"
          @click="handleSubmit"
        >
          {{ submitting ? '提交中…' : '提交订单并支付' }}
        </UiButton>
      </UiCard>
    </div>
  </main>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { resolveErrorMessage } from '@/api/http'
import { createOrder, getStoreProduct } from '@/api/store'
import type { StoreProductVo } from '@/api/store'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import UiInput from '@/components/ui/UiInput.vue'
import { formatCents } from '@/utils/money'
import { generateBuyRequestNo } from '@/utils/request-no'

defineOptions({ name: 'OrderCheckout' })

const route = useRoute()
const router = useRouter()

const productId = String(route.params.id)

const product = ref<StoreProductVo | null>(null)
const loading = ref(true)
const error = ref('')
const requestNo = ref('')
const submitting = ref(false)
const submitError = ref('')

function backHome() {
  void router.push('/')
}

async function loadProduct() {
  loading.value = true
  error.value = ''
  try {
    product.value = await getStoreProduct(productId)
    // 请求标识：路由携入优先（如登录回跳后保持原标识），否则自动生成
    const preset = typeof route.query.requestNo === 'string' ? route.query.requestNo.trim() : ''
    requestNo.value = preset || generateBuyRequestNo()
  } catch (err) {
    error.value = resolveErrorMessage(err, '商品不存在或已下架，无法下单')
  } finally {
    loading.value = false
  }
}

async function handleSubmit() {
  submitError.value = ''
  const target = product.value
  if (!target) {
    return
  }
  const no = requestNo.value.trim()
  if (!no) {
    submitError.value = '请填写请求标识（防重复下单）'
    return
  }
  if (no.length > 64) {
    submitError.value = '请求标识最长 64 位'
    return
  }
  if (!target.inStock) {
    submitError.value = '商品已售罄，暂不可购买'
    return
  }
  submitting.value = true
  try {
    const created = await createOrder({
      productId: target.id,
      expectedPrice: target.retailPrice,
      channel: 'mock',
      requestNo: no,
    })
    await router.replace(`/pay/${created.orderNo}`)
  } catch (err) {
    // 价格变动 / 售罄等服务端拒绝以业务文案展示，买家可返回详情重新确认
    submitError.value = resolveErrorMessage(err, '下单失败，请稍后重试')
  } finally {
    submitting.value = false
  }
}

onMounted(() => {
  void loadProduct()
})
</script>
