<!--
  作者: Void
  创建: 2026-12-17

  描述: 商品导入批次抽屉：统计口径的批次列表（总数 / 成功 / 重复 / 无效 / 失败行 / 供货价 / 请求号 / 时间，无卡密原文）
-->
<template>
  <el-drawer v-model="visible" :title="drawerTitle" size="860px">
    <div class="drawer-body">
      <ApphubTable
        :columns="columns"
        :data="batches"
        :loading="loading"
        persist-key="ShopProduct:batches"
      >
        <template #failedLines="{ row }">
          <el-tooltip v-if="row.failedLines?.length" placement="top">
            <template #content>
              <div v-for="f in row.failedLines.slice(0, 10)" :key="f.line">
                第 {{ f.line }} 行：{{ f.reason }}
              </div>
              <div v-if="row.failedLines.length > 10">
                ……其余 {{ row.failedLines.length - 10 }} 行
              </div>
            </template>
            <el-tag type="danger" size="small">
              {{ row.failedLines.length }} 行
            </el-tag>
          </el-tooltip>
          <span v-else>0</span>
        </template>
      </ApphubTable>
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'

import type { BatchVO, ProductVO } from '@/api/shop/product'
import { getProductBatches } from '@/api/shop/product'
import ApphubTable from '@/components/ApphubTable/index.vue'
import type { ApphubTableColumn } from '@/components/ApphubTable/types'
import { dateTimeFormatter, priceFormatter } from '@/utils/format'

const visible = ref(false)
const loading = ref(false)
const batches = ref<BatchVO[]>([])
/** 抽屉上下文：当前查看的商品（标题与加载上下文） */
const product = ref<ProductVO | null>(null)

/** 列定义（抽屉内非页面级表格，持久化 key 显式指定；统计列固定窄宽，设计见 docs/前端/表格组件设计.md §4.2） */
const columns: ApphubTableColumn[] = [
  { field: 'requestNo', title: '请求号', minWidth: 150 },
  { field: 'total', title: '总数', width: 70, align: 'right' },
  { field: 'success', title: '成功', width: 70, align: 'right' },
  { field: 'duplicate', title: '重复', width: 70, align: 'right' },
  { field: 'invalid', title: '无效', width: 70, align: 'right' },
  { field: 'failedLines', title: '失败行', width: 90, align: 'right', slot: 'failedLines' },
  { field: 'supplyPrice', title: '供货价（元）', width: 110, align: 'right', formatter: priceFormatter },
  { field: 'createTime', title: '时间', width: 170, formatter: dateTimeFormatter },
]

const drawerTitle = computed(() =>
  product.value ? `导入批次 - ${product.value.title}` : '导入批次',
)

/** 打开抽屉：固定商品上下文并加载批次列表（接口一次返回全量，无分页） */
async function open(target: ProductVO): Promise<void> {
  product.value = target
  batches.value = []
  visible.value = true
  loading.value = true
  try {
    batches.value = await getProductBatches(target.id)
  }
  finally {
    loading.value = false
  }
}

defineExpose({ open })
</script>

<style scoped>
.drawer-body {
  display: flex;
  flex-direction: column;
  height: 100%;
}
</style>
