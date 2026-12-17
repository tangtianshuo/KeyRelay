<template>
  <el-dialog
    v-model="visible"
    title="订阅内容"
    width="min(560px, calc(100% - 32px))"
    :close-on-click-modal="false"
    :close-on-press-escape="!saving"
    :show-close="!saving"
  >
    <p class="plan-name">
      {{ plan?.name }}
    </p>
    <p class="plan-note">
      按 New API 分组绑定能力：终端可在所选分组的所有已启用模型中自由切换。
    </p>
    <p v-if="!configured && !loading && !loadError" class="plan-note">
      已预填当前生效配置，首次保存后由 AppHub 管理。
    </p>

    <el-alert
      v-if="loadError"
      type="error"
      title="读取订阅内容失败"
      :closable="false"
      show-icon
    >
      <el-button link type="primary" @click="load">
        重试
      </el-button>
    </el-alert>
    <el-alert
      v-else-if="groupsError"
      type="warning"
      title="暂时无法读取 New API 分组列表，可以保存当前配置"
      :closable="false"
      show-icon
    >
      <el-button link type="primary" :loading="groupsLoading" @click="loadGroups">
        重试
      </el-button>
    </el-alert>

    <el-form v-loading="loading" label-position="top" :disabled="loading || saving || loadError" :aria-busy="loading">
      <el-form-item v-for="field in fields" :key="field.key" :label="field.label">
        <el-select
          v-model="values[field.key]"
          :loading="groupsLoading"
          filterable
          style="width: 100%"
          :empty-values="[null, undefined]"
        >
          <el-option label="未启用" value="" />
          <el-option
            v-if="original[field.key] && !groupNames.includes(original[field.key])"
            :label="original[field.key] + '（当前配置）'"
            :value="original[field.key]"
          />
          <el-option
            v-for="group in groups"
            :key="group.name"
            :label="`${group.name}（${group.models.length} 个模型）`"
            :value="group.name"
          />
        </el-select>
        <div v-if="modelsFor(values[field.key]).length" class="group-models">
          <el-tag v-for="m in modelsFor(values[field.key])" :key="m" size="small" type="info">
            {{ m }}
          </el-tag>
        </div>
        <div class="field-note">
          {{ field.help }}
        </div>
      </el-form-item>
      <p v-if="!loading && !loadError && !groupsLoading && !groupsError && !groups.length" role="status">
        New API 当前没有可用分组。
      </p>
    </el-form>
    <template #footer>
      <el-button :disabled="saving" @click="visible = false">
        取消
      </el-button>
      <el-button type="primary" :disabled="loading || loadError" :loading="saving" @click="save">
        保存
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ElMessage } from 'element-plus'
import { computed, reactive, ref } from 'vue'

import type { PlanModelGroup, PlanVO } from '@/api/subscription/plan'
import { getPlanContent, getPlanContentGroups, updatePlanContent } from '@/api/subscription/plan'

const fields = [
  { key: 'imageGroup', label: '生图模型分组', help: '绑定后，画布生图节点可选择该分组内的所有生图模型。' },
  { key: 'llmGroup', label: 'LLM 模型分组（侧边栏 + 画布文本 / CAD）', help: '绑定后，侧边栏 Agent 与画布文本 / CAD 节点共用该分组，可自由切换组内模型。' },
] as const

const plan = ref<PlanVO>()
const visible = ref(false)
const loading = ref(false)
const saving = ref(false)
const loadError = ref(false)
const groups = ref<PlanModelGroup[]>([])
const groupsLoading = ref(false)
const groupsError = ref(false)
const configured = ref(false)
const values = reactive({ imageGroup: '', llmGroup: '' })
const original = reactive({ imageGroup: '', llmGroup: '' })
let loadSequence = 0

const groupNames = computed(() => groups.value.map(item => item.name))

function modelsFor(groupName: string): string[] {
  if (!groupName) return []
  return groups.value.find(item => item.name === groupName)?.models ?? []
}

async function load(): Promise<void> {
  if (!plan.value) return
  const { id } = plan.value
  const sequence = ++loadSequence
  loading.value = true
  loadError.value = false
  void loadGroups()
  try {
    const content = await getPlanContent(id)
    if (sequence !== loadSequence) return
    configured.value = content.configured
    original.imageGroup = content.imageGroup ?? ''
    original.llmGroup = content.llmGroup ?? ''
    Object.assign(values, original)
  }
  catch {
    if (sequence === loadSequence) loadError.value = true
  }
  finally {
    if (sequence === loadSequence) loading.value = false
  }
}

async function loadGroups(): Promise<void> {
  if (!plan.value) return
  const { id } = plan.value
  const sequence = loadSequence
  groupsLoading.value = true
  groupsError.value = false
  try {
    const options = await getPlanContentGroups(id)
    if (sequence === loadSequence) groups.value = options
  }
  catch {
    if (sequence === loadSequence) groupsError.value = true
  }
  finally {
    if (sequence === loadSequence) groupsLoading.value = false
  }
}

function open(row: PlanVO): void {
  plan.value = row
  visible.value = true
  original.imageGroup = ''
  original.llmGroup = ''
  Object.assign(values, original)
  configured.value = false
  groups.value = []
  void load()
}

async function save(): Promise<void> {
  if (!plan.value || loading.value || loadError.value || saving.value) return
  saving.value = true
  try {
    const imageModels = modelsFor(values.imageGroup)
    const llmModels = modelsFor(values.llmGroup)
    await updatePlanContent(plan.value.id, {
      imageGroup: values.imageGroup || null,
      llmGroup: values.llmGroup || null,
      image: imageModels[0] ?? null,
      agent: llmModels[0] ?? null,
    })
    ElMessage.success('订阅内容已保存')
    visible.value = false
  }
  catch {
    // HTTP 客户端显示服务端校验结果。
  }
  finally {
    saving.value = false
  }
}

defineExpose({ open })
</script>

<style scoped>
.plan-name {
  margin: 0;
  font-weight: 600;
}

.plan-note,
.field-note {
  color: var(--el-text-color-secondary);
}

.plan-note {
  margin: 8px 0 16px;
}

.group-models {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}

.field-note {
  margin-top: 4px;
  line-height: 1.5;
}
</style>
