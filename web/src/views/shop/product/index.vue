<!--
  作者: Void
  创建: 2026-12-17

  描述: 商品审核定价页：关键字 / 状态筛选 + 全状态分页列表 + 审核定价格式弹窗 + 强管控（暂停 / 下架）+ 导入批次抽屉
-->
<template>
  <div class="page-container">
    <el-card>
      <el-form class="search-bar" inline :model="queryParam" @submit.prevent>
        <el-form-item label="关键字">
          <el-input
            v-model="queryParam.keyword"
            placeholder="商品名称模糊匹配"
            clearable
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="状态">
          <el-select
            v-model="queryParam.status"
            placeholder="全部"
            clearable
            style="width: 120px"
            @update:model-value="handleQuery"
          >
            <el-option
              v-for="opt in PRODUCT_STATUS_OPTIONS"
              :key="opt.value"
              :label="opt.label"
              :value="opt.value"
            />
          </el-select>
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
      <ApphubTable :columns="columns" :data="tableData" :loading="loading">
        <template #status="{ row }">
          <el-tag v-if="PRODUCT_STATUS_META[row.status]" :type="PRODUCT_STATUS_META[row.status].type" size="small">
            {{ PRODUCT_STATUS_META[row.status].label }}
          </el-tag>
          <span v-else>{{ row.status }}</span>
        </template>
        <template #keyCount="{ row }">
          <span v-if="row.keyCount" class="key-count">
            可用 {{ row.keyCount.available }} · 预留 {{ row.keyCount.reserved }} ·
            已交付 {{ row.keyCount.delivered }} · 已停用 {{ row.keyCount.disabled }}
          </span>
          <span v-else>-</span>
        </template>
        <template #action="{ row }">
          <el-button
            v-if="row.status === 'pending'"
            v-hasPermi="'shop:product:review'"
            link
            type="primary"
            @click="openReview(row)"
          >
            审核
          </el-button>
          <el-button
            v-if="row.status === 'on_sale'"
            v-hasPermi="'shop:product:manage'"
            link
            type="warning"
            @click="handlePause(row)"
          >
            暂停供货
          </el-button>
          <el-button
            v-if="row.status === 'on_sale' || row.status === 'paused'"
            v-hasPermi="'shop:product:manage'"
            link
            type="danger"
            @click="handleOffSale(row)"
          >
            下架
          </el-button>
          <el-button
            v-hasPermi="'shop:product:review'"
            link
            type="primary"
            @click="openBatches(row)"
          >
            批次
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

    <ProductReviewDialog ref="reviewDialogRef" @saved="loadTable" />
    <BatchDrawer ref="batchDrawerRef" />
  </div>
</template>

<script setup lang="ts">
import { ElMessage, ElMessageBox } from 'element-plus'
import { onMounted, reactive, ref } from 'vue'

import type { ProductVO } from '@/api/shop/product'
import { getProductPage, offSaleProduct, pauseProduct } from '@/api/shop/product'
import ApphubTable from '@/components/ApphubTable/index.vue'
import type { ApphubTableColumn } from '@/components/ApphubTable/types'
import { dateTimeFormatter, priceFormatter } from '@/utils/format'
import BatchDrawer from '@/views/shop/product/components/BatchDrawer.vue'
import ProductReviewDialog from '@/views/shop/product/components/ProductReviewDialog.vue'

// 与路由 name 对齐（keep-alive 缓存键契约）
defineOptions({ name: 'ShopProduct' })

/** 商品状态 → 展示文案与 ElTag 配色（七态状态机，取值域见 server shop.constants；shop 状态不走字典表） */
const PRODUCT_STATUS_META: Record<string, { label: string, type: 'primary' | 'success' | 'warning' | 'danger' | 'info' }> = {
  draft: { label: '草稿', type: 'info' },
  pending: { label: '待审核', type: 'warning' },
  approved: { label: '已过审', type: 'primary' },
  on_sale: { label: '在售', type: 'success' },
  rejected: { label: '已驳回', type: 'danger' },
  paused: { label: '已暂停', type: 'warning' },
  off_sale: { label: '已下架', type: 'info' },
}

/** 状态筛选下拉选项（由 META 派生，避免双处维护） */
const PRODUCT_STATUS_OPTIONS = Object.entries(PRODUCT_STATUS_META).map(
  ([value, meta]) => ({ value, label: meta.label }),
)

/** 列定义（field 即列宽 / 列序持久化标识，设计见 docs/前端/表格组件设计.md） */
const columns: ApphubTableColumn[] = [
  { field: 'title', title: '名称', minWidth: 160 },
  { field: 'category', title: '分类', width: 100 },
  { field: 'redemptionFamily', title: '兑换体系', minWidth: 120 },
  { field: 'spec', title: '规格', minWidth: 120 },
  { field: 'retailPrice', title: '零售价（元）', width: 110, formatter: priceFormatter },
  { field: 'supplyPrice', title: '供货价（元）', width: 110, formatter: priceFormatter },
  { field: 'status', title: '状态', width: 90, slot: 'status' },
  { field: 'keyCount', title: '卡密计数', minWidth: 220, slot: 'keyCount' },
  { field: 'createTime', title: '申请时间', width: 170, formatter: dateTimeFormatter },
  { field: 'action', title: '操作', width: 190, fixed: 'right', slot: 'action' },
]

const loading = ref(false)
const tableData = ref<ProductVO[]>([])
const total = ref(0)

const queryParam = reactive({
  pageNo: 1,
  pageSize: 10,
  keyword: '',
  status: undefined as string | undefined,
})

const reviewDialogRef = ref<InstanceType<typeof ProductReviewDialog>>()
const batchDrawerRef = ref<InstanceType<typeof BatchDrawer>>()

onMounted(() => {
  loadTable()
})

async function loadTable(): Promise<void> {
  loading.value = true
  try {
    const page = await getProductPage({
      pageNo: queryParam.pageNo,
      pageSize: queryParam.pageSize,
      keyword: queryParam.keyword || undefined,
      status: queryParam.status || undefined,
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
  queryParam.status = undefined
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

function openReview(product: ProductVO): void {
  reviewDialogRef.value?.open(product)
}

function openBatches(product: ProductVO): void {
  batchDrawerRef.value?.open(product)
}

/** 强管控前先二次确认（暂停阻止新单，在售订单不受影响） */
async function handlePause(product: ProductVO): Promise<void> {
  const confirmed = await ElMessageBox.confirm(
    `确定暂停商品「${product.title}」的供货吗？暂停后买家无法下单，可再次恢复。`,
    '提示',
    { type: 'warning' },
  )
    .then(() => true)
    .catch(() => false)
  if (!confirmed) {
    return
  }
  await pauseProduct(product.id)
  ElMessage.success('已暂停供货')
  loadTable()
}

/** 强管控下架前先二次确认（门展不可见，历史订单仍可查） */
async function handleOffSale(product: ProductVO): Promise<void> {
  const confirmed = await ElMessageBox.confirm(
    `确定将商品「${product.title}」下架吗？下架后门展不可见，历史订单仍可查。`,
    '提示',
    { type: 'warning' },
  )
    .then(() => true)
    .catch(() => false)
  if (!confirmed) {
    return
  }
  await offSaleProduct(product.id)
  ElMessage.success('已下架')
  loadTable()
}
</script>

<style scoped>
/* 卡密四态计数：次要文本色，避免与主内容抢视觉 */
.key-count {
  color: var(--apphub-text-secondary, #909399);
  font-size: 12px;
}
</style>
