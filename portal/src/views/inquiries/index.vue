<!--
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 我的询价页（Tailwind + 动效体系）：状态筛选 + 列表（stagger 入场）+ 已交付展开
 * （key 明文复制 / 下载 CSV、base_url、实际成交折扣、有效期）；详情响应 no-store
 * （报价大厅与询价单设计 §6.1）
-->
<template>
  <main class="ui-container min-h-screen py-8">
    <div class="mb-4 flex items-center gap-4">
      <h1 class="text-2xl font-bold text-fg">
        我的询价
      </h1>
      <RouterLink class="text-[13px] text-primary hover:underline" to="/hall">
        去报价大厅
      </RouterLink>
    </div>

    <div class="mb-4 flex flex-wrap gap-1.5">
      <button
        v-for="opt in statusOptions"
        :key="opt.value"
        type="button"
        :class="[
          'rounded-full px-3 py-1 text-[13px] transition',
          status === opt.value ? 'bg-primary text-primary-fg' : 'border border-border text-muted hover:border-primary/50 hover:text-primary',
        ]"
        @click="switchStatus(opt.value)"
      >
        {{ opt.label }}
      </button>
    </div>

    <p v-if="loadError" class="mb-4 rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
      {{ loadError }}
    </p>

    <div v-if="list.length > 0" class="flex flex-col gap-3">
      <FadeIn v-for="(item, index) in list" :key="item.id" :index="index" :stagger="0.05">
        <UiCard class="p-4">
          <div class="flex items-start justify-between gap-3">
            <div>
              <div class="font-bold text-fg">
                {{ item.modelDisplayName || item.modelName }}
              </div>
              <div class="mt-0.5 text-[13px] text-muted">
                {{ item.vendor }} · {{ item.sourceType === 'cloud' ? `云厂商 ${item.cloudVendor}` : '原厂直采' }} ·
                {{ item.region === 'overseas' ? '海外版' : '国内版' }} ·
                <span class="font-mono-ui font-bold text-primary">{{ discountText(item.discountPermille) }}</span>
              </div>
            </div>
            <UiBadge :variant="statusVariant(item.status)">
              {{ statusText(item.status) }}
            </UiBadge>
          </div>
          <div class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
            <span>月消耗额度：¥{{ (item.monthlyCents / 100).toLocaleString() }}</span>
            <span v-if="item.company">公司：{{ item.company }}</span>
            <span>供应商：{{ item.supplierShortName }}（{{ item.supplierCode }}）</span>
            <span>最后动态：{{ formatTime(item.lastAt) }}</span>
          </div>
          <p v-if="item.status === 'closed'" class="mt-1 text-[13px] text-muted">
            已关闭：{{ item.closedReason }}
          </p>
          <p v-if="item.status === 'pending'" class="mt-1 text-[13px] text-muted">
            平台跟进中，会通过你留的联系方式联系你
          </p>

          <!-- 已交付：展开 key 明文 / base_url / 实际成交折扣 / 有效期 -->
          <div v-if="detail && detail.id === item.id && detail.delivery" class="mt-3 flex flex-col gap-2 border-t border-dashed border-border pt-3 text-[13px]">
            <div class="flex items-center gap-3">
              <span class="min-w-24 text-muted">base_url</span>
              <span class="font-mono-ui">{{ detail.delivery.baseUrl || '-' }}</span>
            </div>
            <div class="flex items-center gap-3">
              <span class="min-w-24 text-muted">实际成交折扣</span>
              <span class="font-mono-ui font-bold text-primary">{{ discountText(detail.delivery.ratePermille) }}</span>
            </div>
            <div class="flex items-center gap-3">
              <span class="min-w-24 text-muted">key 有效期</span>
              <span>{{ detail.delivery.keyValidUntil ? formatDate(detail.delivery.keyValidUntil) : '长期' }}</span>
            </div>
            <div class="flex flex-col gap-1.5">
              <div class="flex items-center gap-3">
                <span class="min-w-24 text-muted">key（{{ detail.delivery.quantity }} 个）</span>
                <div class="flex gap-2">
                  <UiButton size="sm" @click="copyKey(detail!.delivery!.apiKey)">
                    一键复制
                  </UiButton>
                  <UiButton size="sm" @click="downloadKey(detail)">
                    下载 CSV
                  </UiButton>
                </div>
              </div>
              <pre class="inq-key-pre overflow-hidden rounded-lg border border-border bg-bg p-3 font-mono-ui text-xs whitespace-pre-wrap break-all">{{ detail.delivery.apiKey }}</pre>
            </div>
          </div>

          <div v-if="item.status === 'delivered' || item.status === 'completed'" class="mt-3">
            <UiButton size="sm" @click="toggleDetail(item.id)">
              {{ detail && detail.id === item.id ? '收起交付信息' : '查看交付信息' }}
            </UiButton>
          </div>
        </UiCard>
      </FadeIn>
    </div>
    <UiCard v-else-if="!loading" class="p-10 text-center">
      <p class="m-0">
        还没有询价单
      </p>
      <RouterLink class="text-[13px] text-primary hover:underline" to="/hall">
        去报价大厅逛逛
      </RouterLink>
    </UiCard>
  </main>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'

import { resolveErrorMessage } from '@/api/http'
import { type InquiryDetail, type InquiryVo, getInquiryDetail, getInquiryPage } from '@/api/store'
import { FadeIn } from '@/components/effects'
import UiBadge from '@/components/ui/UiBadge.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'

defineOptions({ name: 'MyInquiries' })

const statusOptions = [
  { value: '', label: '全部' },
  { value: 'pending', label: '待跟进' },
  { value: 'contacted', label: '已联系' },
  { value: 'quoted', label: '已报价' },
  { value: 'paid', label: '待交付' },
  { value: 'delivered', label: '已交付' },
  { value: 'completed', label: '已完成' },
  { value: 'closed', label: '已关闭' },
]

const list = ref<InquiryVo[]>([])
const status = ref('')
const loading = ref(false)
const loadError = ref('')
const detail = ref<InquiryDetail | null>(null)

function statusText(value: string): string {
  return ({ pending: '待跟进', contacted: '已联系', quoted: '已报价', paid: '待交付', delivered: '已交付', completed: '已完成', closed: '已关闭' })[value] ?? value
}
function statusVariant(value: string): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  const map: Record<string, 'success' | 'warning' | 'danger' | 'info' | 'neutral'> = {
    pending: 'warning', contacted: 'info', quoted: 'info', paid: 'info', delivered: 'success', completed: 'success', closed: 'neutral',
  }
  return map[value] ?? 'neutral'
}
function discountText(permille: number): string {
  return `${(permille / 100).toFixed(1)} 折`
}
function formatDate(value: string): string {
  return new Date(value).toLocaleDateString('zh-CN')
}
function formatTime(value: string): string {
  return new Date(value).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

async function load() {
  loadError.value = ''
  loading.value = true
  try {
    const page = await getInquiryPage({ pageNo: 1, pageSize: 50, status: status.value || undefined })
    list.value = page.list
  } catch (error) {
    loadError.value = resolveErrorMessage(error, '询价加载失败，请稍后重试')
  } finally {
    loading.value = false
  }
}

function switchStatus(value: string) {
  status.value = value
  detail.value = null
  void load()
}

async function toggleDetail(id: string) {
  if (detail.value?.id === id) {
    detail.value = null
    return
  }
  try {
    detail.value = await getInquiryDetail(id)
  } catch (error) {
    loadError.value = resolveErrorMessage(error, '交付信息加载失败，请稍后重试')
  }
}

/** 一键复制 key（多 key 保持行结构）；剪贴板不可用时静默（用户可从明文区手动复制） */
async function copyKey(apiKey: string) {
  try {
    await navigator.clipboard.writeText(apiKey)
  } catch {
    // 剪贴板权限不可用：浏览器安全策略限制
  }
}

/** 下载 CSV：key 一行一个（BOM 保证 Excel 中文不乱码——对账导出同款约定） */
function downloadKey(target: InquiryDetail) {
  if (!target.delivery) return
  const csv = `模型,折扣,base_url,key\n${target.modelDisplayName},${discountText(target.delivery.ratePermille)},${target.delivery.baseUrl}\n${target.delivery.apiKey}`
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `询价交付-${target.id.slice(0, 8)}.csv`
  anchor.click()
  URL.revokeObjectURL(url)
}

onMounted(() => {
  void load()
})
</script>
