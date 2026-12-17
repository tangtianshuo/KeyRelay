<!--
  作者: Void
  创建: 2026-12-17

  描述: 售后工单处理弹窗：登记退款（渠道凭据号必填 + 备注选填）与驳回（原因必填）双模式，资金相关操作提交前二次确认
-->
<template>
  <el-dialog
    v-model="visible"
    :title="mode === 'refund' ? '登记退款' : '驳回工单'"
    width="560px"
    :close-on-click-modal="false"
    @closed="resetForm"
  >
    <el-descriptions
      v-if="target"
      :column="1"
      size="small"
      border
      class="case-brief"
    >
      <el-descriptions-item label="订单号">
        {{ target.orderNo }}
      </el-descriptions-item>
      <el-descriptions-item label="问题类型">
        {{ ISSUE_TYPE_LABELS[target.issueType] ?? target.issueType }}
      </el-descriptions-item>
      <el-descriptions-item label="问题描述">
        {{ target.description }}
      </el-descriptions-item>
    </el-descriptions>

    <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
      <el-form-item v-if="mode === 'refund'" label="退款凭据号" prop="refundChannelNo">
        <el-input
          v-model="form.refundChannelNo"
          :maxlength="64"
          placeholder="必填，人工在支付渠道后台发起退款后的凭据号"
        />
      </el-form-item>
      <el-form-item :label="mode === 'refund' ? '备注' : '驳回原因'" prop="note">
        <el-input
          v-model="form.note"
          type="textarea"
          :rows="3"
          :maxlength="500"
          show-word-limit
          :placeholder="mode === 'refund' ? '选填，处理说明留档' : '必填，核实结论（如码有效、不符合退款条件等）将留档'"
        />
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="visible = false">
        取消
      </el-button>
      <el-button :type="mode === 'refund' ? 'primary' : 'danger'" :loading="submitting" @click="handleSubmit">
        确定
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import { reactive, ref } from 'vue'

import type { CaseVO } from '@/api/shop/case'
import { refundCase, rejectCase } from '@/api/shop/case'
import { ISSUE_TYPE_LABELS } from '@/views/shop/case/status'

const emit = defineEmits<{ saved: [] }>()

const visible = ref(false)
const submitting = ref(false)
/** 处理模式：refund 登记退款 / reject 驳回（open 时指定） */
const mode = ref<'refund' | 'reject'>('refund')
/** 处理对象（open 时由行数据载入） */
const target = ref<CaseVO | null>(null)
const formRef = ref<FormInstance>()

const form = reactive({
  refundChannelNo: '',
  note: '',
})

const rules: FormRules = {
  refundChannelNo: [
    {
      // 登记退款必须提供渠道退款凭据号（与服务端必填约束对齐）
      validator: (_rule, value, callback) => {
        if (mode.value !== 'refund' || String(value ?? '').trim()) {
          callback()
          return
        }
        callback(new Error('退款凭据号不能为空'))
      },
      trigger: 'blur',
    },
  ],
  note: [
    {
      // 驳回必须填写原因；登记退款时备注选填
      validator: (_rule, value, callback) => {
        if (mode.value !== 'reject' || String(value ?? '').trim()) {
          callback()
          return
        }
        callback(new Error('驳回原因不能为空'))
      },
      trigger: 'blur',
    },
  ],
}

/** 打开弹窗：由行数据载入处理对象并指定模式，表单清空 */
function open(row: CaseVO, handleMode: 'refund' | 'reject'): void {
  target.value = row
  mode.value = handleMode
  form.refundChannelNo = ''
  form.note = ''
  visible.value = true
}

function resetForm(): void {
  formRef.value?.clearValidate()
  target.value = null
}

async function handleSubmit(): Promise<void> {
  const valid = await formRef.value?.validate().then(() => true).catch(() => false)
  if (!valid || !target.value) {
    return
  }
  // 资金 / 终态操作先二次确认：退款确认后订单置已退款、卡密停用不回库；驳回后工单不再受理
  const refund = mode.value === 'refund'
  const message = refund
    ? `确认已在渠道后台为订单「${target.value.orderNo}」完成退款并登记凭据？确认后订单置为已退款、卡密停用不回库，不可恢复。`
    : `确认驳回订单「${target.value.orderNo}」的售后工单？驳回后工单不再受理，不可恢复为待处理。`
  const confirmed = await ElMessageBox.confirm(message, refund ? '资金操作确认' : '驳回确认', { type: 'warning' })
    .then(() => true)
    .catch(() => false)
  if (!confirmed) {
    return
  }
  submitting.value = true
  try {
    if (refund) {
      await refundCase(target.value.id, {
        refundChannelNo: form.refundChannelNo.trim(),
        note: form.note.trim() || undefined,
      })
      ElMessage.success('已登记退款，订单置为已退款')
    }
    else {
      await rejectCase(target.value.id, { note: form.note.trim() })
      ElMessage.success('已驳回工单')
    }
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
.case-brief {
  margin-bottom: 16px;
}
</style>
