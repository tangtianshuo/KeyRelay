<!--
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 开单弹层（Tailwind + UiDialog 体系；保留 portal-dialog 类作 e2e 选择器钩子）：
 * 问题类型单选 + 描述必填提交（一单至多一个进行中工单）
-->
<template>
  <UiDialog :open="true" title="提交售后工单" @close="emit('close')">
    <div class="portal-dialog">
      <p class="mb-3 text-[13px] text-muted">
        订单：{{ orderNo }}<span v-if="productTitle"> · {{ productTitle }}</span>
      </p>
      <form class="flex flex-col gap-3" novalidate @submit.prevent="handleSubmit">
        <div>
          <span class="mb-1.5 block text-[13px] font-medium text-muted">问题类型</span>
          <div class="flex flex-wrap gap-2">
            <label
              v-for="opt in ISSUE_OPTIONS"
              :key="opt.value"
              class="flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm transition"
              :class="issueType === opt.value ? 'border-primary bg-primary-soft text-primary' : 'border-border text-muted hover:border-primary/40'"
            >
              <input v-model="issueType" type="radio" :value="opt.value" class="accent-[var(--ui-primary)]">
              {{ opt.label }}
            </label>
          </div>
        </div>
        <label class="block">
          <span class="mb-1.5 block text-[13px] font-medium text-muted">问题描述<span class="text-danger">*</span></span>
          <UiInput
            v-model="description"
            as="textarea"
            :rows="3"
            maxlength="500"
            placeholder="描述遇到的问题（如卡密无效 / 未收到），10-500 字"
          />
        </label>
        <p v-if="error" class="rounded-lg bg-danger/10 px-3 py-2 text-xs text-danger">
          {{ error }}
        </p>
        <div class="flex justify-end gap-2">
          <UiButton @click="emit('close')">
            取消
          </UiButton>
          <UiButton variant="primary" type="submit" :loading="submitting">
            提交工单
          </UiButton>
        </div>
      </form>
    </div>
  </UiDialog>
</template>

<script setup lang="ts">
import { ref } from 'vue'

import { resolveErrorMessage } from '@/api/http'
import { openOrderCase } from '@/api/store'
import UiButton from '@/components/ui/UiButton.vue'
import UiDialog from '@/components/ui/UiDialog.vue'
import UiInput from '@/components/ui/UiInput.vue'
import { caseIssueTypeText } from '@/utils/order-status'

defineOptions({ name: 'CaseCreateDialog' })

const props = defineProps<{
  /** 开单目标订单号（本人已支付订单） */
  orderNo: string
  /** 商品标题（展示辅助，可省略） */
  productTitle?: string
}>()

const emit = defineEmits<{ close: [], created: [] }>()

/** 问题类型选项（与后端 CreateCaseDto 枚举对齐） */
const ISSUE_OPTIONS = [
  { value: 'invalid', label: caseIssueTypeText('invalid') },
  { value: 'not_received', label: caseIssueTypeText('not_received') },
  { value: 'other', label: caseIssueTypeText('other') },
] as const

const issueType = ref<'invalid' | 'not_received' | 'other'>('invalid')
const description = ref('')
const submitting = ref(false)
const error = ref('')

async function handleSubmit() {
  error.value = ''
  const text = description.value.trim()
  if (!text) {
    error.value = '请填写问题描述'
    return
  }
  submitting.value = true
  try {
    await openOrderCase(props.orderNo, { issueType: issueType.value, description: text })
    emit('created')
  } catch (err) {
    error.value = resolveErrorMessage(err, '工单提交失败，请稍后重试')
  } finally {
    submitting.value = false
  }
}
</script>
