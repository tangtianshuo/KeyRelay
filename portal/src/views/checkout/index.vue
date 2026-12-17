<!--
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 下单确认与支付页：商品摘要 + 应付价格（expectedPrice 取详情接口当前零售价）+
 * 支付渠道（M2 仅 mock 演练渠道）+ 幂等请求标识（自动生成 buy-<日期>-<随机>，可改）→
 * 提交下单 → 跳支付结果页（价格以服务端重查为准，变动即拒绝并提示）
-->
<template>
  <div class="portal-page">
    <PortalHeader />

    <main class="portal-main portal-container">
      <h1 class="portal-page-title">
        确认下单
      </h1>

      <div v-if="loading" class="portal-empty">
        <p class="portal-empty-text">
          加载中…
        </p>
      </div>

      <div v-else-if="error" class="portal-card">
        <p class="portal-alert portal-alert-danger">
          {{ error }}
        </p>
        <button class="portal-button portal-button-secondary" type="button" @click="backHome">
          返回首页
        </button>
      </div>

      <form v-else-if="product" class="portal-card portal-checkout" novalidate @submit.prevent="handleSubmit">
        <h2 class="portal-section-title">
          商品摘要
        </h2>
        <div class="portal-checkout-rows">
          <div class="portal-checkout-row">
            <span>商品</span>
            <strong>{{ product.title }}</strong>
          </div>
          <div class="portal-checkout-row">
            <span>规格</span>
            <span>{{ product.spec }}</span>
          </div>
          <div class="portal-checkout-row">
            <span>供应商</span>
            <span>{{ product.supplierName || '—' }}</span>
          </div>
          <div class="portal-checkout-row">
            <span>应付金额</span>
            <span class="portal-price portal-price-lg">¥{{ formatCents(product.retailPrice) }}</span>
          </div>
          <div class="portal-checkout-row">
            <span>支付渠道</span>
            <span class="portal-checkout-channel">
              <span class="portal-badge portal-badge-info">模拟支付</span>
              <span class="portal-field-hint">演练渠道，M2 阶段用于走通交易链路</span>
            </span>
          </div>
        </div>

        <div class="portal-field">
          <label class="portal-field-label" for="checkout-request-no">请求标识 <span class="portal-required">*</span></label>
          <input
            id="checkout-request-no"
            v-model.trim="requestNo"
            class="portal-input"
            type="text"
            maxlength="64"
          >
          <p class="portal-field-hint">
            防重复下单标识（已自动生成，可修改）：同一标识重复提交返回原订单，不会重复扣减库存。
          </p>
        </div>

        <p v-if="submitError" class="portal-alert portal-alert-danger">
          {{ submitError }}
        </p>

        <div class="portal-detail-actions">
          <button class="portal-button" type="submit" :disabled="!product.inStock || submitting">
            {{ product.inStock ? (submitting ? '提交中…' : `提交订单并支付 ¥${formatCents(product.retailPrice)}`) : '已售罄' }}
          </button>
          <button class="portal-button portal-button-secondary" type="button" @click="backHome">
            返回
          </button>
        </div>
        <p v-if="!product.inStock" class="portal-field-hint">
          商品已售罄，暂不可购买；可稍后再来或浏览其他商品。
        </p>
      </form>
    </main>

    <footer class="portal-footer">
      <p class="portal-footer-text">
        © 2026 KeyRelay · 备案号占位
      </p>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { resolveErrorMessage } from '@/api/http'
import { createOrder, getStoreProduct } from '@/api/store'
import type { StoreProductVo } from '@/api/store'
import PortalHeader from '@/components/PortalHeader.vue'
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
