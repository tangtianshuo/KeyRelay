<!--
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 我的询价页（采购人端）：状态筛选 + 列表 + 已交付展开（key 多行复制 / 下载 csv、base_url、
 * 实际成交折扣、有效期）——key 明文详情接口实时解密且响应 no-store（报价大厅与询价单设计 §6.1）
-->
<template>
  <main class="portal-main">
    <div class="portal-container">
      <div class="inq-head">
        <h1 class="portal-page-title">
          我的询价
        </h1>
        <RouterLink class="portal-inline-link" to="/hall">
          去报价大厅
        </RouterLink>
      </div>

      <div class="inq-filter">
        <button
          v-for="opt in statusOptions"
          :key="opt.value"
          class="inq-filter-item"
          :class="{ 'inq-filter-active': status === opt.value }"
          type="button"
          @click="switchStatus(opt.value)"
        >
          {{ opt.label }}
        </button>
      </div>

      <p v-if="loadError" class="portal-alert portal-alert-danger">
        {{ loadError }}
      </p>

      <div v-if="list.length > 0" class="inq-list">
        <article v-for="item in list" :key="item.id" class="portal-card inq-card">
          <div class="inq-card-head">
            <div>
              <div class="inq-model">
                {{ item.modelDisplayName || item.modelName }}
              </div>
              <div class="inq-sub">
                {{ item.vendor }} · {{ item.sourceType === 'cloud' ? `云厂商 ${item.cloudVendor}` : '原厂直采' }} ·
                {{ item.region === 'overseas' ? '海外版' : '国内版' }} ·
                <span class="inq-discount">{{ discountText(item.discountPermille) }}</span>
              </div>
            </div>
            <span class="inq-badge" :class="`inq-badge-${item.status}`">
              {{ statusText(item.status) }}
            </span>
          </div>
          <div class="inq-meta">
            <span>月消耗额度：¥{{ (item.monthlyCents / 100).toLocaleString() }}</span>
            <span v-if="item.company">公司：{{ item.company }}</span>
            <span>供应商：{{ item.supplierShortName }}（{{ item.supplierCode }}）</span>
            <span>最后动态：{{ formatTime(item.lastAt) }}</span>
          </div>
          <p v-if="item.status === 'closed'" class="inq-closed">
            已关闭：{{ item.closedReason }}
          </p>
          <p v-if="item.status === 'pending'" class="inq-hint">
            平台跟进中，会通过你留的联系方式联系你
          </p>

          <!-- 已交付：展开 key 明文 / base_url / 实际成交折扣 / 有效期 -->
          <div v-if="detail && detail.id === item.id && detail.delivery" class="inq-delivery">
            <div class="inq-delivery-row">
              <span class="inq-delivery-label">base_url</span>
              <span class="inq-mono">{{ detail.delivery.baseUrl || '-' }}</span>
            </div>
            <div class="inq-delivery-row">
              <span class="inq-delivery-label">实际成交折扣</span>
              <span class="inq-mono">{{ discountText(detail.delivery.ratePermille) }}</span>
            </div>
            <div class="inq-delivery-row">
              <span class="inq-delivery-label">key 有效期</span>
              <span>{{ detail.delivery.keyValidUntil ? formatDate(detail.delivery.keyValidUntil) : '长期' }}</span>
            </div>
            <div class="inq-delivery-row inq-key-row">
              <span class="inq-delivery-label">key（{{ detail.delivery.quantity }} 个）</span>
              <div class="inq-key-actions">
                <button class="portal-inline-button" type="button" @click="copyKey(detail.delivery!.apiKey)">
                  一键复制
                </button>
                <button class="portal-inline-button" type="button" @click="downloadKey(detail)">
                  下载 CSV
                </button>
              </div>
              <pre class="inq-key-pre">{{ detail.delivery.apiKey }}</pre>
            </div>
          </div>

          <div class="inq-actions">
            <button
              v-if="item.status === 'delivered' || item.status === 'completed'"
              class="portal-button"
              type="button"
              @click="toggleDetail(item.id)"
            >
              {{ detail && detail.id === item.id ? '收起交付信息' : '查看交付信息' }}
            </button>
          </div>
        </article>
      </div>
      <div v-else-if="!loading" class="portal-card inq-empty">
        <p>还没有询价单</p>
        <RouterLink class="portal-inline-link" to="/hall">
          去报价大厅逛逛
        </RouterLink>
      </div>
    </div>
  </main>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'

import { resolveErrorMessage } from '@/api/http'
import { type InquiryDetail, type InquiryVo, getInquiryDetail, getInquiryPage } from '@/api/store'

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

function statusText(status: string): string {
  return ({ pending: '待跟进', contacted: '已联系', quoted: '已报价', paid: '待交付', delivered: '已交付', completed: '已完成', closed: '已关闭' })[status] ?? status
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

/** 一键复制 key（多 key 保持行结构）；剪贴板不可用时降级提示 */
async function copyKey(apiKey: string) {
  try {
    await navigator.clipboard.writeText(apiKey)
  } catch {
    // 剪贴板权限不可用：浏览器安全策略限制，用户可手动从明文区复制
  }
}

/** 下载 CSV：key 一行一个（BOM 保证 Excel 中文不乱码——对账导出同款约定） */
function downloadKey(target: InquiryDetail) {
  if (!target.delivery) return
  const csv = `模型,折扣,base_url,key\n${target.modelDisplayName},${discountText(target.delivery.ratePermille)},${target.delivery.baseUrl}\n${target.delivery.apiKey.split('\n').join('\n')}`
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

<style scoped>
.inq-head {
  display: flex;
  align-items: baseline;
  gap: 16px;
  margin-bottom: 12px;
}

.inq-filter {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}

.inq-filter-item {
  border: 1px solid var(--portal-border, #ddd);
  background: transparent;
  border-radius: 999px;
  padding: 3px 12px;
  font-size: 13px;
  cursor: pointer;
}

.inq-filter-active {
  background: var(--portal-primary, #2563eb);
  color: #fff;
  border-color: var(--portal-primary, #2563eb);
}

.inq-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.inq-card-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8px;
}

.inq-model {
  font-weight: 700;
}

.inq-sub {
  font-size: 13px;
  color: var(--portal-text-secondary, #777);
  margin-top: 2px;
}

.inq-discount {
  font-family: var(--portal-mono, monospace);
  font-weight: 700;
}

.inq-badge {
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 12px;
  white-space: nowrap;
}

.inq-badge-pending {
  background: var(--portal-warning-bg, #fff4e0);
  color: var(--portal-warning, #b26b00);
}

.inq-badge-contacted,
.inq-badge-quoted,
.inq-badge-paid {
  background: var(--portal-info-bg, #e8f0fe);
  color: var(--portal-primary, #2563eb);
}

.inq-badge-delivered,
.inq-badge-completed {
  background: var(--portal-success-bg, #e6f7ee);
  color: var(--portal-success, #0a7d43);
}

.inq-badge-closed {
  background: var(--portal-danger-bg, #fdeaea);
  color: var(--portal-danger, #b3261e);
}

.inq-meta {
  display: flex;
  gap: 14px;
  flex-wrap: wrap;
  font-size: 13px;
  color: var(--portal-text-secondary, #666);
  margin: 8px 0;
}

.inq-closed,
.inq-hint {
  font-size: 13px;
  color: var(--portal-text-secondary, #888);
  margin: 4px 0;
}

.inq-delivery {
  border-top: 1px dashed var(--portal-border, #ddd);
  margin-top: 10px;
  padding-top: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.inq-delivery-row {
  display: flex;
  align-items: baseline;
  gap: 12px;
  font-size: 13px;
  flex-wrap: wrap;
}

.inq-delivery-label {
  color: var(--portal-text-secondary, #888);
  min-width: 90px;
}

.inq-mono {
  font-family: var(--portal-mono, monospace);
}

.inq-key-row {
  flex-direction: column;
  gap: 6px;
}

.inq-key-actions {
  display: flex;
  gap: 8px;
}

.inq-key-pre {
  background: var(--portal-surface-secondary, #f6f8fa);
  border: 1px solid var(--portal-border, #e2e8f0);
  border-radius: 8px;
  padding: 10px;
  font-family: var(--portal-mono, monospace);
  font-size: 12px;
  white-space: pre-wrap;
  word-break: break-all;
  margin: 0;
}

.inq-actions {
  margin-top: 10px;
}

.inq-empty {
  text-align: center;
  padding: 40px 20px;
}
</style>
