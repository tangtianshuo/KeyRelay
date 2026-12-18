<!--
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 门户首页（Tailwind + 动效体系）：hero 大字区（BorderBeam 品牌卡 + NumberTicker）+
 * 自营商品目录（spotlight 卡片网格，空库展示空态；报价大厅入口引导）
-->
<template>
  <main class="ui-container min-h-screen py-8">
    <!-- hero 区 -->
    <FadeIn>
      <UiCard class="relative overflow-hidden p-8">
        <BorderBeam radius="16px" :duration="7" />
        <div class="flex flex-wrap items-center justify-between gap-6">
          <div>
            <h1 class="m-0 text-2xl font-black text-fg md:text-3xl">
              官 key 分发平台
            </h1>
            <p class="mt-2 mb-0 text-sm text-muted">
              多供应商比价 · 大厅只比折扣 · 线下撮合交付真实 key
            </p>
          </div>
          <div class="flex items-center gap-8">
            <div class="text-center">
              <div class="font-mono-ui text-3xl font-black text-primary">
                <NumberTicker :value="Math.max(quoteTotal, products.length)" />
              </div>
              <div class="mt-1 text-xs text-muted">
                在售报价 / 商品
              </div>
            </div>
            <RouterLink to="/hall">
              <UiButton variant="primary" size="lg">
                进入报价大厅
              </UiButton>
            </RouterLink>
          </div>
        </div>
      </UiCard>
    </FadeIn>

    <!-- 自营商品目录（平台自营特例） -->
    <section class="mt-8">
      <div class="mb-4 flex items-center justify-between">
        <h2 class="m-0 text-lg font-bold text-fg">
          自营商品
        </h2>
        <div v-if="categories.length > 0" class="flex gap-1.5">
          <button
            v-for="cat in categories"
            :key="cat"
            type="button"
            :class="[
              'rounded-full px-3 py-1 text-[13px] transition',
              activeCategory === cat ? 'bg-primary text-primary-fg' : 'border border-border text-muted hover:border-primary/50 hover:text-primary',
            ]"
            @click="activeCategory = cat"
          >
            {{ cat }}
          </button>
        </div>
      </div>

      <p v-if="loadError" class="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
        {{ loadError }}
      </p>

      <div v-if="visibleProducts.length > 0" class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        <FadeIn v-for="(item, index) in visibleProducts" :key="item.id" :index="index" :stagger="0.05">
          <UiCard hoverable spotlight class="flex h-full cursor-pointer flex-col gap-2 p-4" @click="goDetail(item)">
            <div class="flex items-start justify-between gap-2">
              <div class="font-bold text-fg">
                {{ item.title }}
              </div>
              <UiBadge :variant="item.inStock ? 'success' : 'neutral'">
                {{ item.inStock ? '有货' : '售罄' }}
              </UiBadge>
            </div>
            <p v-if="item.summary" class="m-0 line-clamp-2 text-[13px] text-muted">
              {{ item.summary }}
            </p>
            <div class="mt-auto flex items-center justify-between pt-2">
              <span class="font-mono-ui text-lg font-black text-primary">¥{{ (item.retailPrice / 100).toFixed(2) }}</span>
              <span class="text-xs text-muted">{{ item.supplierName }} · {{ item.spec }}</span>
            </div>
          </UiCard>
        </FadeIn>
      </div>
      <UiCard v-else-if="!loading" class="p-10 text-center">
        <p class="m-0 text-fg">
          自营商品暂未上架
        </p>
        <p class="mt-1 text-[13px] text-muted">
          前往报价大厅查看多供应商折扣报价
        </p>
      </UiCard>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

import { resolveErrorMessage } from '@/api/http'
import { getStoreProducts } from '@/api/store'
import type { StoreProductVo } from '@/api/store'
import { BorderBeam, FadeIn, NumberTicker } from '@/components/effects'
import UiBadge from '@/components/ui/UiBadge.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'

defineOptions({ name: 'Home' })

const router = useRouter()

const products = ref<StoreProductVo[]>([])
const quoteTotal = ref(0)
const activeCategory = ref('')
const loading = ref(false)
const loadError = ref('')

const categories = computed(() => [...new Set(products.value.map(item => item.category))])
const visibleProducts = computed(() =>
  activeCategory.value ? products.value.filter(item => item.category === activeCategory.value) : products.value)

function goDetail(item: StoreProductVo) {
  router.push(`/product/${item.id}`)
}

onMounted(async () => {
  loading.value = true
  try {
    const page = await getStoreProducts({ pageNo: 1, pageSize: 100 })
    products.value = page.list
    // 大厅报价数（公开接口）：hero 数字滚动展示在售规模
    const hall = await fetch('/api/store/quotes?pageNo=1&pageSize=1').then(r => r.json())
    quoteTotal.value = hall.code === 0 ? hall.data.total : 0
  } catch (error) {
    loadError.value = resolveErrorMessage(error, '商品加载失败，请稍后重试')
  } finally {
    loading.value = false
  }
})
</script>
