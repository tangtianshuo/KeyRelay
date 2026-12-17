<!--
  作者: Void
  创建: 2026-12-17

  描述: 支付异常页：长时间预留 / 金额不符 / 结果不明订单的分页跟进列表（含核对不符原因全文提示），详情复用订单详情抽屉
-->
<template>
  <div class="page-container">
    <el-alert
      class="page-alert"
      type="warning"
      :closable="false"
      show-icon
      title="长时间预留 / 金额不符 / 结果不明的订单在此跟进处理"
    />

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
        <template #verifyNote="{ row }">
          <el-tooltip v-if="row.verifyNote" placement="top">
            <template #content>
              <span class="verify-note-content">{{ row.verifyNote }}</span>
            </template>
            <span class="verify-note">{{ row.verifyNote }}</span>
          </el-tooltip>
          <span v-else>-</span>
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
import { getAnomalyPage } from '@/api/shop/order'
import ApphubTable from '@/components/ApphubTable/index.vue'
import type { ApphubTableColumn } from '@/components/ApphubTable/types'
import { dateTimeFormatter, priceFormatter } from '@/utils/format'
import OrderDetailDrawer from '@/views/shop/order/components/OrderDetailDrawer.vue'
import { ORDER_STATUS_META, VERIFY_STATUS_META } from '@/views/shop/order/status'

// 与路由 name 对齐（keep-alive 缓存键契约）
defineOptions({ name: 'ShopAnomaly' })

/** 未登记渠道原样展示，无支付单返回占位符 */
function channelFormatter({ cellValue }: { cellValue: string | null }): string {
  return cellValue ?? '-'
}

/** 列定义：同订单列 + 核对不符原因列（field 即列宽 / 列序持久化标识） */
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
  { field: 'verifyNote', title: '不符原因', minWidth: 160, slot: 'verifyNote' },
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
})

const detailDrawerRef = ref<InstanceType<typeof OrderDetailDrawer>>()

onMounted(() => {
  loadTable()
})

/** 异常列表无筛选参数，仅分页拉取 */
async function loadTable(): Promise<void> {
  loading.value = true
  try {
    const page = await getAnomalyPage({
      pageNo: queryParam.pageNo,
      pageSize: queryParam.pageSize,
    })
    tableData.value = page.list
    total.value = page.total
  }
  finally {
    loading.value = false
  }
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

<style scoped>
.page-alert {
  margin-bottom: 12px;
}

/* 不符原因单元格：单行截断（全文走 tooltip） */
.verify-note {
  display: inline-block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: bottom;
}

/* tooltip 全文：允许换行展示（默认 nowrap 长文会横向溢出气泡） */
.verify-note-content {
  white-space: normal;
}
</style>
