<!--
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 支付结果页：支付倒计时（payDeadline 秒级）+ 状态轮询（3 秒间隔，paid / closed 即停）+
 * mock 演练「模拟支付成功」按钮（非生产可用）；支付成功后开放取码入口（KeyRevealDialog）
-->
<template>
  <div class="portal-page">
    <PortalHeader />

    <main class="portal-main portal-container">
      <h1 class="portal-page-title">
        支付结果
      </h1>

      <div v-if="pageLoading" class="portal-empty">
        <p class="portal-empty-text">
          加载中…
        </p>
      </div>

      <div v-else-if="pageError" class="portal-card">
        <p class="portal-alert portal-alert-danger">
          {{ pageError }}
        </p>
        <button class="portal-button portal-button-secondary" type="button" @click="goOrders">
          返回我的订单
        </button>
      </div>

      <template v-else-if="order">
        <div class="portal-card">
          <div class="portal-checkout-rows">
            <div class="portal-checkout-row">
              <span>订单号</span>
              <span class="portal-mono">{{ order.orderNo }}</span>
            </div>
            <div class="portal-checkout-row">
              <span>商品</span>
              <strong>{{ order.productTitle }}</strong>
            </div>
            <div class="portal-checkout-row">
              <span>规格</span>
              <span>{{ order.spec }}</span>
            </div>
            <div class="portal-checkout-row">
              <span>应付金额</span>
              <span class="portal-price">¥{{ formatCents(order.unitPrice) }}</span>
            </div>
            <div class="portal-checkout-row">
              <span>下单时间</span>
              <span>{{ formatDateTime(order.createTime) }}</span>
            </div>
            <div v-if="order.paidAt" class="portal-checkout-row">
              <span>支付时间</span>
              <span>{{ formatDateTime(order.paidAt) }}</span>
            </div>
            <div class="portal-checkout-row">
              <span>订单状态</span>
              <span :class="['portal-badge', orderBadgeClass(order.status)]">{{ orderStatusText(order.status) }}</span>
            </div>
          </div>

          <!-- ===== 待支付：倒计时 + 轮询 + mock 演练 ===== -->
          <template v-if="order.status === 'pending_pay'">
            <div class="portal-pay-center">
              <p class="portal-muted">
                请在支付时限内完成支付，超时订单将自动关闭并释放预留卡密
              </p>
              <div class="portal-pay-countdown">
                {{ formatCountdown(remaining) }}
              </div>
            </div>
            <p v-if="deadlineExpired" class="portal-alert portal-alert-warning">
              支付时限已到，订单将自动关闭，可等待退款或重新下单。
            </p>
            <p v-if="settleError" class="portal-alert portal-alert-danger">
              {{ settleError }}
            </p>
            <div class="portal-pay-actions">
              <button class="portal-button" type="button" :disabled="settling" @click="handleMockSettle">
                {{ settling ? '处理中…' : '模拟支付成功（演练）' }}
              </button>
              <button class="portal-button portal-button-secondary" type="button" @click="goOrders">
                我的订单
              </button>
            </div>
            <p class="portal-field-hint portal-pay-hint">
              演练说明：M2 阶段支付渠道为 mock，点击上方按钮即模拟渠道支付成功；真实渠道接入后此入口移除。
            </p>
          </template>

          <!-- ===== 已支付：取码入口 ===== -->
          <template v-else-if="order.status === 'paid'">
            <p class="portal-alert portal-alert-success">
              支付成功，可查看卡密完成兑换。
            </p>
            <div class="portal-pay-actions">
              <button class="portal-button" type="button" @click="revealVisible = true">
                查看卡密
              </button>
              <button class="portal-button portal-button-secondary" type="button" @click="goOrders">
                我的订单
              </button>
            </div>
          </template>

          <!-- ===== 已关闭：重新下单 ===== -->
          <template v-else-if="order.status === 'closed'">
            <p class="portal-alert portal-alert-danger">
              订单已关闭（超时未支付或已取消），预留卡密已释放。
            </p>
            <div class="portal-pay-actions">
              <button class="portal-button" type="button" @click="rebuy">
                重新下单
              </button>
              <button class="portal-button portal-button-secondary" type="button" @click="goOrders">
                我的订单
              </button>
            </div>
          </template>

          <p v-else class="portal-alert portal-alert-info">
            {{ orderStatusText(order.status) }}：售后进度可在「售后工单」页查看。
          </p>
        </div>
      </template>
    </main>

    <footer class="portal-footer">
      <p class="portal-footer-text">
        © 2026 KeyRelay · 备案号占位
      </p>
    </footer>

    <!-- ===== 取码弹层（paid） ===== -->
    <KeyRevealDialog
      v-if="revealVisible && order"
      :order-no="order.orderNo"
      :product-title="order.productTitle"
      @close="revealVisible = false"
    />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { resolveErrorMessage } from '@/api/http'
import { getMemberOrder, getPayState, mockSettleOrder } from '@/api/store'
import type { MemberOrderVo } from '@/api/store'
import KeyRevealDialog from '@/components/KeyRevealDialog.vue'
import PortalHeader from '@/components/PortalHeader.vue'
import { formatCountdown, formatDateTime } from '@/utils/datetime'
import { formatCents } from '@/utils/money'
import { orderBadgeClass, orderStatusText } from '@/utils/order-status'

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
