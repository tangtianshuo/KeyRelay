<!--
  作者: Void
  创建: 2026-12-17

  描述: 供应商入驻审核弹窗：结论单选（通过 / 驳回 / 停用）+ 原因（驳回与停用必填，前端校验与服务端约束对齐）
-->
<template>
  <el-dialog
    v-model="visible"
    title="入驻审核"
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
      <el-descriptions-item label="展示名">
        {{ supplier.displayName }}
      </el-descriptions-item>
      <el-descriptions-item label="会员昵称">
        {{ supplier.memberNickname ?? '-' }}
      </el-descriptions-item>
      <el-descriptions-item label="联系说明">
        {{ supplier.contactNote ?? '-' }}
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
      <el-form-item label="审核结论" prop="decision">
        <el-radio-group v-model="form.decision" @change="handleDecisionChange">
          <el-radio value="approved">
            通过
          </el-radio>
          <el-radio value="rejected">
            驳回
          </el-radio>
          <el-radio value="disabled">
            停用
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
          placeholder="驳回 / 停用时必填，将展示给供应商"
        />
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

import type { SupplierReviewDecision, SupplierVO } from '@/api/shop/supplier'
import { reviewSupplier } from '@/api/shop/supplier'
import { SUPPLIER_STATUS_META } from '@/views/shop/supplier/status'

const emit = defineEmits<{ saved: [] }>()

const visible = ref(false)
const submitting = ref(false)
/** 审核对象（open 时由行数据载入） */
const supplier = ref<SupplierVO | null>(null)
const formRef = ref<FormInstance>()

const form = reactive({
  decision: 'approved' as SupplierReviewDecision,
  reason: '',
})

const rules: FormRules = {
  reason: [
    {
      // 驳回与停用必填原因（与服务端审核约束对齐），通过时原因可选
      validator: (_rule, value, callback) => {
        if (form.decision === 'approved' || String(value ?? '').trim()) {
          callback()
          return
        }
        callback(new Error('驳回与停用必须填写原因'))
      },
      trigger: 'blur',
    },
  ],
}

/** 打开弹窗：由行数据载入审核对象，结论回置通过、原因清空 */
function open(target: SupplierVO): void {
  supplier.value = target
  form.decision = 'approved'
  form.reason = ''
  visible.value = true
}

function resetForm(): void {
  formRef.value?.clearValidate()
  supplier.value = null
}

/** 切换结论时清除原因的历史校验痕迹（必填性随结论变化） */
function handleDecisionChange(): void {
  formRef.value?.clearValidate('reason')
}

async function handleSubmit(): Promise<void> {
  const valid = await formRef.value?.validate().then(() => true).catch(() => false)
  if (!valid || !supplier.value) {
    return
  }
  submitting.value = true
  try {
    await reviewSupplier(supplier.value.id, {
      decision: form.decision,
      reason: form.reason.trim() || undefined,
    })
    ElMessage.success('审核完成')
    visible.value = false
    emit('saved')
  }
  finally {
    submitting.value = false
  }
}

defineExpose({ open })
</script>

<style scoped>
.supplier-brief {
  margin-bottom: 16px;
}
</style>
