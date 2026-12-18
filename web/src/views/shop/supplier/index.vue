<!--
  作者: Void
  创建: 2026-12-18

  描述: 供应商管理页（v2 报价分发模式）：台账搜索 + 状态筛选 + 分页列表 + 状态管控弹窗
  （暂停 / 恢复 / 拉黑 / 解除——入驻审核已取消，闸门后移；供应商端重新设计 §7）
-->
<template>
  <div class="page-container">
    <el-card>
      <el-form class="search-bar" inline :model="queryParam" @submit.prevent>
        <el-form-item label="关键字">
          <el-input
            v-model="queryParam.keyword"
            placeholder="编号 / 简称 / 企业名 / 会员昵称"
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
          >
            <el-option
              v-for="opt in SUPPLIER_STATUS_OPTIONS"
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
      <ApphubTable :columns="columns" :data="displayData" :loading="loading">
        <template #status="{ row }">
          <el-tag v-if="SUPPLIER_STATUS_META[row.status]" :type="SUPPLIER_STATUS_META[row.status].type" size="small">
            {{ SUPPLIER_STATUS_META[row.status].label }}
          </el-tag>
          <span v-else>{{ row.status }}</span>
        </template>
        <template #action="{ row }">
          <el-button
            v-hasPermi="'shop:supplier:manage'"
            link
            type="primary"
            @click="openStatus(row)"
          >
            管控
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

    <SupplierStatusDialog ref="statusDialogRef" @saved="loadTable" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'

import type { SupplierVO } from '@/api/shop/supplier'
import { getSupplierPage } from '@/api/shop/supplier'
import ApphubTable from '@/components/ApphubTable/index.vue'
import type { ApphubTableColumn } from '@/components/ApphubTable/types'
import { dateTimeFormatter } from '@/utils/format'
import SupplierStatusDialog from '@/views/shop/supplier/components/SupplierStatusDialog.vue'
import { SUPPLIER_STATUS_META, SUPPLIER_STATUS_OPTIONS } from '@/views/shop/supplier/status'

// 与路由 name 对齐（keep-alive 缓存键契约）
defineOptions({ name: 'ShopSupplier' })

/** 列定义（field 即列宽 / 列序持久化标识，设计见 docs/前端/表格组件设计.md） */
const columns: ApphubTableColumn[] = [
  { field: 'code', title: '编号', width: 80 },
  { field: 'shortName', title: '公开简称', minWidth: 140 },
  { field: 'corpName', title: '企业名', minWidth: 140, formatter: ({ cellValue }) => cellValue || '-' },
  { field: 'memberNickname', title: '会员昵称', minWidth: 110, formatter: ({ cellValue }) => cellValue ?? '-' },
  { field: 'contactPhone', title: '手机号', minWidth: 130, formatter: ({ cellValue }) => cellValue || '-' },
  { field: 'status', title: '状态', width: 90, slot: 'status' },
  { field: 'createTime', title: '入驻时间', minWidth: 170, formatter: dateTimeFormatter },
  { field: 'action', title: '操作', width: 90, fixed: 'right', slot: 'action' },
]

const loading = ref(false)
const tableData = ref<SupplierVO[]>([])
const total = ref(0)

const queryParam = reactive({
  pageNo: 1,
  pageSize: 10,
  keyword: '',
  status: undefined as string | undefined,
})

/**
 * 状态筛选的本页过滤：后端分页接口现版只有关键字参数（无状态过滤），
 * 状态下拉在当前页数据上过滤展示；待后端补状态参数后可平滑切为服务端过滤
 */
const displayData = computed(() => {
  if (!queryParam.status) {
    return tableData.value
  }
  return tableData.value.filter(row => row.status === queryParam.status)
})

const statusDialogRef = ref<InstanceType<typeof SupplierStatusDialog>>()

onMounted(() => {
  loadTable()
})

async function loadTable(): Promise<void> {
  loading.value = true
  try {
    const page = await getSupplierPage({
      pageNo: queryParam.pageNo,
      pageSize: queryParam.pageSize,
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

function openStatus(supplier: SupplierVO): void {
  statusDialogRef.value?.open(supplier)
}
</script>
