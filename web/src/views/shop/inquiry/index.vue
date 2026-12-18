<!--
  作者: Void
  创建: 2026-12-18

  描述: 询价跟进页（Tailwind + 自研组件体系，Element Plus 退出示范）：状态筛选队列 +
  详情抽屉（联系方式一键复制、需求快照、内部备注）+ 状态推进 / 关闭 / 交付弹窗
  （报价大厅与询价单设计 §6.2）
-->
<template>
  <div class="ui-container py-6">
    <UiCard class="mb-4 p-4">
      <div class="flex flex-wrap items-center gap-2.5">
        <UiInput v-model="queryParam.keyword" class="!w-72" placeholder="模型 / 联系方式 / 公司名 / 会员昵称" @keyup.enter="handleQuery" />
        <UiButton variant="primary" @click="handleQuery">
          查询
        </UiButton>
        <UiButton @click="handleReset">
          重置
        </UiButton>
      </div>
    </UiCard>

    <UiCard class="overflow-hidden">
      <div class="flex flex-wrap gap-1.5 border-b border-border px-4 py-3">
        <button
          v-for="opt in STATUS_TABS"
          :key="opt.value"
          type="button"
          :class="[
            'rounded-full px-3 py-1 text-[13px] transition',
            queryParam.status === opt.value ? 'bg-primary text-primary-fg' : 'border border-border text-muted hover:border-primary/50 hover:text-primary',
          ]"
          @click="switchTab(opt.value)"
        >
          {{ opt.label }}
        </button>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full border-collapse text-sm">
          <thead>
            <tr class="border-b border-border text-left text-xs text-muted">
              <th class="px-4 py-2.5 font-medium">
                模型需求
              </th>
              <th class="px-4 py-2.5 font-medium">
                报价折扣
              </th>
              <th class="px-4 py-2.5 font-medium">
                月消耗额度
              </th>
              <th class="px-4 py-2.5 font-medium">
                供应商
              </th>
              <th class="px-4 py-2.5 font-medium">
                联系方式
              </th>
              <th class="px-4 py-2.5 font-medium">
                公司
              </th>
              <th class="px-4 py-2.5 font-medium">
                状态
              </th>
              <th class="px-4 py-2.5 font-medium">
                最后动态
              </th>
              <th class="px-4 py-2.5 font-medium">
                操作
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in tableData" :key="row.id" class="border-b border-border/60 transition hover:bg-primary-soft/40">
              <td class="px-4 py-2.5">
                <div class="font-semibold text-fg">
                  {{ row.modelDisplayName || row.modelName }}
                </div>
                <div class="text-xs text-muted">
                  {{ row.vendor }} · {{ row.sourceType === 'cloud' ? `云厂商 ${row.cloudVendor}` : '原厂直采' }} · {{ row.region === 'overseas' ? '海外' : '国内' }}
                </div>
              </td>
              <td class="px-4 py-2.5 font-mono-ui font-bold text-primary">
                {{ (row.discountPermille / 100).toFixed(1) }} 折
              </td>
              <td class="px-4 py-2.5">
                ¥{{ (row.monthlyCents / 100).toLocaleString() }}
              </td>
              <td class="px-4 py-2.5 text-muted">
                {{ row.supplierShortName }}（{{ row.supplierCode }}）
              </td>
              <td class="px-4 py-2.5">
                <div class="flex items-center gap-1.5">
                  <span>{{ row.contactPhone || row.contactWx || row.contactEmail || '-' }}</span>
                  <button
                    v-hasPermi="'shop:inquiry:manage'"
                    class="text-xs text-primary hover:underline"
                    type="button"
                    @click="copyContact(row)"
                  >
                    复制
                  </button>
                </div>
              </td>
              <td class="px-4 py-2.5 text-muted">
                {{ row.company || '-' }}
              </td>
              <td class="px-4 py-2.5">
                <UiBadge :variant="STATUS_META[row.status]?.variant ?? 'neutral'">
                  {{ STATUS_META[row.status]?.label ?? row.status }}
                </UiBadge>
              </td>
              <td class="px-4 py-2.5 text-muted">
                {{ formatDateTime(row.lastAt) }}
              </td>
              <td class="px-4 py-2.5">
                <button
                  v-hasPermi="'shop:inquiry:manage'"
                  class="text-primary hover:underline"
                  type="button"
                  @click="openDetail(row)"
                >
                  详情
                </button>
              </td>
            </tr>
            <tr v-if="tableData.length === 0 && !loading">
              <td colspan="9" class="py-10 text-center text-muted">
                暂无询价单
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="flex items-center justify-between border-t border-border px-4 py-2.5 text-[13px] text-muted">
        <span>共 {{ total }} 条 · 第 {{ queryParam.pageNo }} / {{ totalPages }} 页</span>
        <div class="flex gap-2">
          <UiButton size="sm" :disabled="queryParam.pageNo <= 1 || loading" @click="handlePageChange(queryParam.pageNo - 1)">
            上一页
          </UiButton>
          <UiButton size="sm" :disabled="queryParam.pageNo >= totalPages || loading" @click="handlePageChange(queryParam.pageNo + 1)">
            下一页
          </UiButton>
        </div>
      </div>
    </UiCard>

    <!-- 详情抽屉 -->
    <UiDrawer :open="detailVisible" title="询价单详情" @close="detailVisible = false">
      <template v-if="current">
        <dl class="m-0 flex flex-col gap-3 text-sm">
          <div class="flex items-center justify-between">
            <dt class="text-muted">
              状态
            </dt>
            <dd class="m-0 flex items-center gap-2">
              <UiBadge :variant="STATUS_META[current.status]?.variant ?? 'neutral'">
                {{ STATUS_META[current.status]?.label ?? current.status }}
              </UiBadge>
              <span v-if="current.closedReason" class="text-xs text-muted">{{ current.closedReason }}</span>
            </dd>
          </div>
          <div class="flex justify-between gap-3">
            <dt class="shrink-0 text-muted">
              模型需求
            </dt>
            <dd class="m-0 text-right text-fg">
              {{ current.modelDisplayName || current.modelName }}（{{ current.vendor }} ·
              {{ current.sourceType === 'cloud' ? `云厂商 ${current.cloudVendor}` : '原厂直采' }} ·
              {{ current.region === 'overseas' ? '海外版' : '国内版' }} ·
              报价 {{ (current.discountPermille / 100).toFixed(1) }} 折）
            </dd>
          </div>
          <div class="flex justify-between">
            <dt class="text-muted">
              供应商
            </dt>
            <dd class="m-0">
              {{ current.supplierShortName }}（{{ current.supplierCode }}）
            </dd>
          </div>
          <div class="flex justify-between">
            <dt class="text-muted">
              月消耗额度
            </dt>
            <dd class="m-0">
              ¥{{ (current.monthlyCents / 100).toLocaleString() }}（按原价计）
            </dd>
          </div>
          <div class="flex justify-between">
            <dt class="text-muted">
              会员
            </dt>
            <dd class="m-0">
              {{ current.memberNickname ?? current.memberId }}
            </dd>
          </div>
          <div class="flex items-start justify-between gap-3">
            <dt class="shrink-0 text-muted">
              联系方式
            </dt>
            <dd class="m-0 flex items-center gap-1.5 text-right">
              <span>手机：{{ current.contactPhone || '-' }} · 微信：{{ current.contactWx || '-' }} · 邮箱：{{ current.contactEmail || '-' }}</span>
              <button
                v-hasPermi="'shop:inquiry:manage'"
                class="text-xs text-primary hover:underline"
                type="button"
                @click="copyContact(current)"
              >
                一键复制
              </button>
            </dd>
          </div>
          <div class="flex justify-between">
            <dt class="text-muted">
              公司名
            </dt>
            <dd class="m-0">
              {{ current.company || '-' }}
            </dd>
          </div>
          <div class="flex justify-between gap-3">
            <dt class="shrink-0 text-muted">
              备注
            </dt>
            <dd class="m-0 text-right">
              {{ current.note || '-' }}
            </dd>
          </div>
          <div class="flex justify-between">
            <dt class="text-muted">
              期望交付
            </dt>
            <dd class="m-0">
              {{ current.expectDelivery || '-' }}
            </dd>
          </div>
          <div class="flex justify-between gap-3">
            <dt class="shrink-0 text-muted">
              内部备注
            </dt>
            <dd class="m-0 text-right">
              {{ current.adminNote || '-' }}
            </dd>
          </div>
        </dl>

        <div class="mt-5 flex flex-wrap gap-2 border-t border-dashed border-border pt-4">
          <UiButton
            v-if="current.status === 'pending'"
            v-hasPermi="'shop:inquiry:manage'"
            variant="primary"
            @click="doAdvance('contacted')"
          >
            标记已联系
          </UiButton>
          <UiButton
            v-if="current.status === 'contacted'"
            v-hasPermi="'shop:inquiry:manage'"
            variant="primary"
            @click="doAdvance('quoted')"
          >
            标记已报价
          </UiButton>
          <UiButton
            v-if="current.status === 'quoted'"
            v-hasPermi="'shop:inquiry:manage'"
            variant="primary"
            @click="doAdvance('paid')"
          >
            标记已付款
          </UiButton>
          <UiButton
            v-if="current.status === 'paid'"
            v-hasPermi="'shop:inquiry:manage'"
            @click="deliverVisible = true"
          >
            交付填 key
          </UiButton>
          <UiButton
            v-if="current.status === 'delivered'"
            v-hasPermi="'shop:inquiry:manage'"
            variant="primary"
            @click="doAdvance('completed')"
          >
            标记已完成
          </UiButton>
          <UiButton
            v-if="!['delivered', 'completed', 'closed'].includes(current.status)"
            v-hasPermi="'shop:inquiry:manage'"
            variant="danger"
            @click="closeVisible = true"
          >
            关闭
          </UiButton>
        </div>
      </template>
    </UiDrawer>

    <!-- 关闭弹窗（原因必填） -->
    <UiDialog :open="closeVisible" title="关闭询价单" @close="closeVisible = false">
      <label class="block">
        <span class="mb-1.5 block text-[13px] font-medium text-muted">关闭原因（价格不合适 / 已从别处买 / 需求取消 / 联系不上）</span>
        <UiInput v-model="closeReason" maxlength="255" placeholder="选择或填写流失原因" />
      </label>
      <div class="mt-4 flex justify-end gap-2">
        <UiButton @click="closeVisible = false">
          取消
        </UiButton>
        <UiButton variant="danger" :loading="submitting" @click="doClose">
          确认关闭
        </UiButton>
      </div>
    </UiDialog>

    <!-- 交付弹窗 -->
    <UiDialog :open="deliverVisible" title="交付填 key" wide @close="deliverVisible = false">
      <form class="flex flex-col gap-3" @submit.prevent="doDeliver">
        <label class="block">
          <span class="mb-1.5 block text-[13px] font-medium text-muted">API key（一行一个，支持多 key）</span>
          <UiInput v-model="deliverForm.apiKey" as="textarea" :rows="4" placeholder="一行一个，支持多 key" />
        </label>
        <UiInput v-model="deliverForm.baseUrl" maxlength="255" placeholder="base_url（选填，如 https://api.example.com）" />
        <div class="grid grid-cols-2 gap-3">
          <label class="block">
            <span class="mb-1.5 block text-[13px] font-medium text-muted">实际成交折扣（折）</span>
            <UiInput
              v-model="deliverForm.rateZhe"
              type="number"
              step="0.05"
              min="0.1"
              max="10"
            />
            <span class="mt-1 block text-xs text-muted">千分比 {{ Math.round((deliverForm.rateZhe || 0) * 100) }}</span>
          </label>
          <label class="block">
            <span class="mb-1.5 block text-[13px] font-medium text-muted">供应商成本折扣（折）</span>
            <UiInput
              v-model="deliverForm.costRateZhe"
              type="number"
              step="0.05"
              min="0.1"
              max="10"
            />
            <span class="mt-1 block text-xs text-muted">千分比 {{ Math.round((deliverForm.costRateZhe || 0) * 100) }}——毛利回溯字段</span>
          </label>
        </div>
        <label class="block">
          <span class="mb-1.5 block text-[13px] font-medium text-muted">key 有效期</span>
          <input
            v-model="deliverForm.keyValidUntil"
            type="date"
            class="h-10 w-full rounded-lg border border-border bg-card px-3 text-sm text-fg focus:border-primary focus:outline-none"
          >
        </label>
        <UiInput v-model="deliverForm.adminNote" maxlength="500" placeholder="交付备注（买家不可见）" />
        <div class="mt-1 flex justify-end gap-2">
          <UiButton @click="deliverVisible = false">
            取消
          </UiButton>
          <UiButton variant="primary" type="submit" :loading="submitting">
            确认交付
          </UiButton>
        </div>
      </form>
    </UiDialog>
  </div>
</template>

<script setup lang="ts">
import { ElMessage } from 'element-plus'
import { computed, onMounted, reactive, ref } from 'vue'

import type { InquiryVO } from '@/api/shop/inquiry'
import { advanceInquiry, closeInquiry, deliverInquiry, getInquiryPage } from '@/api/shop/inquiry'

// 与路由 name 对齐（keep-alive 缓存键契约）
defineOptions({ name: 'ShopInquiry' })

/** 状态 tab（队列主视角：待跟进默认首位） */
const STATUS_TABS = [
  { value: 'pending', label: '待跟进' },
  { value: 'contacted', label: '已联系' },
  { value: 'quoted', label: '已报价' },
  { value: 'paid', label: '待交付' },
  { value: 'delivered', label: '已交付' },
  { value: 'completed', label: '已完成' },
  { value: 'closed', label: '已关闭' },
  { value: '', label: '全部' },
]

const STATUS_META: Record<string, { label: string, variant: 'success' | 'warning' | 'danger' | 'info' | 'neutral' }> = {
  pending: { label: '待跟进', variant: 'warning' },
  contacted: { label: '已联系', variant: 'info' },
  quoted: { label: '已报价', variant: 'info' },
  paid: { label: '待交付', variant: 'info' },
  delivered: { label: '已交付', variant: 'success' },
  completed: { label: '已完成', variant: 'success' },
  closed: { label: '已关闭', variant: 'neutral' },
}


const loading = ref(false)
const tableData = ref<InquiryVO[]>([])
const total = ref(0)

const queryParam = reactive({
  pageNo: 1,
  pageSize: 10,
  status: 'pending',
  keyword: '',
})

const detailVisible = ref(false)
const current = ref<InquiryVO | null>(null)
const closeVisible = ref(false)
const closeReason = ref('')
const deliverVisible = ref(false)
const submitting = ref(false)
const deliverForm = reactive({
  apiKey: '',
  baseUrl: '',
  rateZhe: 4,
  costRateZhe: 3.5,
  keyValidUntil: '',
  adminNote: '',
})

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / queryParam.pageSize)))

function switchTab(value: string): void {
  queryParam.status = value
  handleQuery()
}

onMounted(() => {
  loadTable()
})

async function loadTable(): Promise<void> {
  loading.value = true
  try {
    const page = await getInquiryPage({
      pageNo: queryParam.pageNo,
      pageSize: queryParam.pageSize,
      status: queryParam.status || undefined,
      keyword: queryParam.keyword || undefined,
    })
    tableData.value = page.list
    total.value = page.total
  }
  finally {
    loading.value = false
  }
}

function handleQuery(): void {
  queryParam.pageNo = 1
  loadTable()
}

function handleReset(): void {
  queryParam.keyword = ''
  queryParam.status = 'pending'
  handleQuery()
}

function handlePageChange(pageNo: number): void {
  queryParam.pageNo = pageNo
  loadTable()
}

/** 联系方式一键复制（详情查看本身已留操作日志） */
async function copyContact(row: InquiryVO): Promise<void> {
  const text = [row.contactPhone, row.contactWx, row.contactEmail].filter(Boolean).join(' / ')
  try {
    await navigator.clipboard.writeText(text)
    ElMessage.success('联系方式已复制')
  } catch {
    ElMessage.warning(text)
  }
}

function openDetail(row: InquiryVO): void {
  current.value = row
  detailVisible.value = true
}

async function doAdvance(status: 'contacted' | 'quoted' | 'paid' | 'completed'): Promise<void> {
  if (!current.value) return
  submitting.value = true
  try {
    await advanceInquiry(current.value.id, status)
    current.value.status = status
    ElMessage.success('状态已推进')
    await loadTable()
  }
  finally {
    submitting.value = false
  }
}

async function doClose(): Promise<void> {
  if (!current.value) return
  if (!closeReason.value.trim()) {
    ElMessage.warning('请填写关闭原因')
    return
  }
  submitting.value = true
  try {
    await closeInquiry(current.value.id, closeReason.value.trim())
    ElMessage.success('询价单已关闭')
    closeVisible.value = false
    detailVisible.value = false
    await loadTable()
  }
  finally {
    submitting.value = false
  }
}

async function doDeliver(): Promise<void> {
  if (!current.value) return
  if (!deliverForm.apiKey.trim()) {
    ElMessage.warning('请填写交付 key')
    return
  }
  submitting.value = true
  try {
    await deliverInquiry(current.value.id, {
      apiKey: deliverForm.apiKey,
      baseUrl: deliverForm.baseUrl || undefined,
      ratePermille: Math.round((deliverForm.rateZhe || 0) * 100),
      costRatePermille: Math.round((deliverForm.costRateZhe || 0) * 100),
      keyValidUntil: deliverForm.keyValidUntil || undefined,
      adminNote: deliverForm.adminNote || undefined,
    })
    ElMessage.success('已交付（买家可在「我的询价」查看 key）')
    deliverVisible.value = false
    detailVisible.value = false
    await loadTable()
  }
  finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.inquiry-model {
  font-weight: 600;
}

.inquiry-model-sub {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.inquiry-contact {
  display: flex;
  align-items: center;
  gap: 6px;
}

.inquiry-closed-reason {
  margin-left: 8px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.inquiry-actions {
  margin-top: 20px;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.inquiry-field-hint {
  margin-left: 8px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
</style>
