<!--
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 商品详情页（Tailwind + 动效体系）：展示字段 + 兑换说明 + 售后条件 + 库存提示；
 * 购买入口未登录跳登录（回跳），已登录弹下单确认层（自营商品购买链路）
-->
<template>
  <main class="ui-container min-h-screen py-8">
    <button class="mb-4 text-[13px] text-muted hover:text-primary" type="button" @click="backHome">
      ← 返回首页
    </button>

    <p v-if="error" class="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
      {{ error }}
    </p>

    <FadeIn v-if="product">
      <UiCard spotlight class="p-6">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 class="m-0 text-xl font-bold text-fg">
              {{ product.title }}
            </h1>
            <div class="mt-1.5 flex flex-wrap gap-1.5">
              <UiBadge>{{ product.category }}</UiBadge>
              <UiBadge>{{ product.spec }}</UiBadge>
              <UiBadge v-if="product.region">
                {{ product.region }}
              </UiBadge>
              <UiBadge :variant="product.inStock ? 'success' : 'danger'">
                {{ product.inStock ? '有货' : '售罄' }}
              </UiBadge>
            </div>
          </div>
          <div class="font-mono-ui text-3xl font-black text-primary">
            ¥{{ formatCents(product.retailPrice) }}
          </div>
        </div>

        <div class="mt-5 grid gap-4 border-t border-dashed border-border pt-5 text-sm md:grid-cols-2">
          <div>
            <h3 class="mb-1 text-[13px] font-semibold text-muted">
              兑换说明
            </h3>
            <p class="m-0 whitespace-pre-wrap text-fg">
              {{ product.usageNote }}
            </p>
          </div>
          <div v-if="product.afterSaleNote">
            <h3 class="mb-1 text-[13px] font-semibold text-muted">
              售后条件
            </h3>
            <p class="m-0 whitespace-pre-wrap text-fg">
              {{ product.afterSaleNote }}
            </p>
          </div>
        </div>

        <div class="mt-6 flex items-center justify-between">
          <span class="text-[13px] text-muted">供应商：{{ product.supplierName }}</span>
          <UiButton variant="primary" size="lg" :disabled="!product.inStock" @click="handleBuy">
            {{ product.inStock ? '立即购买' : '暂无库存' }}
          </UiButton>
        </div>
      </UiCard>
    </FadeIn>

    <!-- 下单确认弹层 -->
    <UiDialog :open="confirmVisible" title="确认下单" @close="closeConfirm">
      <div v-if="product" class="flex flex-col gap-2 text-sm">
        <div class="flex justify-between">
          <span class="text-muted">商品</span>
          <span class="font-medium text-fg">{{ product.title }}</span>
        </div>
        <div class="flex justify-between">
          <span class="text-muted">规格</span>
          <span>{{ product.spec }}</span>
        </div>
        <div class="flex justify-between">
          <span class="text-muted">单价</span>
          <span class="font-mono-ui font-bold text-primary">¥{{ formatCents(product.retailPrice) }}</span>
        </div>
        <p class="m-0 rounded-lg bg-warning/10 px-3 py-2 text-xs text-warning">
          前往结算页提交订单并支付（演练渠道可模拟支付）
        </p>
        <div class="mt-2 flex justify-end gap-2">
          <UiButton @click="closeConfirm">
            取消
          </UiButton>
          <UiButton variant="primary" @click="goCheckout">
            去支付
          </UiButton>
        </div>
      </div>
    </UiDialog>
  </main>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { resolveErrorMessage } from '@/api/http'
import { getStoreProduct } from '@/api/store'
import type { StoreProductVo } from '@/api/store'
import { FadeIn } from '@/components/effects'
import UiBadge from '@/components/ui/UiBadge.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import UiDialog from '@/components/ui/UiDialog.vue'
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
