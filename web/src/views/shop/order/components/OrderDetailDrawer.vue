<!--
  作者: Void
  创建: 2026-12-17

  描述: 订单详情抽屉：完整字段描述列表 + 事件时间线（动作 / 操作者 / 脱敏明细摘要 / 时间），订单查询页与支付异常页共用
-->
<template>
  <el-drawer v-model="visible" title="订单详情" size="720px">
    <div v-loading="loading" class="drawer-body">
      <el-descriptions v-if="order" :column="2" size="small" border>
        <el-descriptions-item label="订单号" :span="2">
          {{ order.orderNo }}
        </el-descriptions-item>
        <el-descriptions-item label="状态">
          <el-tag v-if="ORDER_STATUS_META[order.status]" :type="ORDER_STATUS_META[order.status].type" size="small">
            {{ ORDER_STATUS_META[order.status].label }}
          </el-tag>
          <span v-else>{{ order.status }}</span>
        </el-descriptions-item>
        <el-descriptions-item label="渠道">
          {{ channelLabel(order.channel) }}
        </el-descriptions-item>
        <el-descriptions-item label="供应商">
          {{ order.supplierName ?? '-' }}
        </el-descriptions-item>
        <el-descriptions-item label="买家会员">
          <span class="mono">{{ order.memberId }}</span>
        </el-descriptions-item>
        <el-descriptions-item label="商品" :span="2">
          {{ order.productTitle }}
        </el-descriptions-item>
        <el-descriptions-item label="规格" :span="2">
          {{ order.spec }}
        </el-descriptions-item>
        <el-descriptions-item label="成交价">
          {{ formatPrice(order.unitPrice) }} 元
        </el-descriptions-item>
        <el-descriptions-item label="成本快照">
          {{ formatPrice(order.supplyPrice) }} 元
        </el-descriptions-item>
        <el-descriptions-item label="核对状态">
          <el-tag v-if="order.verifyStatus && VERIFY_STATUS_META[order.verifyStatus]" :type="VERIFY_STATUS_META[order.verifyStatus].type" size="small">
            {{ VERIFY_STATUS_META[order.verifyStatus].label }}
          </el-tag>
          <span v-else>{{ order.verifyStatus ?? '-' }}</span>
        </el-descriptions-item>
        <el-descriptions-item label="支付时间">
          {{ formatDateTime(order.paidAt) }}
        </el-descriptions-item>
        <el-descriptions-item label="支付截止">
          {{ formatDateTime(order.payDeadline) }}
        </el-descriptions-item>
        <el-descriptions-item label="创建时间">
          {{ formatDateTime(order.createTime) }}
        </el-descriptions-item>
        <el-descriptions-item v-if="order.verifyNote" label="核对说明" :span="2">
          {{ order.verifyNote }}
        </el-descriptions-item>
      </el-descriptions>

      <div class="section-title">
        事件时间线
      </div>
      <el-timeline v-if="events.length">
        <el-timeline-item
          v-for="(event, index) in events"
          :key="index"
          :timestamp="formatDateTime(event.createTime)"
          placement="top"
        >
          <div class="event-head">
            <span class="event-action">{{ EVENT_ACTION_LABELS[event.action] ?? event.action }}</span>
            <el-tag size="small" type="info">
              {{ ACTOR_TYPE_LABELS[event.actorType] ?? event.actorType }}
            </el-tag>
          </div>
          <div v-if="event.detail && Object.keys(event.detail).length" class="event-detail">
            {{ summarizeDetail(event.detail) }}
          </div>
        </el-timeline-item>
      </el-timeline>
      <el-empty v-else-if="!loading" description="暂无事件" :image-size="60" />
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
import { ref } from 'vue'

import type { OrderEventVO, OrderVO } from '@/api/shop/order'
import { getOrderDetail } from '@/api/shop/order'
import { formatDateTime, formatPrice } from '@/utils/format'
import {
  ACTOR_TYPE_LABELS,
  CHANNEL_LABELS,
  EVENT_ACTION_LABELS,
  ORDER_STATUS_META,
  VERIFY_STATUS_META,
} from '@/views/shop/order/status'

const visible = ref(false)
const loading = ref(false)
const order = ref<OrderVO | null>(null)
const events = ref<OrderEventVO[]>([])

/** 渠道文案：未登记渠道原样展示，无支付单返回占位符 */
function channelLabel(channel: string | null): string {
  if (!channel) {
    return '-'
  }
  return CHANNEL_LABELS[channel] ?? channel
}

/** detail JSON 摘要：单行紧凑 JSON，超长截断（完整明细以事件表为准，不含卡密明文） */
function summarizeDetail(detail: Record<string, unknown>): string {
  const text = JSON.stringify(detail)
  return text.length > 200 ? `${text.slice(0, 200)}…` : text
}

/** 打开抽屉：按订单 id 拉取详情与事件时间线 */
async function open(id: string): Promise<void> {
  order.value = null
  events.value = []
  visible.value = true
  loading.value = true
  try {
    const detail = await getOrderDetail(id)
    order.value = detail.order
    events.value = detail.events
  }
  finally {
    loading.value = false
  }
}

defineExpose({ open })
</script>

<style scoped>
.drawer-body {
  min-height: 120px;
}

.section-title {
  margin: 16px 0 12px;
  font-size: 14px;
  font-weight: 600;
  color: var(--apphub-text-1);
}

.event-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.event-action {
  font-size: 13px;
  font-weight: 600;
  color: var(--apphub-text-1);
}

/* 脱敏明细摘要：次要文本色，允许任意位置换行（JSON 长串） */
.event-detail {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
  word-break: break-all;
  color: var(--apphub-text-2);
}

/* uuid 类标识用等宽字体便于比对 */
.mono {
  font-family: monospace;
  font-size: 12px;
}
</style>
