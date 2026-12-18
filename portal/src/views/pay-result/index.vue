<!--
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 支付结果页（Tailwind 体系）：订单信息 + 三态分支（待支付倒计时轮询 + mock 演练 /
 * 已支付取码 / 已关闭重新下单）；状态轮询与倒计时逻辑不变
-->
<template>
  <main class="ui-container min-h-screen py-8">
    <div class="mx-auto max-w-xl">
      <h1 class="mb-5 text-2xl font-bold text-fg">
        支付结果
      </h1>

      <UiCard v-if="pageLoading" class="p-10 text-center text-muted">
        加载中…
      </UiCard>

      <UiCard v-else-if="pageError" class="p-5">
        <p class="m-0 rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
          {{ pageError }}
        </p>
        <UiButton class="mt-3" @click="goOrders">
          返回我的订单
        </UiButton>
      </UiCard>

      <template v-else-if="order">
        <UiCard class="p-6">
          <div class="flex flex-col gap-2.5 text-sm">
            <div class="flex justify-between">
              <span class="text-muted">订单号</span>
              <span class="portal-mono font-mono-ui text-fg">{{ order.orderNo }}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-muted">商品</span>
              <strong class="text-fg">{{ order.productTitle }}</strong>
            </div>
            <div class="flex justify-between">
              <span class="text-muted">规格</span>
              <span>{{ order.spec }}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-muted">应付金额</span>
              <span class="font-mono-ui font-bold text-primary">¥{{ formatCents(order.unitPrice) }}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-muted">下单时间</span>
              <span>{{ formatDateTime(order.createTime) }}</span>
            </div>
            <div v-if="order.paidAt" class="flex justify-between">
              <span class="text-muted">支付时间</span>
              <span>{{ formatDateTime(order.paidAt) }}</span>
            </div>
            <div class="flex items-center justify-between border-t border-dashed border-border pt-2.5">
              <span class="text-muted">订单状态</span>
              <UiBadge :variant="orderBadgeVariant(order.status)">
                {{ orderStatusText(order.status) }}
              </UiBadge>
            </div>
          </div>

          <!-- ===== 待支付：倒计时 + 轮询 + mock 演练 ===== -->
          <template v-if="order.status === 'pending_pay'">
            <div class="mt-5 text-center">
              <p class="m-0 text-[13px] text-muted">
                请在支付时限内完成支付，超时订单将自动关闭并释放预留卡密
              </p>
              <div class="portal-mono mt-2 font-mono-ui text-4xl font-black text-fg">
                {{ formatCountdown(remaining) }}
              </div>
            </div>
            <p v-if="deadlineExpired" class="mt-3 rounded-lg bg-warning/10 px-3 py-2 text-xs text-warning">
              支付时限已到，订单将自动关闭，可等待退款或重新下单。
            </p>
            <p v-if="settleError" class="mt-3 rounded-lg bg-danger/10 px-3 py-2 text-xs text-danger">
              {{ settleError }}
            </p>
            <div class="mt-4 flex gap-2">
              <UiButton variant="primary" class="flex-1" :loading="settling" @click="handleMockSettle">
                {{ settling ? '处理中…' : '模拟支付成功（演练）' }}
              </UiButton>
              <UiButton class="flex-1" @click="goOrders">
                我的订单
              </UiButton>
            </div>
            <p class="mt-3 text-center text-xs text-muted">
              演练说明：M2 阶段支付渠道为 mock，点击上方按钮即模拟渠道支付成功；真实渠道接入后此入口移除。
            </p>
          </template>

          <!-- ===== 已支付：取码入口 ===== -->
          <template v-else-if="order.status === 'paid'">
            <p class="mt-4 rounded-lg bg-success/10 px-3 py-2 text-sm text-success">
              支付成功，可查看卡密完成兑换。
            </p>
            <div class="mt-4 flex gap-2">
              <UiButton variant="primary" class="flex-1" @click="revealVisible = true">
                查看卡密
              </UiButton>
              <UiButton class="flex-1" @click="goOrders">
                我的订单
              </UiButton>
            </div>
          </template>

          <!-- ===== 已关闭：重新下单 ===== -->
          <template v-else-if="order.status === 'closed'">
            <p class="mt-4 rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
              订单已关闭（超时未支付或已取消），预留卡密已释放。
            </p>
            <div class="mt-4 flex gap-2">
              <UiButton variant="primary" class="flex-1" @click="rebuy">
                重新下单
              </UiButton>
              <UiButton class="flex-1" @click="goOrders">
                我的订单
              </UiButton>
            </div>
          </template>

          <p v-else class="mt-4 rounded-lg bg-info/10 px-3 py-2 text-sm text-info">
            {{ orderStatusText(order.status) }}：售后进度可在「售后工单」页查看。
          </p>
        </UiCard>
      </template>

      <!-- ===== 取码弹层（paid） ===== -->
      <KeyRevealDialog
        v-if="revealVisible && order"
        :order-no="order.orderNo"
        :product-title="order.productTitle"
        @close="revealVisible = false"
      />
    </div>
  </main>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { resolveErrorMessage } from '@/api/http'
import { getMemberOrder, getPayState, mockSettleOrder } from '@/api/store'
import type { MemberOrderVo } from '@/api/store'
import KeyRevealDialog from '@/components/KeyRevealDialog.vue'
import UiBadge from '@/components/ui/UiBadge.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import { formatCountdown, formatDateTime } from '@/utils/datetime'
import { formatCents } from '@/utils/money'
import { orderBadgeVariant, orderStatusText } from '@/utils/order-status'

defineOptions({ name: 'PayResult' })

const route = useRoute()
const router = useRouter()

const orderNo = String(route.params.orderNo)

/** 轮询间隔：3 秒（服务端查单另有 10s 双窗节流，重复触发无害） */
const POLL_INTERVAL_MS = 3000

const order = ref<MemberOrderVo | null>(null)
const pageLoading = ref(true)
const pageError = ref('')
const remaining = ref(0)
const deadlineExpired = ref(false)
const settling = ref(false)
const settleError = ref('')
const revealVisible = ref(false)

let pollTimer: ReturnType<typeof setInterval> | undefined
let countdownTimer: ReturnType<typeof setInterval> | undefined

function stopTimers() {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = undefined
  }
  if (countdownTimer) {
    clearInterval(countdownTimer)
    countdownTimer = undefined
  }
}

/** 待支付才需要倒计时与轮询（paid / closed 等终态一次性展示） */
function startTimers() {
  stopTimers()
  if (order.value?.status !== 'pending_pay') {
    return
  }
  tickCountdown()
  countdownTimer = setInterval(tickCountdown, 1000)
  pollTimer = setInterval(() => {
    void pollStatus()
  }, POLL_INTERVAL_MS)
}

function tickCountdown() {
  const current = order.value
  if (!current) {
    return
  }
  const diff = new Date(current.payDeadline).getTime() - Date.now()
  remaining.value = diff > 0 ? Math.ceil(diff / 1000) : 0
  if (remaining.value === 0) {
    deadlineExpired.value = true
  }
}

/** 轮询支付状态：paid / closed 即停；其余状态继续（轮询失败静默，下一轮再试） */
async function pollStatus() {
  try {
    const state = await getPayState(orderNo)
    const current = order.value
    if (!current) {
      return
    }
    if (state.paid || state.status === 'paid') {
      stopTimers()
      // 重取订单详情：补齐支付时间与快照，保证展示与权益（取码入口）一致
      order.value = await getMemberOrder(orderNo)
    } else if (state.status === 'closed') {
      stopTimers()
      order.value = { ...current, status: 'closed' }
    } else {
      order.value = { ...current, status: state.status }
    }
  } catch {
    // 静默重试：单次网络抖动不打断轮询
  }
}

/** mock 演练：模拟渠道支付成功后立刻轮询一次推进状态 */
async function handleMockSettle() {
  settleError.value = ''
  settling.value = true
  try {
    await mockSettleOrder(orderNo)
    await pollStatus()
  } catch (err) {
    settleError.value = resolveErrorMessage(err, '模拟支付失败，请稍后重试')
  } finally {
    settling.value = false
  }
}

function rebuy() {
  if (order.value) {
    void router.push(`/product/${order.value.productId}`)
    return
  }
  void router.push('/')
}

function goOrders() {
  void router.push('/my/orders')
}

onMounted(async () => {
  pageLoading.value = true
  pageError.value = ''
  try {
    order.value = await getMemberOrder(orderNo)
    startTimers()
  } catch (err) {
    pageError.value = resolveErrorMessage(err, '订单加载失败，请稍后重试')
  } finally {
    pageLoading.value = false
  }
})

onBeforeUnmount(() => {
  stopTimers()
})
</script>
