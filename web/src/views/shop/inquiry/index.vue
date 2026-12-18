<!--
  作者: Void
  创建: 2026-12-18

  描述: 询价跟进页（运营主战场）：状态 tab 队列 + 详情抽屉（联系方式一键复制、需求快照、内部备注）+
  状态推进 / 关闭 / 交付填 key 弹窗——P0 闭环（报价大厅与询价单设计 §6.2）
-->
<template>
  <div class="page-container">
    <el-card>
      <el-form class="search-bar" inline :model="queryParam" @submit.prevent>
        <el-form-item label="关键字">
          <el-input
            v-model="queryParam.keyword"
            placeholder="模型 / 联系方式 / 公司名 / 会员昵称"
            clearable
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleQuery">
            查询
          </el-button>
          <el-button @click="handleReset">
            重置
          </el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card class="table-card">
      <el-tabs v-model="queryParam.status" @tab-change="handleQuery">
        <el-tab-pane
          v-for="opt in STATUS_TABS"
          :key="opt.value"
          :label="opt.label"
          :name="opt.value"
        />
      </el-tabs>

      <ApphubTable :columns="columns" :data="tableData" :loading="loading">
        <template #model="{ row }">
          <div class="inquiry-model">
            {{ row.modelDisplayName || row.modelName }}
          </div>
          <div class="inquiry-model-sub">
            {{ row.vendor }} · {{ row.sourceType === 'cloud' ? `云厂商 ${row.cloudVendor}` : '原厂直采' }} · {{ row.region === 'overseas' ? '海外' : '国内' }}
          </div>
        </template>
        <template #discount="{ row }">
          {{ (row.discountPermille / 100).toFixed(1) }} 折
        </template>
        <template #monthly="{ row }">
          ¥{{ (row.monthlyCents / 100).toLocaleString() }}
        </template>
        <template #contact="{ row }">
          <div class="inquiry-contact">
            <span>{{ row.contactPhone || row.contactWx || row.contactEmail || '-' }}</span>
            <el-button
              v-hasPermi="'shop:inquiry:manage'"
              link
              size="small"
              @click="copyContact(row)"
            >
              复制
            </el-button>
          </div>
        </template>
        <template #status="{ row }">
          <el-tag :type="STATUS_META[row.status]?.type ?? 'info'" size="small">
            {{ STATUS_META[row.status]?.label ?? row.status }}
          </el-tag>
        </template>
        <template #action="{ row }">
          <el-button
            v-hasPermi="'shop:inquiry:manage'"
            link
            type="primary"
            @click="openDetail(row)"
          >
            详情
          </el-button>
        </template>
      </ApphubTable>

      <el-pagination
        class="pagination-bar"
        layout="total, sizes, prev, pager, next, jumper"
        :total="total"
        :current-page="queryParam.pageNo"
        :page-size="queryParam.pageSize"
        :page-sizes="[10, 20, 50, 100]"
        @current-change="handlePageChange"
        @size-change="handleSizeChange"
      />
    </el-card>

    <!-- 详情抽屉 -->
    <el-drawer v-model="detailVisible" title="询价单详情" size="520px">
      <template v-if="current">
        <el-descriptions :column="1" size="small" border>
          <el-descriptions-item label="状态">
            <el-tag :type="STATUS_META[current.status]?.type ?? 'info'" size="small">
              {{ STATUS_META[current.status]?.label ?? current.status }}
            </el-tag>
            <span v-if="current.closedReason" class="inquiry-closed-reason">
              {{ current.closedReason }}
            </span>
          </el-descriptions-item>
          <el-descriptions-item label="模型需求">
            {{ current.modelDisplayName || current.modelName }}（{{ current.vendor }} ·
            {{ current.sourceType === 'cloud' ? `云厂商 ${current.cloudVendor}` : '原厂直采' }} ·
            {{ current.region === 'overseas' ? '海外版' : '国内版' }} ·
            报价 {{ (current.discountPermille / 100).toFixed(1) }} 折）
          </el-descriptions-item>
          <el-descriptions-item label="供应商">
            {{ current.supplierShortName }}（{{ current.supplierCode }}）
          </el-descriptions-item>
          <el-descriptions-item label="月消耗额度">
            ¥{{ (current.monthlyCents / 100).toLocaleString() }}（按原价计）
          </el-descriptions-item>
          <el-descriptions-item label="会员">
            {{ current.memberNickname ?? current.memberId }}
          </el-descriptions-item>
          <el-descriptions-item label="联系方式">
            <div class="inquiry-contact">
              <span>手机：{{ current.contactPhone || '-' }} · 微信：{{ current.contactWx || '-' }} · 邮箱：{{ current.contactEmail || '-' }}</span>
              <el-button link size="small" @click="copyContact(current)">
                一键复制
              </el-button>
            </div>
          </el-descriptions-item>
          <el-descriptions-item label="公司名">
            {{ current.company || '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="备注">
            {{ current.note || '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="期望交付">
            {{ current.expectDelivery || '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="内部备注">
            {{ current.adminNote || '-' }}
          </el-descriptions-item>
        </el-descriptions>

        <div class="inquiry-actions">
          <el-button
            v-if="current.status === 'pending'"
            v-hasPermi="'shop:inquiry:manage'"
            type="primary"
            @click="doAdvance('contacted')"
          >
            标记已联系
          </el-button>
          <el-button
            v-if="current.status === 'contacted'"
            v-hasPermi="'shop:inquiry:manage'"
            type="primary"
            @click="doAdvance('quoted')"
          >
            标记已报价
          </el-button>
          <el-button
            v-if="current.status === 'quoted'"
            v-hasPermi="'shop:inquiry:manage'"
            type="primary"
            @click="doAdvance('paid')"
          >
            标记已付款
          </el-button>
          <el-button
            v-if="current.status === 'paid'"
            v-hasPermi="'shop:inquiry:manage'"
            type="success"
            @click="deliverVisible = true"
          >
            交付填 key
          </el-button>
          <el-button
            v-if="current.status === 'delivered'"
            v-hasPermi="'shop:inquiry:manage'"
            type="primary"
            @click="doAdvance('completed')"
          >
            标记已完成
          </el-button>
          <el-button
            v-if="!['delivered', 'completed', 'closed'].includes(current.status)"
            v-hasPermi="'shop:inquiry:manage'"
            type="danger"
            plain
            @click="closeVisible = true"
          >
            关闭
          </el-button>
        </div>
      </template>
    </el-drawer>

    <!-- 关闭弹窗（原因必填） -->
    <el-dialog v-model="closeVisible" title="关闭询价单" width="460px" :close-on-click-modal="false">
      <el-form label-width="80px">
        <el-form-item label="关闭原因" required>
          <el-select v-model="closeReason" placeholder="选择或填写流失原因" filterable allow-create>
            <el-option v-for="reason in CLOSE_REASONS" :key="reason" :label="reason" :value="reason" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="closeVisible = false">
          取消
        </el-button>
        <el-button type="danger" :loading="submitting" @click="doClose">
          确认关闭
        </el-button>
      </template>
    </el-dialog>

    <!-- 交付弹窗 -->
    <el-dialog v-model="deliverVisible" title="交付填 key" width="560px" :close-on-click-modal="false">
      <el-form label-width="110px">
        <el-form-item label="API key" required>
          <el-input
            v-model="deliverForm.apiKey"
            type="textarea"
            :rows="4"
            placeholder="一行一个，支持多 key"
          />
        </el-form-item>
        <el-form-item label="base_url">
          <el-input v-model.trim="deliverForm.baseUrl" maxlength="255" placeholder="选填，如 https://api.example.com" />
        </el-form-item>
        <el-form-item label="实际成交折扣" required>
          <el-input-number v-model="deliverForm.rateZhe" :min="0.1" :max="10" :step="0.05" />
          <span class="inquiry-field-hint">折（千分比 {{ Math.round((deliverForm.rateZhe || 0) * 100) }}）</span>
        </el-form-item>
        <el-form-item label="供应商成本折扣" required>
          <el-input-number v-model="deliverForm.costRateZhe" :min="0.1" :max="10" :step="0.05" />
          <span class="inquiry-field-hint">折（千分比 {{ Math.round((deliverForm.costRateZhe || 0) * 100) }}）——毛利回溯字段</span>
        </el-form-item>
        <el-form-item label="key 有效期">
          <el-date-picker v-model="deliverForm.keyValidUntil" type="date" value-format="YYYY-MM-DD" placeholder="选填，不填为长期" />
        </el-form-item>
        <el-form-item label="交付备注">
          <el-input v-model.trim="deliverForm.adminNote" maxlength="500" placeholder="买家不可见" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="deliverVisible = false">
          取消
        </el-button>
        <el-button type="success" :loading="submitting" @click="doDeliver">
          确认交付
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ElMessage } from 'element-plus'
import { onMounted, reactive, ref } from 'vue'

import type { InquiryVO } from '@/api/shop/inquiry'
import { advanceInquiry, closeInquiry, deliverInquiry, getInquiryPage } from '@/api/shop/inquiry'
import ApphubTable from '@/components/ApphubTable/index.vue'
import type { ApphubTableColumn } from '@/components/ApphubTable/types'
import { dateTimeFormatter } from '@/utils/format'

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

const STATUS_META: Record<string, { label: string, type: 'success' | 'warning' | 'danger' | 'info' | 'primary' }> = {
  pending: { label: '待跟进', type: 'warning' },
  contacted: { label: '已联系', type: 'primary' },
  quoted: { label: '已报价', type: 'primary' },
  paid: { label: '待交付', type: 'primary' },
  delivered: { label: '已交付', type: 'success' },
  completed: { label: '已完成', type: 'success' },
  closed: { label: '已关闭', type: 'info' },
}

/** 流水线流失原因（可自创） */
const CLOSE_REASONS = ['价格不合适', '已从别处买', '需求取消', '联系不上']

const columns: ApphubTableColumn[] = [
  { field: 'model', title: '模型需求', minWidth: 200, slot: 'model' },
  { field: 'discountPermille', title: '报价折扣', width: 90, slot: 'discount' },
  { field: 'monthlyCents', title: '月消耗额度', minWidth: 120, slot: 'monthly' },
  { field: 'supplierShortName', title: '供应商', minWidth: 130, formatter: ({ row }) => `${row.supplierShortName}（${row.supplierCode}）` },
  { field: 'contact', title: '联系方式', minWidth: 170, slot: 'contact' },
  { field: 'company', title: '公司', minWidth: 120, formatter: ({ cellValue }) => cellValue || '-' },
  { field: 'status', title: '状态', width: 90, slot: 'status' },
  { field: 'lastAt', title: '最后动态', minWidth: 170, formatter: dateTimeFormatter },
  { field: 'action', title: '操作', width: 80, fixed: 'right', slot: 'action' },
]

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

function handleSizeChange(pageSize: number): void {
  queryParam.pageSize = pageSize
  queryParam.pageNo = 1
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
