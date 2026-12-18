<!--
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 我的订单页（Tailwind 体系）：分页列表（订单 / 商品 / 金额 / 状态 / 操作：继续支付 / 取码 /
 * 开工单 / 详情）+ 取码弹层（KeyRevealDialog）+ 开单弹层（CaseCreateDialog）
-->
<template>
  <main class="ui-container min-h-screen py-8">
    <div class="mx-auto max-w-3xl">
      <h1 class="mb-5 text-2xl font-bold text-fg">
        我的订单
      </h1>

      <div v-if="notice" class="mb-4 rounded-lg px-3 py-2 text-sm" :class="notice.type === 'success' ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger'">
        {{ notice.text }}
      </div>
      <p v-if="listError" class="mb-4 rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
        {{ listError }}
      </p>

      <UiCard class="overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full border-collapse text-sm">
            <thead>
              <tr class="border-b border-border text-left text-xs text-muted">
                <th class="py-2.5 pr-3 font-medium">
                  订单号
                </th>
                <th class="py-2.5 pr-3 font-medium">
                  商品
                </th>
                <th class="py-2.5 pr-3 font-medium">
                  金额
                </th>
                <th class="py-2.5 pr-3 font-medium">
                  状态
                </th>
                <th class="py-2.5 pr-3 font-medium">
                  下单时间
                </th>
                <th class="py-2.5 font-medium">
                  操作
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in orders" :key="item.orderNo" class="border-b border-border/60 transition hover:bg-primary-soft/40">
                <td class="py-2.5 pr-3 font-mono-ui text-xs text-fg">
                  {{ item.orderNo }}
                </td>
                <td class="py-2.5 pr-3">
                  <div class="font-medium text-fg">
                    {{ item.productTitle }}
                  </div>
                  <div class="text-xs text-muted">
                    {{ item.spec }}
                  </div>
                </td>
                <td class="py-2.5 pr-3 font-mono-ui text-primary">
                  ¥{{ formatCents(item.unitPrice) }}
                </td>
                <td class="py-2.5 pr-3">
                  <UiBadge :variant="orderBadgeVariant(item.status)">
                    {{ orderStatusText(item.status) }}
                  </UiBadge>
                </td>
                <td class="py-2.5 pr-3 text-muted">
                  {{ formatDateTime(item.createTime) }}
                </td>
                <td class="flex flex-wrap gap-1.5 py-2.5">
                  <UiButton v-if="item.status === 'pending_pay'" size="sm" variant="primary" @click="continuePay(item)">
                    继续支付
                  </UiButton>
                  <UiButton v-if="item.canReveal" size="sm" @click="revealTarget = item">
                    取码
                  </UiButton>
                  <UiButton v-if="item.status === 'paid'" size="sm" variant="ghost" @click="caseTarget = item">
                    开工单
                  </UiButton>
                  <UiButton size="sm" variant="ghost" @click="goDetail(item)">
                    详情
                  </UiButton>
                </td>
              </tr>
              <tr v-if="orders.length === 0 && !listLoading">
                <td colspan="6" class="py-8 text-center text-muted">
                  暂无订单，去首页挑选商品下单吧
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="flex items-center justify-between border-t border-border px-3 py-2.5 text-[13px] text-muted">
          <span>共 {{ total }} 条 · 第 {{ pageNo }} / {{ totalPages }} 页</span>
          <div class="flex gap-2">
            <UiButton size="sm" :disabled="pageNo <= 1 || listLoading" @click="turnPage(pageNo - 1)">
              上一页
            </UiButton>
            <UiButton size="sm" :disabled="pageNo >= totalPages || listLoading" @click="turnPage(pageNo + 1)">
              下一页
            </UiButton>
          </div>
        </div>
      </UiCard>
    </div>

    <KeyRevealDialog
      v-if="revealTarget"
      :order-no="revealTarget.orderNo"
      :product-title="revealTarget.productTitle"
      @close="revealTarget = null"
    />
    <CaseCreateDialog
      v-if="caseTarget"
      :order-no="caseTarget.orderNo"
      :product-title="caseTarget.productTitle"
      @close="caseTarget = null"
      @created="handleCaseCreated"
    />
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

import { resolveErrorMessage } from '@/api/http'
import { getMemberOrders } from '@/api/store'
import type { MemberOrderVo } from '@/api/store'
import CaseCreateDialog from '@/components/CaseCreateDialog.vue'
import KeyRevealDialog from '@/components/KeyRevealDialog.vue'
import UiBadge from '@/components/ui/UiBadge.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import { formatDateTime } from '@/utils/datetime'
import { formatCents } from '@/utils/money'
import { orderBadgeVariant, orderStatusText } from '@/utils/order-status'

defineOptions({ name: 'MyOrders' })

const router = useRouter()
const PAGE_SIZE = 10

const orders = ref<MemberOrderVo[]>([])
const total = ref(0)
const pageNo = ref(1)
const listLoading = ref(false)
const listError = ref('')
const revealTarget = ref<MemberOrderVo | null>(null)
const caseTarget = ref<MemberOrderVo | null>(null)

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

async function loadOrders() {
  listLoading.value = true
  listError.value = ''
  try {
    const page = await getMemberOrders(pageNo.value, PAGE_SIZE)
    orders.value = page.list
    total.value = page.total
  } catch (error) {
    listError.value = resolveErrorMessage(error, '订单列表加载失败，请稍后重试')
  } finally {
    listLoading.value = false
  }
}

function turnPage(next: number) {
  pageNo.value = next
  void loadOrders()
}

function continuePay(order: MemberOrderVo) {
  void router.push(`/pay/${order.orderNo}`)
}

/** 详情复用支付结果页（订单摘要 + 状态 + 取码入口一体） */
function goDetail(order: MemberOrderVo) {
  void router.push(`/pay/${order.orderNo}`)
}

// ===== 页内提示（开单结果） =====

const notice = ref<{ type: 'success' | 'danger', text: string } | null>(null)
let noticeTimer: ReturnType<typeof setTimeout> | undefined

function setNotice(type: 'success' | 'danger', text: string) {
  notice.value = { type, text }
  if (noticeTimer) {
    clearTimeout(noticeTimer)
  }
  if (type === 'success') {
    noticeTimer = setTimeout(() => {
      notice.value = null
    }, 3000)
  }
}

function handleCaseCreated() {
  caseTarget.value = null
  setNotice('success', '工单已提交，可在「售后工单」页查看处理进度')
}

onBeforeUnmount(() => {
  if (noticeTimer) {
    clearTimeout(noticeTimer)
  }
})

onMounted(() => {
  void loadOrders()
})
</script>
