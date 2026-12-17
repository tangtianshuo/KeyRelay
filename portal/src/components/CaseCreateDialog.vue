<!--
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 售后开单弹层：从订单发起工单（问题类型单选 + 描述必填），提交成功回调父级刷新提示
 * （服务端约束：仅已支付订单可开单，且一单至多一个进行中工单——商城核心设计 §2.7）
-->
<template>
  <div class="portal-dialog-mask" @click.self="emit('close')">
    <div class="portal-dialog" role="dialog" aria-modal="true">
      <div class="portal-dialog-header">
        <h2 class="portal-dialog-title">
          提交售后工单
        </h2>
        <button class="portal-dialog-close" type="button" aria-label="关闭" @click="emit('close')">
          ×
        </button>
      </div>
      <form class="portal-dialog-body" novalidate @submit.prevent="handleSubmit">
        <p v-if="productTitle" class="portal-muted">
          订单 {{ orderNo }} · {{ productTitle }}
        </p>
        <p v-else class="portal-muted">
          订单 {{ orderNo }}
        </p>

        <div class="portal-field">
          <span class="portal-field-label">问题类型</span>
          <div class="portal-radio-group">
            <label v-for="option in ISSUE_OPTIONS" :key="option.value" class="portal-radio">
              <input v-model="issueType" type="radio" name="case-issue-type" :value="option.value">
              <span>{{ option.label }}</span>
            </label>
          </div>
        </div>

        <div class="portal-field">
          <label class="portal-field-label" for="case-description">问题描述 <span class="portal-required">*</span></label>
          <textarea
            id="case-description"
            v-model="description"
            class="portal-textarea"
            rows="4"
            maxlength="1000"
            placeholder="请描述遇到的问题，如卡密提示无效的具体场景（最多 1000 字）"
          />
        </div>

        <p class="portal-field-hint">
          提交后运营将核实处理；同一订单存在进行中工单时不可重复提交。
        </p>
        <p v-if="error" class="portal-alert portal-alert-danger">
          {{ error }}
        </p>

        <div class="portal-dialog-footer">
          <button class="portal-button portal-button-secondary" type="button" @click="emit('close')">
            取消
          </button>
          <button class="portal-button" type="submit" :disabled="submitting">
            {{ submitting ? '提交中…' : '提交工单' }}
          </button>
        </div>
      </form>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'

import { resolveErrorMessage } from '@/api/http'
import { openOrderCase } from '@/api/store'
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
