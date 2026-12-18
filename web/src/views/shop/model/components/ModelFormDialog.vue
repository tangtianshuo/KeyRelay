<!--
  作者: Void
  创建: 2026-12-18

  描述: 模型新增 / 编辑弹窗：厂商与标识（新增后不可改，唯一约束）、展示名与状态（可改）
-->
<template>
  <el-dialog
    v-model="visible"
    :title="editing ? '编辑模型' : '新增模型'"
    width="480px"
    :close-on-click-modal="false"
    @closed="resetForm"
  >
    <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
      <el-form-item label="厂商" prop="vendor">
        <el-input
          v-model.trim="form.vendor"
          :disabled="editing"
          maxlength="64"
          placeholder="如 OpenAI / Anthropic / 阿里"
        />
      </el-form-item>
      <el-form-item label="模型标识" prop="name">
        <el-input
          v-model.trim="form.name"
          :disabled="editing"
          maxlength="128"
          placeholder="如 gpt-4o / claude-opus（同厂商内唯一）"
        />
      </el-form-item>
      <el-form-item label="展示名" prop="displayName">
        <el-input v-model.trim="form.displayName" maxlength="128" placeholder="大厅与报价页展示" />
      </el-form-item>
      <el-form-item v-if="editing" label="状态" prop="status">
        <el-radio-group v-model="form.status">
          <el-radio value="active">
            在库
          </el-radio>
          <el-radio value="off">
            下架
          </el-radio>
        </el-radio-group>
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="visible = false">
        取消
      </el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit">
        确定
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { reactive, ref } from 'vue'

import type { ModelVO } from '@/api/shop/model'
import { createModel, updateModel } from '@/api/shop/model'

const emit = defineEmits<{ saved: [] }>()

const visible = ref(false)
const submitting = ref(false)
const editing = ref<ModelVO | null>(null)
const formRef = ref<FormInstance>()

const form = reactive({
  vendor: '',
  name: '',
  displayName: '',
  status: 'active',
})

const rules: FormRules = {
  vendor: [{ required: true, message: '厂商不能为空', trigger: 'blur' }],
  name: [{ required: true, message: '模型标识不能为空', trigger: 'blur' }],
  displayName: [{ required: true, message: '展示名不能为空', trigger: 'blur' }],
}

/** 打开新增弹窗 */
function openCreate(): void {
  editing.value = null
  visible.value = true
}

/** 打开编辑弹窗（厂商与标识只读） */
function openEdit(row: ModelVO): void {
  editing.value = row
  form.vendor = row.vendor
  form.name = row.name
  form.displayName = row.displayName
  form.status = row.status
  visible.value = true
}

defineExpose({ openCreate, openEdit })

function resetForm(): void {
  formRef.value?.clearValidate()
  form.vendor = ''
  form.name = ''
  form.displayName = ''
  form.status = 'active'
  editing.value = null
}

async function handleSubmit(): Promise<void> {
  const valid = await formRef.value?.validate().then(() => true).catch(() => false)
  if (!valid) {
    return
  }
  submitting.value = true
  try {
    if (editing.value) {
      await updateModel(editing.value.id, { displayName: form.displayName, status: form.status })
      ElMessage.success('模型已更新')
    } else {
      await createModel({ vendor: form.vendor, name: form.name, displayName: form.displayName })
      ElMessage.success('模型已录入')
    }
    visible.value = false
    emit('saved')
  }
  finally {
    submitting.value = false
  }
}
</script>
