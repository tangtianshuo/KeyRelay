<!--
  作者: Void
  创建: 2026-12-18

  描述: 供应商状态管控弹窗（v2 报价分发模式）：暂停 / 恢复 / 拉黑 / 解除（拉黑联动会员禁用与会话吊销），
  原因写入管理员备注留痕——入驻审核弹窗的替代（供应商端重新设计 §7）
-->
<template>
  <el-dialog
    v-model="visible"
    title="供应商状态管控"
    width="520px"
    :close-on-click-modal="false"
    @closed="resetForm"
  >
    <el-descriptions
      v-if="supplier"
      :column="1"
      size="small"
      border
      class="supplier-brief"
    >
      <el-descriptions-item label="编号">
        {{ supplier.code }}
      </el-descriptions-item>
      <el-descriptions-item label="公开简称">
        {{ supplier.shortName }}
      </el-descriptions-item>
      <el-descriptions-item label="企业名">
        {{ supplier.corpName || '-' }}
      </el-descriptions-item>
      <el-descriptions-item label="会员昵称">
        {{ supplier.memberNickname ?? '-' }}
      </el-descriptions-item>
      <el-descriptions-item label="当前状态">
        <el-tag
          v-if="SUPPLIER_STATUS_META[supplier.status]"
          :type="SUPPLIER_STATUS_META[supplier.status].type"
          size="small"
        >
          {{ SUPPLIER_STATUS_META[supplier.status].label }}
        </el-tag>
        <span v-else>{{ supplier.status }}</span>
      </el-descriptions-item>
    </el-descriptions>

    <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
      <el-form-item label="管控动作" prop="action">
        <el-radio-group v-model="form.action" @change="formRef?.clearValidate('reason')">
          <el-radio value="suspend">
            暂停
          </el-radio>
          <el-radio value="resume">
            恢复
          </el-radio>
          <el-radio value="blacklist">
            拉黑
          </el-radio>
          <el-radio value="unblacklist">
            解除拉黑
          </el-radio>
        </el-radio-group>
      </el-form-item>
      <el-form-item label="原因" prop="reason">
        <el-input
          v-model="form.reason"
          type="textarea"
          :rows="3"
          :maxlength="255"
          show-word-limit
          placeholder="暂停 / 拉黑建议填写，写入管理员备注留痕"
        />
      </el-form-item>
    </el-form>

    <el-alert
      v-if="form.action === 'blacklist'"
      type="warning"
      :closable="false"
      show-icon
      title="拉黑将同步禁用供应商会员账号并吊销其全部会话，解除后恢复"
      class="blacklist-alert"
    />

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

import type { SupplierStatusAction, SupplierVO } from '@/api/shop/supplier'
import { setSupplierStatus } from '@/api/shop/supplier'
import { SUPPLIER_STATUS_META } from '@/views/shop/supplier/status'

const emit = defineEmits<{ saved: [] }>()

const visible = ref(false)
const submitting = ref(false)
/** 管控对象（open 时由行数据载入） */
const supplier = ref<SupplierVO | null>(null)
const formRef = ref<FormInstance>()

const form = reactive({
  action: 'suspend' as SupplierStatusAction,
  reason: '',
})

const rules: FormRules = {
  action: [{ required: true, message: '请选择管控动作', trigger: 'change' }],
}

/** 打开弹窗：由行数据载入对象，动作按当前状态预置（在售→暂停、暂停→恢复、拉黑→解除） */
function open(target: SupplierVO): void {
  supplier.value = target
  form.action = target.status === 'active' ? 'suspend' : target.status === 'suspended' ? 'resume' : 'unblacklist'
  form.reason = ''
  visible.value = true
}

defineExpose({ open })

function resetForm(): void {
  formRef.value?.clearValidate()
  supplier.value = null
}

async function handleSubmit(): Promise<void> {
  const valid = await formRef.value?.validate().then(() => true).catch(() => false)
  if (!valid || !supplier.value) {
    return
  }
  submitting.value = true
  try {
    await setSupplierStatus(supplier.value.id, {
      action: form.action,
      reason: form.reason.trim() || undefined,
    })
    ElMessage.success('状态已更新')
    visible.value = false
    emit('saved')
  }
  finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.blacklist-alert {
  margin-top: 8px;
}

.supplier-brief {
  margin-bottom: 16px;
}
</style>
