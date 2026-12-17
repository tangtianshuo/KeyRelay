<!--
  作者: Void
  创建: 2026-12-17

  描述: 售后工单页：状态筛选 + 分页列表（问题类型 / 描述 / 处理备注 / 退款凭据）+ 待处理工单的登记退款与驳回弹窗（资金操作二次确认）
-->
<template>
  <div class="page-container">
    <el-card>
      <el-form class="search-bar" inline :model="queryParam" @submit.prevent>
        <el-form-item label="状态">
          <el-select
            v-model="queryParam.status"
            placeholder="全部"
            clearable
            style="width: 130px"
            @update:model-value="handleQuery"
          >
            <el-option
              v-for="opt in CASE_STATUS_OPTIONS"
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
          <el-tag v-if="CASE_STATUS_META[row.status]" :type="CASE_STATUS_META[row.status].type" size="small">
            {{ CASE_STATUS_META[row.status].label }}
          </el-tag>
          <span v-else>{{ row.status }}</span>
        </template>
        <template #action="{ row }">
          <el-button
            v-if="row.status === 'open'"
            v-hasPermi="'shop:case:handle'"
            link
            type="primary"
            @click="openHandle(row, 'refund')"
          >
            登记退款
          </el-button>
          <el-button
            v-if="row.status === 'open'"
            v-hasPermi="'shop:case:handle'"
            link
            type="danger"
            @click="openHandle(row, 'reject')"
          >
            驳回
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

    <CaseHandleDialog ref="handleDialogRef" @saved="loadTable" />
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'

import type { CaseVO } from '@/api/shop/case'
import { getCasePage } from '@/api/shop/case'
import ApphubTable from '@/components/ApphubTable/index.vue'
import type { ApphubTableColumn } from '@/components/ApphubTable/types'
import { dateTimeFormatter } from '@/utils/format'
import CaseHandleDialog from '@/views/shop/case/components/CaseHandleDialog.vue'
import { CASE_STATUS_META, CASE_STATUS_OPTIONS, ISSUE_TYPE_LABELS } from '@/views/shop/case/status'

// 与路由 name 对齐（keep-alive 缓存键契约）
defineOptions({ name: 'ShopCase' })

/** 工单号展示为截断 id（uuid 前 8 位），完整 id 见订单号关联查询 */
function caseNoFormatter({ cellValue }: { cellValue: string }): string {
  return cellValue.slice(0, 8)
}

/** 问题类型文案：未登记类型原样展示 */
function issueTypeFormatter({ cellValue }: { cellValue: string }): string {
  return ISSUE_TYPE_LABELS[cellValue] ?? cellValue
}

/** 列定义（field 即列宽 / 列序持久化标识，设计见 docs/前端/表格组件设计.md） */
const columns: ApphubTableColumn[] = [
  { field: 'id', title: '工单号', width: 100, formatter: caseNoFormatter },
  { field: 'orderNo', title: '订单号', minWidth: 170 },
  { field: 'issueType', title: '问题类型', width: 90, formatter: issueTypeFormatter },
  { field: 'description', title: '描述', minWidth: 200 },
  { field: 'status', title: '状态', width: 100, slot: 'status' },
  { field: 'decisionNote', title: '处理备注', minWidth: 160, formatter: ({ cellValue }) => cellValue ?? '-' },
  { field: 'refundChannelNo', title: '退款凭据', minWidth: 140, formatter: ({ cellValue }) => cellValue ?? '-' },
  { field: 'handledAt', title: '处理时间', width: 170, formatter: dateTimeFormatter },
  { field: 'action', title: '操作', width: 160, fixed: 'right', slot: 'action' },
]

const loading = ref(false)
const tableData = ref<CaseVO[]>([])
const total = ref(0)

const queryParam = reactive({
  pageNo: 1,
  pageSize: 10,
  status: undefined as string | undefined,
})

const handleDialogRef = ref<InstanceType<typeof CaseHandleDialog>>()

onMounted(() => {
  loadTable()
})

async function loadTable(): Promise<void> {
  loading.value = true
  try {
    const page = await getCasePage({
      pageNo: queryParam.pageNo,
      pageSize: queryParam.pageSize,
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

function openHandle(row: CaseVO, mode: 'refund' | 'reject'): void {
  handleDialogRef.value?.open(row, mode)
}
</script>
