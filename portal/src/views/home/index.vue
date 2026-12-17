<!--
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 门户首页：品牌 hero + 在售商品目录（关键字搜索 / 分类标签筛选 / 分页网格卡片，
 * 卡片展示名称 / 规格 / 价格 / 供应商与库存徽标，售罄置灰不可点）——门展数据经公开接口加载（商城核心设计 §3.1）
-->
<template>
  <div class="portal-page">
    <PortalHeader />

    <main class="portal-main portal-container">
      <section class="portal-hero">
        <h1 class="portal-hero-title">
          虚拟密钥安全交付平台
        </h1>
        <p class="portal-hero-subtitle">
          浏览商品 · 下单支付 · 即时取码，全流程安全可控
        </p>
      </section>

      <section class="portal-section">
        <h2 class="portal-section-title">
          商品目录
        </h2>

        <div class="portal-toolbar">
          <form class="portal-toolbar-search" @submit.prevent="handleSearch">
            <input
              v-model.trim="keywordInput"
              class="portal-input"
              type="text"
              maxlength="50"
              placeholder="按名称 / 规格搜索"
            >
            <button class="portal-button portal-button-secondary" type="submit">
              搜索
            </button>
          </form>
        </div>

        <div v-if="categories.length > 0" class="portal-chip-row">
          <button
            class="portal-chip"
            :class="{ 'portal-chip-active': activeCategory === '' }"
            type="button"
            @click="switchCategory('')"
          >
            全部
          </button>
          <button
            v-for="category in categories"
            :key="category"
            class="portal-chip"
            :class="{ 'portal-chip-active': activeCategory === category }"
            type="button"
            @click="switchCategory(category)"
          >
            {{ category }}
          </button>
        </div>

        <p v-if="error" class="portal-alert portal-alert-danger">
          {{ error }}
          <button class="portal-link-button" type="button" @click="loadProducts">
            重试
          </button>
        </p>

        <p v-if="loading" class="portal-muted">
          加载中…
        </p>

        <div v-else-if="products.length === 0 && !error" class="portal-empty">
          <p class="portal-empty-text">
            暂无在售商品
          </p>
          <p class="portal-empty-hint">
            商品审核上架后将在此陈列
          </p>
        </div>

        <div v-else class="portal-product-grid">
          <div
            v-for="item in products"
            :key="item.id"
            class="portal-product-card"
            :class="{ 'portal-product-card-soldout': !item.inStock }"
            @click="goDetail(item)"
          >
            <div class="portal-product-card-top">
              <span class="portal-badge portal-badge-info">{{ item.category }}</span>
              <span :class="['portal-badge', item.inStock ? 'portal-badge-success' : 'portal-badge-muted']">
                {{ item.inStock ? '有货' : '售罄' }}
              </span>
            </div>
            <div class="portal-product-card-title">
              {{ item.title }}
            </div>
            <div class="portal-product-card-spec">
              {{ item.spec }}
            </div>
            <p v-if="item.summary" class="portal-product-card-summary">
              {{ item.summary }}
            </p>
            <div class="portal-product-card-bottom">
              <span class="portal-price">¥{{ formatCents(item.retailPrice) }}</span>
              <span class="portal-product-card-supplier">{{ item.supplierName }}</span>
            </div>
          </div>
        </div>

        <div v-if="total > 0" class="portal-pagination">
          <span class="portal-muted">共 {{ total }} 件 · 第 {{ pageNo }} / {{ totalPages }} 页</span>
          <button
            class="portal-button-sm portal-button-secondary"
            type="button"
            :disabled="pageNo <= 1 || loading"
            @click="turnPage(pageNo - 1)"
          >
            上一页
          </button>
          <button
            class="portal-button-sm portal-button-secondary"
            type="button"
            :disabled="pageNo >= totalPages || loading"
            @click="turnPage(pageNo + 1)"
          >
            下一页
          </button>
        </div>
      </section>
    </main>

    <footer class="portal-footer">
      <p class="portal-footer-text">
        © 2026 KeyRelay · 备案号占位
      </p>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

import { resolveErrorMessage } from '@/api/http'
import { getStoreProducts } from '@/api/store'
import type { StoreProductVo } from '@/api/store'
import PortalHeader from '@/components/PortalHeader.vue'
import { formatCents } from '@/utils/money'

defineOptions({ name: 'Home' })

const router = useRouter()
const PAGE_SIZE = 12

const products = ref<StoreProductVo[]>([])
const total = ref(0)
const pageNo = ref(1)
const keywordInput = ref('')
/** 已生效的搜索关键字（提交搜索时才应用，避免输入过程反复请求） */
const activeKeyword = ref('')
const activeCategory = ref('')
const categories = ref<string[]>([])
const loading = ref(false)
const error = ref('')

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

async function loadProducts() {
  loading.value = true
  error.value = ''
  try {
    const page = await getStoreProducts({
      pageNo: pageNo.value,
      pageSize: PAGE_SIZE,
      keyword: activeKeyword.value || undefined,
      category: activeCategory.value || undefined,
    })
    products.value = page.list
    total.value = page.total
  } catch (err) {
    error.value = resolveErrorMessage(err, '商品目录加载失败，请稍后重试')
  } finally {
    loading.value = false
  }
}

/** 分类标签数据源：取首页大页去重（M2 目录规模小一页可覆盖；分类字典化延后） */
async function loadCategories() {
  try {
    const page = await getStoreProducts({ pageNo: 1, pageSize: 100 })
    categories.value = [...new Set(page.list.map(item => item.category))]
  } catch {
    // 分类标签加载失败不阻塞目录浏览（无标签时仍可搜索 / 翻页）
  }
}

function handleSearch() {
  activeKeyword.value = keywordInput.value
  pageNo.value = 1
  void loadProducts()
}

function switchCategory(category: string) {
  activeCategory.value = category
  pageNo.value = 1
  void loadProducts()
}

function turnPage(next: number) {
  pageNo.value = next
  void loadProducts()
}

function goDetail(item: StoreProductVo) {
  // 售罄卡片置灰不可点
  if (!item.inStock) {
    return
  }
  void router.push(`/product/${item.id}`)
}

onMounted(() => {
  void loadProducts()
  void loadCategories()
})
</script>
