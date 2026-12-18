<!--
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 报价大厅（采购人端）：公开白名单报价卡片 + 全维筛选（厂商 / 来源 / 版本 / 折扣区间 / 标签）+
 * 折扣排序；只显折扣不显折后价（平台不维护官方价目）；未登录可浏览，询价须登录采购账号
 * （报价大厅与询价单设计 §6.1；跳单防线——供应商只出编号与简称）
-->
<template>
  <main class="portal-main">
    <div class="portal-container">
      <div class="hall-head">
        <h1 class="portal-page-title">
          报价大厅
        </h1>
        <span class="hall-subtitle">官 key 分发 · 大厅只比折扣，实际价格以询价沟通为准</span>
      </div>

      <!-- 筛选栏 -->
      <div class="hall-filters portal-card">
        <input
          v-model.trim="filters.keyword"
          class="portal-input hall-keyword"
          type="text"
          placeholder="搜索模型 / 厂商 / 云厂商"
          @keyup.enter="reload"
        >
        <select v-model="filters.sourceType" class="portal-input hall-select">
          <option value="">
            全部来源
          </option>
          <option value="direct">
            原厂直采
          </option>
          <option value="cloud">
            云厂商
          </option>
        </select>
        <select v-model="filters.region" class="portal-input hall-select">
          <option value="">
            全部版本
          </option>
          <option value="cn">
            国内版
          </option>
          <option value="overseas">
            海外版
          </option>
        </select>
        <select v-model="discountRange" class="portal-input hall-select">
          <option value="">
            全部折扣
          </option>
          <option value="0-300">
            ≤ 3 折
          </option>
          <option value="300-500">
            3-5 折
          </option>
          <option value="500-700">
            5-7 折
          </option>
          <option value="700-1000">
            7 折以上
          </option>
        </select>
        <label class="hall-check">
          <input v-model="filters.overseasOnly" type="checkbox">
          <span>海外可用</span>
        </label>
        <label class="hall-check">
          <input v-model="filters.canSupplyOnly" type="checkbox">
          <span>现货直供</span>
        </label>
        <label class="hall-check">
          <input v-model="filters.invoiceOnly" type="checkbox">
          <span>可开票</span>
        </label>
        <label class="hall-check">
          <input v-model="filters.corpPayOnly" type="checkbox">
          <span>可对公</span>
        </label>
        <button class="portal-button portal-button-primary" type="button" @click="reload">
          查询
        </button>
      </div>

      <p v-if="loadError" class="portal-alert portal-alert-danger">
        {{ loadError }}
      </p>

      <!-- 报价卡片 -->
      <div v-if="quotes.length > 0" class="hall-grid">
        <article v-for="quote in displayQuotes" :key="quote.id" class="hall-card portal-card">
          <div class="hall-card-head">
            <div>
              <div class="hall-model">
                {{ quote.modelDisplayName || quote.modelName }}
              </div>
              <div class="hall-vendor">
                {{ quote.vendor }}
                <template v-if="quote.sourceType === 'cloud'">
                  · 云厂商 {{ quote.cloudVendor }}
                </template>
                <template v-else>
                  · 原厂直采
                </template>
              </div>
            </div>
            <div class="hall-discount">
              {{ discountText(quote.discountPermille) }}
            </div>
          </div>
          <div class="hall-tags">
            <span class="hall-tag">{{ quote.region === 'overseas' ? '海外版' : '国内版' }}</span>
            <span v-if="quote.canSupplyKey" class="hall-tag hall-tag-good">
              现货直供
            </span>
            <span v-if="quote.overseasAvailable" class="hall-tag hall-tag-good">
              海外可用
            </span>
            <span v-if="quote.invoiceType !== 'none'" class="hall-tag">
              可开{{ quote.invoiceType === 'special' ? '专' : '普' }}票
            </span>
            <span v-if="quote.corpPay" class="hall-tag">
              可对公
            </span>
            <span class="hall-tag">
              {{ leadTimeText(quote.leadTime) }}
            </span>
          </div>
          <p v-if="quote.publicNote" class="hall-note">
            {{ quote.publicNote }}
          </p>
          <div class="hall-card-foot">
            <span class="hall-supplier">{{ quote.supplierShortName }}（{{ quote.supplierCode }}）</span>
            <span class="hall-time">{{ sinceText(quote.updateTime) }}更新 · 有效期至 {{ formatDate(quote.validUntil) }}</span>
          </div>
          <button class="portal-button portal-button-block portal-button-primary" type="button" @click="openInquiry(quote)">
            询价
          </button>
        </article>
      </div>
      <div v-else-if="!loading" class="portal-card hall-empty">
        <p>没有符合条件的报价，试试放宽筛选条件</p>
        <p class="hall-empty-sub">
          或留下需求：在下方选择报价后提交询价，平台会帮你找货
        </p>
      </div>
      <p v-if="total > quotes.length" class="hall-more">
        共 {{ total }} 条，当前显示前 {{ quotes.length }} 条（可收窄筛选条件）
      </p>
    </div>

    <!-- 询价弹层 -->
    <div v-if="inquiryVisible" class="portal-dialog-mask" @click.self="closeInquiry">
      <div class="portal-dialog" role="dialog" aria-modal="true">
        <h3 class="portal-dialog-title">
          提交询价
        </h3>
        <p v-if="inquiryQuote" class="hall-inquiry-quote">
          {{ inquiryQuote.modelDisplayName || inquiryQuote.modelName }} · {{ discountText(inquiryQuote.discountPermille) }} ·
          {{ inquiryQuote.supplierShortName }}
        </p>
        <form class="hall-form" novalidate @submit.prevent="submitInquiry">
          <label class="portal-field">
            <span class="portal-field-label">月消耗额度（按官方原价计，元）</span>
            <input
              v-model.number="inquiryForm.monthlyYuan"
              class="portal-input"
              type="number"
              min="1"
              placeholder="用于配货与议价"
              required
            >
          </label>
          <label class="portal-field">
            <span class="portal-field-label">联系手机号</span>
            <input
              v-model.trim="inquiryForm.contactPhone"
              class="portal-input"
              type="tel"
              maxlength="32"
              placeholder="联系方式至少填写一项"
            >
          </label>
          <label class="portal-field">
            <span class="portal-field-label">联系微信</span>
            <input v-model.trim="inquiryForm.contactWx" class="portal-input" type="text" maxlength="64">
          </label>
          <label class="portal-field">
            <span class="portal-field-label">联系邮箱</span>
            <input v-model.trim="inquiryForm.contactEmail" class="portal-input" type="email" maxlength="128">
            <span v-if="inquiryFieldError.contact" class="portal-field-error">{{ inquiryFieldError.contact }}</span>
          </label>
          <label class="portal-field">
            <span class="portal-field-label">公司名（选填）</span>
            <input v-model.trim="inquiryForm.company" class="portal-input" type="text" maxlength="128">
          </label>
          <label class="portal-field">
            <span class="portal-field-label">备注（选填：用途 / 峰值 QPS / 是否需海外 / 是否需发票）</span>
            <input v-model.trim="inquiryForm.note" class="portal-input" type="text" maxlength="255">
          </label>
          <label class="portal-field">
            <span class="portal-field-label">期望交付时间</span>
            <input
              v-model.trim="inquiryForm.expectDelivery"
              class="portal-input"
              type="text"
              maxlength="64"
              placeholder="选填，如「一周内」"
            >
          </label>
          <p v-if="inquiryError" class="portal-alert portal-alert-danger">
            {{ inquiryError }}
          </p>
          <div class="portal-dialog-actions">
            <button class="portal-button" type="button" @click="closeInquiry">
              取消
            </button>
            <button class="portal-button portal-button-primary" type="submit" :disabled="submitting">
              {{ submitting ? '提交中…' : '提交询价' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'

import { resolveErrorMessage } from '@/api/http'
import { type HallQuoteVo, type InquiryCreatePayload, createInquiry, getHallQuotes } from '@/api/store'
import { useAuthStore } from '@/stores/auth'

defineOptions({ name: 'QuoteHall' })

const router = useRouter()
const authStore = useAuthStore()

const filters = reactive({
  keyword: '',
  sourceType: '',
  region: '',
  overseasOnly: false,
  canSupplyOnly: false,
  invoiceOnly: false,
  corpPayOnly: false,
})
const discountRange = ref('')
const quotes = ref<HallQuoteVo[]>([])
const total = ref(0)
const loading = ref(false)
const loadError = ref('')

const inquiryVisible = ref(false)
const inquiryQuote = ref<HallQuoteVo | null>(null)
const inquiryError = ref('')
const inquiryFieldError = reactive({ contact: '' })
const submitting = ref(false)
const inquiryForm = reactive<InquiryCreatePayload & { monthlyYuan?: number }>({
  quoteId: '',
  monthlyCents: 0,
  monthlyYuan: undefined,
  contactPhone: '',
  contactWx: '',
  contactEmail: '',
  company: '',
  note: '',
  expectDelivery: '',
})

/** 标签类筛选为供应商级标签（服务端白名单接口 P0 不含标签参数），本页数据上过滤 */
const displayQuotes = computed(() => quotes.value.filter((q) => {
  if (filters.overseasOnly && !q.overseasAvailable) return false
  if (filters.canSupplyOnly && !q.canSupplyKey) return false
  if (filters.invoiceOnly && q.invoiceType === 'none') return false
  if (filters.corpPayOnly && !q.corpPay) return false
  return true
}))

function discountText(permille: number): string {
  return `${(permille / 100).toFixed(1)} 折`
}
function leadTimeText(leadTime: string): string {
  return { instant: '即时交付', '1h': '1 小时内', sameday: '当日', '1_3d': '1-3 日', scheduled: '需预约' }[leadTime] ?? leadTime
}
function formatDate(value: string): string {
  return new Date(value).toLocaleDateString('zh-CN')
}
function sinceText(value: string): string {
  const days = Math.floor((Date.now() - new Date(value).getTime()) / 86400_000)
  return days <= 0 ? '今天' : `${days} 天前`
}

async function reload() {
  loadError.value = ''
  loading.value = true
  try {
    const [min, max] = discountRange.value ? discountRange.value.split('-').map(Number) : [undefined, undefined]
    const page = await getHallQuotes({
      keyword: filters.keyword || undefined,
      sourceType: filters.sourceType || undefined,
      region: filters.region || undefined,
      discountMin: min,
      discountMax: max,
      pageNo: 1,
      pageSize: 50,
    })
    quotes.value = page.list
    total.value = page.total
  } catch (error) {
    loadError.value = resolveErrorMessage(error, '报价加载失败，请稍后重试')
  } finally {
    loading.value = false
  }
}

/** 打开询价弹层：未登录跳登录（回跳大厅）；已登录预填会员联系方式不可得（服务端不回显），用户现填 */
function openInquiry(quote: HallQuoteVo) {
  if (!authStore.isLoggedIn) {
    void router.push({ path: '/login', query: { redirect: '/hall' } })
    return
  }
  inquiryQuote.value = quote
  inquiryForm.quoteId = quote.id
  inquiryError.value = ''
  inquiryFieldError.contact = ''
  inquiryVisible.value = true
}

function closeInquiry() {
  inquiryVisible.value = false
  inquiryQuote.value = null
}

async function submitInquiry() {
  inquiryError.value = ''
  inquiryFieldError.contact = ''
  if (!inquiryForm.monthlyYuan || inquiryForm.monthlyYuan <= 0) {
    inquiryError.value = '请填写月消耗额度（按官方原价计）'
    return
  }
  if (!inquiryForm.contactPhone && !inquiryForm.contactWx && !inquiryForm.contactEmail) {
    inquiryFieldError.contact = '联系方式至少填写一项（手机号 / 微信 / 邮箱）'
    return
  }
  submitting.value = true
  try {
    await createInquiry({
      quoteId: inquiryForm.quoteId,
      monthlyCents: Math.round(inquiryForm.monthlyYuan * 100),
      contactPhone: inquiryForm.contactPhone || undefined,
      contactWx: inquiryForm.contactWx || undefined,
      contactEmail: inquiryForm.contactEmail || undefined,
      company: inquiryForm.company || undefined,
      note: inquiryForm.note || undefined,
      expectDelivery: inquiryForm.expectDelivery || undefined,
    })
    inquiryError.value = ''
    closeInquiry()
    await router.push('/my/inquiries')
  } catch (error) {
    inquiryError.value = resolveErrorMessage(error, '询价提交失败，请稍后重试')
  } finally {
    submitting.value = false
  }
}

onMounted(() => {
  void reload()
})
</script>

<style scoped>
.hall-head {
  display: flex;
  align-items: baseline;
  gap: 16px;
  margin-bottom: 12px;
}

.hall-subtitle {
  font-size: 13px;
  color: var(--portal-text-secondary, #777);
}

.hall-filters {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 16px;
  padding: 12px 16px;
}

.hall-keyword {
  flex: 1;
  min-width: 180px;
}

.hall-select {
  width: auto;
}

.hall-check {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  white-space: nowrap;
}

.hall-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 14px;
}

.hall-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.hall-card-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8px;
}

.hall-model {
  font-weight: 700;
  font-size: 15px;
}

.hall-vendor {
  font-size: 12px;
  color: var(--portal-text-secondary, #777);
  margin-top: 2px;
}

.hall-discount {
  font-family: var(--portal-mono, monospace);
  font-size: 22px;
  font-weight: 800;
  color: var(--portal-primary, #2563eb);
  white-space: nowrap;
}

.hall-tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.hall-tag {
  font-size: 12px;
  padding: 1px 8px;
  border-radius: 999px;
  border: 1px solid var(--portal-border, #ddd);
  color: var(--portal-text-secondary, #666);
}

.hall-tag-good {
  background: var(--portal-success-bg, #e6f7ee);
  color: var(--portal-success, #0a7d43);
  border-color: transparent;
}

.hall-note {
  font-size: 13px;
  color: var(--portal-text-secondary, #555);
  margin: 0;
}

.hall-card-foot {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  color: var(--portal-text-secondary, #888);
}

.hall-supplier {
  font-weight: 600;
}

.hall-empty {
  text-align: center;
  padding: 40px 20px;
}

.hall-empty-sub {
  font-size: 13px;
  color: var(--portal-text-secondary, #888);
}

.hall-more {
  text-align: center;
  color: var(--portal-text-secondary, #888);
  font-size: 13px;
}

.hall-inquiry-quote {
  font-size: 13px;
  color: var(--portal-text-secondary, #666);
  margin: 0 0 10px;
}

.hall-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
</style>
