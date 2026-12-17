<!--
  作者: Void
  创建: 2026-12-17

  描述: 订单查询页：订单号关键字 / 状态筛选 + 全状态分页列表（含成交价与成本快照）+ 详情抽屉（完整字段与事件时间线）
-->
<template>
  <div class="page-container">
    <el-card>
      <el-form class="search-bar" inline :model="queryParam" @submit.prevent>
        <el-form-item label="关键字">
          <el-input
            v-model="queryParam.keyword"
            placeholder="订单号精确匹配"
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
              v-for="opt in ORDER_STATUS_OPTIONS"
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
          <el-tag v-if="ORDER_STATUS_META[row.status]" :type="ORDER_STATUS_META[row.status].type" size="small">
            {{ ORDER_STATUS_META[row.status].label }}
          </el-tag>
          <span v-else>{{ row.status }}</span>
        </template>
        <template #verifyStatus="{ row }">
          <el-tag v-if="row.verifyStatus && VERIFY_STATUS_META[row.verifyStatus]" :type="VERIFY_STATUS_META[row.verifyStatus].type" size="small">
            {{ VERIFY_STATUS_META[row.verifyStatus].label }}
          </el-tag>
          <span v-else>{{ row.verifyStatus ?? '-' }}</span>
        </template>
        <template #action="{ row }">
          <el-button
            v-hasPermi="'shop:order:query'"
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

    <OrderDetailDrawer ref="detailDrawerRef" />
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'

import type { OrderVO } from '@/api/shop/order'
import { getOrderPage } from '@/api/shop/order'
import ApphubTable from '@/components/ApphubTable/index.vue'
import type { ApphubTableColumn } from '@/components/ApphubTable/types'
import { dateTimeFormatter, priceFormatter } from '@/utils/format'
import OrderDetailDrawer from '@/views/shop/order/components/OrderDetailDrawer.vue'
import { ORDER_STATUS_META, ORDER_STATUS_OPTIONS, VERIFY_STATUS_META } from '@/views/shop/order/status'

// 与路由 name 对齐（keep-alive 缓存键契约）
defineOptions({ name: 'ShopOrder' })

/** 未登记渠道原样展示，无支付单返回占位符 */
function channelFormatter({ cellValue }: { cellValue: string | null }): string {
  return cellValue ?? '-'
}

/** 列定义（field 即列宽 / 列序持久化标识，设计见 docs/前端/表格组件设计.md） */
const columns: ApphubTableColumn[] = [
  { field: 'orderNo', title: '订单号', minWidth: 190 },
  { field: 'supplierName', title: '供应商', minWidth: 110, formatter: ({ cellValue }) => cellValue ?? '-' },
  { field: 'productTitle', title: '商品', minWidth: 150 },
  { field: 'spec', title: '规格', minWidth: 110 },
  { field: 'unitPrice', title: '成交价（元）', width: 105, align: 'right', formatter: priceFormatter },
  { field: 'supplyPrice', title: '成本（元）', width: 100, align: 'right', formatter: priceFormatter },
  { field: 'status', title: '状态', width: 100, slot: 'status' },
  { field: 'channel', title: '渠道', width: 80, formatter: channelFormatter },
  { field: 'verifyStatus', title: '核对状态', width: 90, slot: 'verifyStatus' },
  { field: 'payDeadline', title: '支付截止', width: 170, formatter: dateTimeFormatter },
  { field: 'paidAt', title: '支付时间', width: 170, formatter: dateTimeFormatter },
  { field: 'createTime', title: '创建时间', width: 170, formatter: dateTimeFormatter },
  { field: 'action', title: '操作', width: 80, fixed: 'right', slot: 'action' },
]

const loading = ref(false)
const tableData = ref<OrderVO[]>([])
const total = ref(0)

const queryParam = reactive({
  pageNo: 1,
  pageSize: 10,
  keyword: '',
  status: undefined as string | undefined,
})

const detailDrawerRef = ref<InstanceType<typeof OrderDetailDrawer>>()

onMounted(() => {
  loadTable()
})

async function loadTable(): Promise<void> {
  loading.value = true
  try {
    const page = await getOrderPage({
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

function openDetail(order: OrderVO): void {
  detailDrawerRef.value?.open(order.id)
}
</script>
