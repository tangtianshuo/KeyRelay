<!--
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 报价大厅（Tailwind + InspiraUI 动效体系）：公开白名单卡片（spotlight 跟随光斑 + stagger
 * 入场）+ 全维筛选 + 折扣排序；只显折扣不显折后价；未登录可浏览，询价须登录采购账号
 * （报价大厅与询价单设计 §6.1；跳单防线——供应商只出编号与简称）
-->
<template>
  <main class="ui-container min-h-screen py-8">
    <div class="mb-5 flex items-baseline gap-4">
      <h1 class="text-2xl font-bold text-fg">
        报价大厅
      </h1>
      <span class="text-[13px] text-muted">官 key 分发 · 大厅只比折扣，实际价格以询价沟通为准</span>
    </div>

    <!-- 筛选栏 -->
    <div class="mb-5 flex flex-wrap items-center gap-2.5 rounded-xl border border-border bg-card p-3">
      <UiInput v-model="filters.keyword" class="!w-56" placeholder="搜索模型 / 厂商 / 云厂商" @keyup.enter="reload" />
      <UiInput v-model="filters.sourceType" as="select" class="!w-32">
        <option value="">
          全部来源
        </option>
        <option value="direct">
          原厂直采
        </option>
        <option value="cloud">
          云厂商
        </option>
      </UiInput>
      <UiInput v-model="filters.region" as="select" class="!w-28">
        <option value="">
          全部版本
        </option>
        <option value="cn">
          国内版
        </option>
        <option value="overseas">
          海外版
        </option>
      </UiInput>
      <UiInput v-model="discountRange" as="select" class="!w-32">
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
      </UiInput>
      <label class="flex items-center gap-1.5 whitespace-nowrap text-[13px] text-muted">
        <input v-model="filters.overseasOnly" type="checkbox" class="accent-[var(--ui-primary)]">
        海外可用
      </label>
      <label class="flex items-center gap-1.5 whitespace-nowrap text-[13px] text-muted">
        <input v-model="filters.canSupplyOnly" type="checkbox" class="accent-[var(--ui-primary)]">
        现货直供
      </label>
      <label class="flex items-center gap-1.5 whitespace-nowrap text-[13px] text-muted">
        <input v-model="filters.invoiceOnly" type="checkbox" class="accent-[var(--ui-primary)]">
        可开票
      </label>
      <label class="flex items-center gap-1.5 whitespace-nowrap text-[13px] text-muted">
        <input v-model="filters.corpPayOnly" type="checkbox" class="accent-[var(--ui-primary)]">
        可对公
      </label>
      <UiButton variant="primary" size="sm" @click="reload">
        查询
      </UiButton>
    </div>

    <p v-if="loadError" class="mb-4 rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
      {{ loadError }}
    </p>

    <!-- 报价卡片（stagger 入场 + spotlight 跟随光斑） -->
    <div v-if="quotes.length > 0" class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
      <FadeIn v-for="(quote, index) in displayQuotes" :key="quote.id" :index="index" :stagger="0.06">
        <UiCard hoverable spotlight class="flex h-full flex-col gap-3 p-4">
          <div class="flex items-start justify-between gap-2">
            <div>
              <div class="text-[15px] font-bold text-fg">
                {{ quote.modelDisplayName || quote.modelName }}
              </div>
              <div class="mt-0.5 text-xs text-muted">
                {{ quote.vendor }}
                <template v-if="quote.sourceType === 'cloud'">
                  · 云厂商 {{ quote.cloudVendor }}
                </template>
                <template v-else>
                  · 原厂直采
                </template>
              </div>
            </div>
            <div class="font-mono-ui text-[22px] font-extrabold leading-none text-primary">
              {{ discountText(quote.discountPermille) }}
            </div>
          </div>
          <div class="flex flex-wrap gap-1.5">
            <UiBadge>{{ quote.region === 'overseas' ? '海外版' : '国内版' }}</UiBadge>
            <UiBadge v-if="quote.canSupplyKey" variant="success">
              现货直供
            </UiBadge>
            <UiBadge v-if="quote.overseasAvailable" variant="success">
              海外可用
            </UiBadge>
            <UiBadge v-if="quote.invoiceType !== 'none'">
              可开{{ quote.invoiceType === 'special' ? '专' : '普' }}票
            </UiBadge>
            <UiBadge v-if="quote.corpPay">
              可对公
            </UiBadge>
            <UiBadge>{{ leadTimeText(quote.leadTime) }}</UiBadge>
          </div>
          <p v-if="quote.publicNote" class="m-0 text-[13px] text-muted">
            {{ quote.publicNote }}
          </p>
          <div class="mt-auto flex items-center justify-between text-xs text-muted">
            <span class="hall-supplier font-semibold text-fg">{{ quote.supplierShortName }}（{{ quote.supplierCode }}）</span>
            <span>{{ sinceText(quote.updateTime) }}更新 · 有效期至 {{ formatDate(quote.validUntil) }}</span>
          </div>
          <UiButton variant="primary" class="w-full" @click="openInquiry(quote)">
            询价
          </UiButton>
        </UiCard>
      </FadeIn>
    </div>
    <UiCard v-else-if="!loading" class="p-10 text-center">
      <p class="m-0 text-fg">
        没有符合条件的报价，试试放宽筛选条件
      </p>
      <p class="mt-1 text-[13px] text-muted">
        或留下需求：选择报价后提交询价，平台会帮你找货
      </p>
    </UiCard>
    <p v-if="total > quotes.length" class="mt-4 text-center text-[13px] text-muted">
      共 {{ total }} 条，当前显示前 {{ quotes.length }} 条（可收窄筛选条件）
    </p>

    <!-- 询价弹层 -->
    <UiDialog :open="inquiryVisible" title="提交询价" @close="closeInquiry">
      <p v-if="inquiryQuote" class="mb-3 text-[13px] text-muted">
        {{ inquiryQuote.modelDisplayName || inquiryQuote.modelName }} · {{ discountText(inquiryQuote.discountPermille) }} ·
        {{ inquiryQuote.supplierShortName }}
      </p>
      <form class="flex flex-col gap-3" novalidate @submit.prevent="submitInquiry">
        <label class="block">
          <span class="mb-1.5 block text-[13px] font-medium text-muted">月消耗额度（按官方原价计，元）</span>
          <UiInput v-model="inquiryForm.monthlyYuan" type="number" placeholder="用于配货与议价" />
        </label>
        <div class="grid grid-cols-3 gap-2">
          <UiInput v-model="inquiryForm.contactPhone" type="tel" maxlength="32" placeholder="手机号" />
          <UiInput v-model="inquiryForm.contactWx" maxlength="64" placeholder="微信" />
          <UiInput v-model="inquiryForm.contactEmail" type="email" maxlength="128" placeholder="邮箱" />
        </div>
        <span v-if="inquiryFieldError.contact" class="text-xs text-danger">{{ inquiryFieldError.contact }}</span>
        <UiInput v-model="inquiryForm.company" maxlength="128" placeholder="公司名（选填）" />
        <UiInput v-model="inquiryForm.note" maxlength="255" placeholder="备注（选填：用途 / 峰值 QPS / 是否需海外 / 是否需发票）" />
        <UiInput v-model="inquiryForm.expectDelivery" maxlength="64" placeholder="期望交付时间（选填，如「一周内」）" />
        <p v-if="inquiryError" class="rounded-lg bg-danger/10 px-3 py-2 text-xs text-danger">
          {{ inquiryError }}
        </p>
        <div class="mt-1 flex justify-end gap-2">
          <UiButton @click="closeInquiry">
            取消
          </UiButton>
          <UiButton variant="primary" type="submit" :loading="submitting">
            {{ submitting ? '提交中…' : '提交询价' }}
          </UiButton>
        </div>
      </form>
    </UiDialog>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'

import { resolveErrorMessage } from '@/api/http'
import { type HallQuoteVo, type InquiryCreatePayload, createInquiry, getHallQuotes } from '@/api/store'
import { FadeIn } from '@/components/effects'
import UiBadge from '@/components/ui/UiBadge.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import UiDialog from '@/components/ui/UiDialog.vue'
import UiInput from '@/components/ui/UiInput.vue'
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
