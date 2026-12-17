<script setup lang="ts">
import { ElMessage, ElMessageBox } from 'element-plus'
import { onMounted, reactive, ref } from 'vue'

import {
  createCanvas,
  deleteCanvas,
  getCanvasPage,
  updateCanvas,
} from '@/api/marketplace'
import type { MarketplaceCanvasVO, MarketplaceStatus } from '@/api/marketplace'
import { sanitizeCanvasZipFile } from '@/utils/canvas-workflow-sanitizer'

defineOptions({ name: 'MarketplaceCanvas' })

const loading = ref(false)
const saving = ref(false)
const list = ref<MarketplaceCanvasVO[]>([])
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
const cleanedZipFile = ref<File | null>(null)
const cleanedZipSummary = ref('')
const coverFile = ref<File | null>(null)

const form = reactive({
  title: '',
  summary: '',
  category: '室内方案',
  status: 'published' as MarketplaceStatus,
  sortOrder: 0,
})

const statusLabelMap: Record<MarketplaceStatus, { text: string, type: 'info' | 'success' | 'warning' }> = {
  draft: { text: '草稿', type: 'info' },
  published: { text: '已上架', type: 'success' },
  archived: { text: '已下架', type: 'warning' },
}

function formatBytes(value: string | number): string {
  const bytes = Number(value) || 0
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

async function fetchList() {
  loading.value = true
  try {
    const res = await getCanvasPage(query)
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
  form.category = '室内方案'
  form.status = 'published'
  form.sortOrder = 0
  tagsInput.value = ''
  cleanedZipFile.value = null
  cleanedZipSummary.value = ''
  coverFile.value = null
  drawerVisible.value = true
}

function openEdit(row: MarketplaceCanvasVO) {
  editingId.value = row.id
  form.title = row.title
  form.summary = row.summary
  form.category = row.category
  form.status = row.status
  form.sortOrder = row.sortOrder
  tagsInput.value = (row.tags || []).join(', ')
  cleanedZipFile.value = null
  cleanedZipSummary.value = `当前文件：${row.zipFileName}（${row.projectCount} 个画布 / ${row.nodeCount} 个节点，${formatBytes(row.zipFileSize)}）`
  coverFile.value = null
  drawerVisible.value = true
}

async function handleZipChange(event: Event) {
  const input = event.target as HTMLInputElement
  const rawFile = input.files?.[0]
  input.value = ''
  if (!rawFile) return
  try {
    const result = await sanitizeCanvasZipFile(rawFile)
    cleanedZipFile.value = result.file
    cleanedZipSummary.value = `已清洗为纯流程 ZIP：保留 ${result.projectCount} 个画布 / ${result.nodeCount} 个节点与提示词，剥离 ${result.strippedFileCount} 个实体文件（${formatBytes(result.file.size)}）`
    if (!form.title.trim()) {
      form.title = rawFile.name.replace(/\.zip$/i, '')
    }
    ElMessage.success('画布流程 ZIP 校验并清洗成功')
  } catch (error: unknown) {
    cleanedZipFile.value = null
    cleanedZipSummary.value = ''
    ElMessage.error(error instanceof Error ? error.message : '画布 ZIP 解析失败')
  }
}

function handleCoverChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  coverFile.value = file
}

async function handleSave() {
  if (!form.title.trim()) {
    ElMessage.warning('请输入画布模板名称')
    return
  }
  if (!editingId.value && !cleanedZipFile.value) {
    ElMessage.warning('请先选择并上传画布 ZIP 文件')
    return
  }

  const fd = new FormData()
  fd.append('title', form.title.trim())
  fd.append('summary', form.summary.trim())
  fd.append('category', form.category.trim() || '室内方案')
  fd.append('status', form.status)
  fd.append('sortOrder', String(form.sortOrder))
  const tags = tagsInput.value.split(/[,，]/).map(s => s.trim()).filter(Boolean)
  fd.append('tags', JSON.stringify(tags))
  if (cleanedZipFile.value) fd.append('file', cleanedZipFile.value)
  if (coverFile.value) fd.append('cover', coverFile.value)

  saving.value = true
  try {
    if (editingId.value) {
      await updateCanvas(editingId.value, fd)
      ElMessage.success('画布模板已更新')
    } else {
      await createCanvas(fd)
      ElMessage.success('画布模板已上传')
    }
    drawerVisible.value = false
    await fetchList()
  } finally {
    saving.value = false
  }
}

async function toggleStatus(row: MarketplaceCanvasVO) {
  const nextStatus: MarketplaceStatus = row.status === 'published' ? 'archived' : 'published'
  const fd = new FormData()
  fd.append('status', nextStatus)
  await updateCanvas(row.id, fd)
  ElMessage.success(nextStatus === 'published' ? '已上架' : '已下架')
  await fetchList()
}

async function handleDelete(row: MarketplaceCanvasVO) {
  await ElMessageBox.confirm(`确认删除画布模板「${row.title}」吗？`, '删除确认', { type: 'warning' })
  await deleteCanvas(row.id)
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
          <el-input v-model="query.keyword" placeholder="搜索模板名称 / 简介" clearable style="width: 220px" @keyup.enter="handleSearch" />
          <el-input v-model="query.category" placeholder="分类" clearable style="width: 140px" @keyup.enter="handleSearch" />
          <el-select v-model="query.status" placeholder="状态" clearable style="width: 120px">
            <el-option label="草稿" value="draft" />
            <el-option label="已上架" value="published" />
            <el-option label="已下架" value="archived" />
          </el-select>
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </div>
        <el-button type="primary" @click="openCreate">上传画布 ZIP</el-button>
      </div>

      <el-table v-loading="loading" :data="list" border stripe>
        <el-table-column prop="title" label="模板名称" min-width="180" show-overflow-tooltip />
        <el-table-column prop="category" label="分类" width="120" />
        <el-table-column label="流程规模" width="140" align="center">
          <template #default="{ row }">{{ row.projectCount }} 画布 / {{ row.nodeCount }} 节点</template>
        </el-table-column>
        <el-table-column label="流程包大小" width="110" align="center">
          <template #default="{ row }">{{ formatBytes(row.zipFileSize) }}</template>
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

    <el-drawer v-model="drawerVisible" :title="editingId ? '编辑画布模板' : '上传画布模板'" size="540px">
      <el-form label-width="96px">
        <el-form-item label="画布 ZIP" :required="!editingId">
          <div class="w-full">
            <input type="file" accept=".zip,application/zip" @change="handleZipChange" />
            <p class="mt-1 text-xs text-gray-500">
              上传时会自动剥离 DXF、生成图片与音视频等实体文件，仅保留节点流程与节点内提示词。
            </p>
            <p v-if="cleanedZipSummary" class="mt-1 text-xs text-green-600">{{ cleanedZipSummary }}</p>
          </div>
        </el-form-item>
        <el-form-item label="模板名称" required>
          <el-input v-model="form.title" maxlength="120" show-word-limit />
        </el-form-item>
        <el-form-item label="分类">
          <el-input v-model="form.category" maxlength="64" placeholder="如：室内方案、建筑效果图、CAD 软装流程" />
        </el-form-item>
        <el-form-item label="标签">
          <el-input v-model="tagsInput" placeholder="多个标签用逗号分隔" />
        </el-form-item>
        <el-form-item label="简介">
          <el-input v-model="form.summary" type="textarea" :rows="3" maxlength="500" show-word-limit />
        </el-form-item>
        <el-form-item label="封面图(可选)">
          <div class="w-full">
            <input type="file" accept="image/png,image/jpeg,image/webp" @change="handleCoverChange" />
            <p v-if="coverFile" class="mt-1 text-xs text-green-600">已选择封面：{{ coverFile.name }}</p>
          </div>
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
