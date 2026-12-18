<!--
  作者: Void
  创建: 2026-12-18

  描述: 模型库管理页（报价引用的模型字典）：关键字搜索 + 分页列表 + 新增 / 编辑弹窗
  （平台统一维护，供应商只读引用——不允许自由输入，否则大厅无法筛选）
-->
<template>
  <div class="page-container">
    <el-card>
      <el-form class="search-bar" inline :model="queryParam" @submit.prevent>
        <el-form-item label="关键字">
          <el-input
            v-model="queryParam.keyword"
            placeholder="厂商 / 模型标识 / 展示名"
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
      <template #header>
        <el-button
          v-hasPermi="'shop:model:manage'"
          type="primary"
          @click="openCreate"
        >
          新增模型
        </el-button>
      </template>

      <ApphubTable :columns="columns" :data="tableData" :loading="loading">
        <template #status="{ row }">
          <el-tag :type="row.status === 'active' ? 'success' : 'info'" size="small">
            {{ row.status === 'active' ? '在库' : '已下架' }}
          </el-tag>
        </template>
        <template #action="{ row }">
          <el-button
            v-hasPermi="'shop:model:manage'"
            link
            type="primary"
            @click="openEdit(row)"
          >
            编辑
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

    <ModelFormDialog ref="dialogRef" @saved="loadTable" />
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'

import type { ModelVO } from '@/api/shop/model'
import { getModelPage } from '@/api/shop/model'
import ApphubTable from '@/components/ApphubTable/index.vue'
import type { ApphubTableColumn } from '@/components/ApphubTable/types'
import { dateTimeFormatter } from '@/utils/format'
import ModelFormDialog from '@/views/shop/model/components/ModelFormDialog.vue'

// 与路由 name 对齐（keep-alive 缓存键契约）
defineOptions({ name: 'ShopModel' })

/** 列定义（field 即列宽 / 列序持久化标识） */
const columns: ApphubTableColumn[] = [
  { field: 'vendor', title: '厂商', minWidth: 140 },
  { field: 'name', title: '模型标识', minWidth: 180 },
  { field: 'displayName', title: '展示名', minWidth: 160 },
  { field: 'status', title: '状态', width: 90, slot: 'status' },
  { field: 'createTime', title: '录入时间', minWidth: 170, formatter: dateTimeFormatter },
  { field: 'action', title: '操作', width: 90, fixed: 'right', slot: 'action' },
]

const loading = ref(false)
const tableData = ref<ModelVO[]>([])
const total = ref(0)

const queryParam = reactive({
  pageNo: 1,
  pageSize: 10,
  keyword: '',
})

const dialogRef = ref<InstanceType<typeof ModelFormDialog>>()

onMounted(() => {
  loadTable()
})

async function loadTable(): Promise<void> {
  loading.value = true
  try {
    const page = await getModelPage({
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

function openCreate(): void {
  dialogRef.value?.openCreate()
}

function openEdit(row: ModelVO): void {
  dialogRef.value?.openEdit(row)
}
</script>
