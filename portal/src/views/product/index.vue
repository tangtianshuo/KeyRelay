<!--
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 商品详情页（公开可看）：完整展示门展字段 + 兑换说明 + 售后条件 + 价格与库存提示；
 * 「立即购买」未登录跳登录（携回跳地址），已登录弹下单确认层后进结算页
-->
<template>
  <div class="portal-page">
    <PortalHeader />

    <main class="portal-main portal-container">
      <h1 class="portal-page-title">
        商品详情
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

      <template v-else-if="product">
        <div class="portal-card">
          <div class="portal-detail-head">
            <span class="portal-badge portal-badge-info">{{ product.category }}</span>
            <span :class="['portal-badge', product.inStock ? 'portal-badge-success' : 'portal-badge-muted']">
              {{ product.inStock ? '有货' : '售罄' }}
            </span>
          </div>
          <h2 class="portal-detail-title">
            {{ product.title }}
          </h2>
          <p v-if="product.summary" class="portal-detail-summary">
            {{ product.summary }}
          </p>

          <div class="portal-detail-price-row">
            <span class="portal-price portal-price-lg">¥{{ formatCents(product.retailPrice) }}</span>
            <span class="portal-muted">供应商：{{ product.supplierName || '—' }}</span>
          </div>

          <dl class="portal-detail-meta">
            <div>
              <dt>规格</dt>
              <dd>{{ product.spec }}</dd>
            </div>
            <div v-if="product.region">
              <dt>适用地区</dt>
              <dd>{{ product.region }}</dd>
            </div>
            <div>
              <dt>分类</dt>
              <dd>{{ product.category }}</dd>
            </div>
          </dl>

          <section class="portal-detail-note">
            <h3>兑换说明</h3>
            <p>{{ product.usageNote }}</p>
          </section>
          <section v-if="product.afterSaleNote" class="portal-detail-note">
            <h3>售后条件</h3>
            <p>{{ product.afterSaleNote }}</p>
          </section>

          <div class="portal-detail-actions">
            <button
              class="portal-button"
              type="button"
              :disabled="!product.inStock"
              @click="handleBuy"
            >
              {{ product.inStock ? '立即购买' : '已售罄' }}
            </button>
            <span class="portal-field-hint">
              下单后将为您预留一枚卡密，请在支付时限内完成支付
            </span>
          </div>
        </div>
      </template>
    </main>

    <footer class="portal-footer">
      <p class="portal-footer-text">
        © 2026 KeyRelay · 备案号占位
      </p>
    </footer>

    <!-- ===== 下单确认弹层（已登录） ===== -->
    <div v-if="confirmVisible && product" class="portal-dialog-mask" @click.self="closeConfirm">
      <div class="portal-dialog" role="dialog" aria-modal="true">
        <div class="portal-dialog-header">
          <h2 class="portal-dialog-title">
            确认下单
          </h2>
          <button class="portal-dialog-close" type="button" aria-label="关闭" @click="closeConfirm">
            ×
          </button>
        </div>
        <div class="portal-dialog-body">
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
              <span>应付金额</span>
              <span class="portal-price">¥{{ formatCents(product.retailPrice) }}</span>
            </div>
          </div>
          <p class="portal-field-hint">
            提交后将为您预留一枚卡密并进入支付；超时未支付订单将自动关闭并释放卡密。
          </p>
          <div class="portal-dialog-footer">
            <button class="portal-button portal-button-secondary" type="button" @click="closeConfirm">
              再想想
            </button>
            <button class="portal-button" type="button" @click="goCheckout">
              去支付
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { resolveErrorMessage } from '@/api/http'
import { getStoreProduct } from '@/api/store'
import type { StoreProductVo } from '@/api/store'
import PortalHeader from '@/components/PortalHeader.vue'
import { useAuthStore } from '@/stores/auth'
import { formatCents } from '@/utils/money'

defineOptions({ name: 'ProductDetail' })

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const productId = String(route.params.id)

const product = ref<StoreProductVo | null>(null)
const loading = ref(true)
const error = ref('')
const confirmVisible = ref(false)

async function loadProduct() {
  loading.value = true
  error.value = ''
  try {
    product.value = await getStoreProduct(productId)
  } catch (err) {
    error.value = resolveErrorMessage(err, '商品不存在或已下架')
  } finally {
    loading.value = false
  }
}

function backHome() {
  void router.push('/')
}

/** 购买入口：未登录先去登录（携回跳地址），已登录弹下单确认层 */
function handleBuy() {
  if (!product.value?.inStock) {
    return
  }
  if (!authStore.isLoggedIn) {
    void router.push({ path: '/login', query: { redirect: route.fullPath } })
    return
  }
  confirmVisible.value = true
}

function closeConfirm() {
  confirmVisible.value = false
}

function goCheckout() {
  if (!product.value) {
    return
  }
  confirmVisible.value = false
  void router.push(`/checkout/${product.value.id}`)
}

onMounted(() => {
  // 兜底恢复会话内存态（守卫已覆盖常规导航，此处对齐直链场景的购买判定）
  authStore.loadSession()
  void loadProduct()
})
</script>
