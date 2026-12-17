<!--
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 我的订单页：分页列表（订单号 / 商品快照 / 金额 / 状态徽章 / 时间）与行操作——
 * 待支付继续支付（跳支付结果页）、已完成取码（弹层）或开工单、全部可查详情（支付结果页兼订单详情）
-->
<template>
  <div class="portal-page">
    <PortalHeader />

    <main class="portal-main portal-container">
      <h1 class="portal-page-title">
        我的订单
      </h1>

      <div class="portal-card">
        <p v-if="notice" :class="['portal-alert', notice.type === 'success' ? 'portal-alert-success' : 'portal-alert-danger']">
          {{ notice.text }}
        </p>
        <p v-if="listError" class="portal-alert portal-alert-danger">
          {{ listError }}
        </p>

        <div class="portal-table-scroll">
          <table class="portal-table">
            <thead>
              <tr>
                <th>订单号</th>
                <th>商品</th>
                <th>金额</th>
                <th>状态</th>
                <th>下单时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in orders" :key="item.orderNo">
                <td class="portal-mono">
                  {{ item.orderNo }}
                </td>
                <td>
                  <div class="portal-cell-title">
                    {{ item.productTitle }}
                  </div>
                  <div class="portal-cell-sub">
                    {{ item.spec }}
                  </div>
                </td>
                <td>
                  <span class="portal-price">¥{{ formatCents(item.unitPrice) }}</span>
                </td>
                <td>
                  <span :class="['portal-badge', orderBadgeClass(item.status)]">{{ orderStatusText(item.status) }}</span>
                </td>
                <td>
                  {{ formatDateTime(item.createTime) }}
                </td>
                <td>
                  <div class="portal-row-actions">
                    <button
                      v-if="item.status === 'pending_pay'"
                      class="portal-link-button"
                      type="button"
                      @click="continuePay(item)"
                    >
                      继续支付
                    </button>
                    <button
                      v-if="item.canReveal"
                      class="portal-link-button"
                      type="button"
                      @click="revealTarget = item"
                    >
                      取码
                    </button>
                    <button
                      v-if="item.status === 'paid'"
                      class="portal-link-button"
                      type="button"
                      @click="caseTarget = item"
                    >
                      开工单
                    </button>
                    <button class="portal-link-button" type="button" @click="goDetail(item)">
                      详情
                    </button>
                  </div>
                </td>
              </tr>
              <tr v-if="orders.length === 0 && !listLoading">
                <td colspan="6" class="portal-table-empty">
                  暂无订单，去首页挑选商品下单吧
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="portal-pagination">
          <span class="portal-muted">共 {{ total }} 条 · 第 {{ pageNo }} / {{ totalPages }} 页</span>
          <button
            class="portal-button-sm portal-button-secondary"
            type="button"
            :disabled="pageNo <= 1 || listLoading"
            @click="turnPage(pageNo - 1)"
          >
            上一页
          </button>
          <button
            class="portal-button-sm portal-button-secondary"
            type="button"
            :disabled="pageNo >= totalPages || listLoading"
            @click="turnPage(pageNo + 1)"
          >
            下一页
          </button>
        </div>
      </div>
    </main>

    <footer class="portal-footer">
      <p class="portal-footer-text">
        © 2026 KeyRelay · 备案号占位
      </p>
    </footer>

    <!-- ===== 取码弹层 ===== -->
    <KeyRevealDialog
      v-if="revealTarget"
      :order-no="revealTarget.orderNo"
      :product-title="revealTarget.productTitle"
      @close="revealTarget = null"
    />

    <!-- ===== 售后开单弹层 ===== -->
    <CaseCreateDialog
      v-if="caseTarget"
      :order-no="caseTarget.orderNo"
      :product-title="caseTarget.productTitle"
      @close="caseTarget = null"
      @created="handleCaseCreated"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

import { resolveErrorMessage } from '@/api/http'
import { getMemberOrders } from '@/api/store'
import type { MemberOrderVo } from '@/api/store'
import CaseCreateDialog from '@/components/CaseCreateDialog.vue'
import KeyRevealDialog from '@/components/KeyRevealDialog.vue'
import PortalHeader from '@/components/PortalHeader.vue'
import { formatDateTime } from '@/utils/datetime'
import { formatCents } from '@/utils/money'
import { orderBadgeClass, orderStatusText } from '@/utils/order-status'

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
