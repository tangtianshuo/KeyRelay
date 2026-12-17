<script setup lang="ts">
import { ElMessage, ElMessageBox } from 'element-plus'
import { onMounted, reactive, ref } from 'vue'

import {
  createPrompt,
  deletePrompt,
  getPromptPage,
  updatePrompt,
} from '@/api/marketplace'
import type { MarketplacePromptVO, MarketplaceStatus, PromptTarget } from '@/api/marketplace'

defineOptions({ name: 'MarketplacePrompt' })

const loading = ref(false)
const saving = ref(false)
const list = ref<MarketplacePromptVO[]>([])
const total = ref(0)

const query = reactive({
  keyword: '',
  category: '',
  status: '' as MarketplaceStatus | '',
  page: 1,
  pageSize: 20,
})

const drawerVisible = ref(false)
const editingId = ref<string | null>(null)
const tagsInput = ref('')
const form = reactive({
  title: '',
  summary: '',
  category: '室内设计',
  content: '',
  recommendedTarget: 'both' as PromptTarget,
  status: 'published' as MarketplaceStatus,
  sortOrder: 0,
})

const statusLabelMap: Record<MarketplaceStatus, { text: string, type: 'info' | 'success' | 'warning' }> = {
  draft: { text: '草稿', type: 'info' },
  published: { text: '已上架', type: 'success' },
  archived: { text: '已下架', type: 'warning' },
}

const targetLabelMap: Record<PromptTarget, string> = {
  both: '终端与画布',
  agent: '侧边栏终端',
  canvas: '画布节点',
}

async function fetchList() {
  loading.value = true
  try {
    const res = await getPromptPage(query)
    list.value = res.list
    total.value = res.total
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  query.page = 1
  void fetchList()
}

function handleReset() {
  query.keyword = ''
  query.category = ''
  query.status = ''
  query.page = 1
  void fetchList()
}

function openCreate() {
  editingId.value = null
  form.title = ''
  form.summary = ''
  form.category = '室内设计'
  form.content = ''
  form.recommendedTarget = 'both'
  form.status = 'published'
  form.sortOrder = 0
  tagsInput.value = ''
  drawerVisible.value = true
}

function openEdit(row: MarketplacePromptVO) {
  editingId.value = row.id
  form.title = row.title
  form.summary = row.summary
  form.category = row.category
  form.content = row.content
  form.recommendedTarget = row.recommendedTarget
  form.status = row.status
  form.sortOrder = row.sortOrder
  tagsInput.value = (row.tags || []).join(', ')
  drawerVisible.value = true
}

async function handleSave() {
  if (!form.title.trim()) {
    ElMessage.warning('请输入提示词标题')
    return
  }
  if (!form.content.trim()) {
    ElMessage.warning('请输入提示词正文')
    return
  }
  const tags = tagsInput.value.split(/[,，]/).map(s => s.trim()).filter(Boolean)
  saving.value = true
  try {
    if (editingId.value) {
      await updatePrompt(editingId.value, { ...form, tags })
      ElMessage.success('提示词已更新')
    } else {
      await createPrompt({ ...form, tags })
      ElMessage.success('提示词已创建')
    }
    drawerVisible.value = false
    await fetchList()
  } finally {
    saving.value = false
  }
}

async function toggleStatus(row: MarketplacePromptVO) {
  const nextStatus: MarketplaceStatus = row.status === 'published' ? 'archived' : 'published'
  await updatePrompt(row.id, { status: nextStatus })
  ElMessage.success(nextStatus === 'published' ? '已上架' : '已下架')
  await fetchList()
}

async function handleDelete(row: MarketplacePromptVO) {
  await ElMessageBox.confirm(`确认删除提示词「${row.title}」吗？`, '删除确认', { type: 'warning' })
  await deletePrompt(row.id)
  ElMessage.success('已删除')
  await fetchList()
}

onMounted(() => {
  void fetchList()
})
</script>

<template>
  <div class="p-4">
    <el-card shadow="never">
      <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2">
          <el-input v-model="query.keyword" placeholder="搜索标题 / 简介 / 正文" clearable style="width: 240px" @keyup.enter="handleSearch" />
          <el-input v-model="query.category" placeholder="分类" clearable style="width: 140px" @keyup.enter="handleSearch" />
          <el-select v-model="query.status" placeholder="状态" clearable style="width: 120px">
            <el-option label="草稿" value="draft" />
            <el-option label="已上架" value="published" />
            <el-option label="已下架" value="archived" />
          </el-select>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </div>
        <el-button type="primary" @click="openCreate">新增提示词</el-button>
      </div>

      <el-table v-loading="loading" :data="list" border stripe>
        <el-table-column prop="title" label="标题" min-width="180" show-overflow-tooltip />
        <el-table-column prop="category" label="分类" width="120" />
        <el-table-column label="推荐落点" width="120">
          <template #default="{ row }">{{ targetLabelMap[row.recommendedTarget as PromptTarget] || row.recommendedTarget }}</template>
        </el-table-column>
        <el-table-column label="标签" min-width="150">
          <template #default="{ row }">
            <el-tag v-for="tag in (row.tags || [])" :key="tag" size="small" class="mr-1">{{ tag }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="useCount" label="引入次数" width="95" align="center" />
        <el-table-column prop="sortOrder" label="排序" width="80" align="center" />
        <el-table-column label="状态" width="95" align="center">
          <template #default="{ row }">
            <el-tag :type="statusLabelMap[row.status as MarketplaceStatus]?.type || 'info'">
              {{ statusLabelMap[row.status as MarketplaceStatus]?.text || row.status }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
            <el-button link type="primary" @click="toggleStatus(row)">
              {{ row.status === 'published' ? '下架' : '上架' }}
            </el-button>
            <el-button link type="danger" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="mt-4 flex justify-end">
        <el-pagination
          v-model:current-page="query.page"
          v-model:page-size="query.pageSize"
          :total="total"
          layout="total, prev, pager, next"
          @current-change="fetchList"
        />
      </div>
    </el-card>

    <el-drawer v-model="drawerVisible" :title="editingId ? '编辑提示词' : '新增提示词'" size="540px">
      <el-form label-width="92px">
        <el-form-item label="标题" required>
          <el-input v-model="form.title" maxlength="120" show-word-limit />
        </el-form-item>
        <el-form-item label="分类">
          <el-input v-model="form.category" maxlength="64" placeholder="如：室内设计、建筑概念、CAD 软装" />
        </el-form-item>
        <el-form-item label="标签">
          <el-input v-model="tagsInput" placeholder="多个标签用逗号分隔，如：原木风, 客厅" />
        </el-form-item>
        <el-form-item label="推荐落点">
          <el-radio-group v-model="form.recommendedTarget">
            <el-radio value="both">终端与画布</el-radio>
            <el-radio value="agent">侧边栏终端</el-radio>
            <el-radio value="canvas">画布节点</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="简介">
          <el-input v-model="form.summary" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
        <el-form-item label="提示词正文" required>
          <el-input v-model="form.content" type="textarea" :rows="10" maxlength="50000" show-word-limit />
        </el-form-item>
        <el-form-item label="排序权重">
          <el-input-number v-model="form.sortOrder" :min="-999" :max="9999" />
        </el-form-item>
        <el-form-item label="上架状态">
          <el-select v-model="form.status" style="width: 160px">
            <el-option label="草稿" value="draft" />
            <el-option label="已上架" value="published" />
            <el-option label="已下架" value="archived" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="drawerVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">保存</el-button>
      </template>
    </el-drawer>
  </div>
</template>
