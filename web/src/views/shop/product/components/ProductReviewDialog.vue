<!--
  作者: Void
  创建: 2026-12-17

  描述: 商品审核定价弹窗：通过（零售价元录入分提交）或驳回（原因必填），仅待审核态可提交（与服务端状态机对齐）
-->
<template>
  <el-dialog
    v-model="visible"
    title="商品审核定价"
    width="560px"
    :close-on-click-modal="false"
    @closed="resetForm"
  >
    <el-descriptions
      v-if="product"
      :column="2"
      size="small"
      border
      class="product-brief"
    >
      <el-descriptions-item label="名称" :span="2">
        {{ product.title }}
      </el-descriptions-item>
      <el-descriptions-item label="规格">
        {{ product.spec }}
      </el-descriptions-item>
      <el-descriptions-item label="分类">
        {{ product.category }}
      </el-descriptions-item>
      <el-descriptions-item label="兑换体系">
        {{ product.redemptionFamily }}
      </el-descriptions-item>
      <el-descriptions-item label="供应商">
        {{ product.supplierName ?? '-' }}
      </el-descriptions-item>
      <el-descriptions-item label="参考供货价">
        {{ product.supplyPrice === null ? '-' : `${formatPrice(product.supplyPrice)} 元` }}
      </el-descriptions-item>
      <el-descriptions-item label="兑换说明">
        {{ product.usageNote }}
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
        </el-radio-group>
      </el-form-item>
      <el-form-item v-if="form.decision === 'approved'" label="零售价" prop="retailPriceYuan">
        <el-input-number
          v-model="form.retailPriceYuan"
          :min="0.01"
          :max="1000000"
          :precision="2"
          :step="1"
          :controls="false"
          style="width: 200px"
        />
        <span class="unit">元</span>
        <span class="form-hint">买家成交价，元录入分提交；通过后供应商不可修改</span>
      </el-form-item>
      <el-form-item v-else label="驳回原因" prop="reason">
        <el-input
          v-model="form.reason"
          type="textarea"
          :rows="3"
          :maxlength="255"
          show-word-limit
          placeholder="必填，将展示给供应商，修改后可重新提交审核"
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

import type { ProductReviewData, ProductVO } from '@/api/shop/product'
import { reviewProduct } from '@/api/shop/product'
import { formatPrice } from '@/utils/format'

const emit = defineEmits<{ saved: [] }>()

const visible = ref(false)
const submitting = ref(false)
/** 审核对象（open 时由行数据载入） */
const product = ref<ProductVO | null>(null)
const formRef = ref<FormInstance>()

const form = reactive({
  decision: 'approved' as 'approved' | 'rejected',
  /** 零售价元录入形态（提交时元转分 Math.round(x * 100)；未定价商品无回显值） */
  retailPriceYuan: undefined as number | undefined,
  reason: '',
})

const rules: FormRules = {
  retailPriceYuan: [
    {
      // 通过审核必须定价（正整数分，前端以元为粒度校验下限，与服务端定价约束对齐）
      validator: (_rule, value, callback) => {
        if (form.decision !== 'approved') {
          callback()
          return
        }
        if (typeof value !== 'number' || Number.isNaN(value)) {
          callback(new Error('通过审核必须填写零售价'))
          return
        }
        if (Math.round(value * 100) < 1) {
          callback(new Error('零售价不能低于 0.01 元'))
          return
        }
        callback()
      },
      trigger: 'blur',
    },
  ],
  reason: [
    {
      // 驳回必须填写原因（与服务端审核约束对齐）
      validator: (_rule, value, callback) => {
        if (form.decision !== 'rejected' || String(value ?? '').trim()) {
          callback()
          return
        }
        callback(new Error('驳回必须填写原因'))
      },
      trigger: 'blur',
    },
  ],
}

/** 打开弹窗：由行数据载入审核对象，结论回置通过、价格与原因清空（待审核商品未定价无回显） */
function open(target: ProductVO): void {
  product.value = target
  form.decision = 'approved'
  form.retailPriceYuan = undefined
  form.reason = ''
  visible.value = true
}

function resetForm(): void {
  formRef.value?.clearValidate()
  product.value = null
}

/** 切换结论时清除另一结论字段的历史校验痕迹（必填性随结论变化） */
function handleDecisionChange(): void {
  formRef.value?.clearValidate(['retailPriceYuan', 'reason'])
}

async function handleSubmit(): Promise<void> {
  const valid = await formRef.value?.validate().then(() => true).catch(() => false)
  if (!valid || !product.value) {
    return
  }
  submitting.value = true
  try {
    // 元录入分提交（两位小数下 Math.round 消除浮点误差）；驳回只带原因
    const payload: ProductReviewData = form.decision === 'approved'
      ? { decision: 'approved', retailPrice: Math.round((form.retailPriceYuan ?? 0) * 100) }
      : { decision: 'rejected', reason: form.reason.trim() }
    await reviewProduct(product.value.id, payload)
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
.product-brief {
  margin-bottom: 16px;
}

.unit {
  margin-left: 8px;
}

/* 定价辅助说明：次要文本色（对齐 RoleSaveDialog 的 form-hint 范式） */
.form-hint {
  margin-left: 12px;
  color: var(--apphub-text-secondary, #909399);
  font-size: 12px;
  line-height: 1.5;
}
</style>
