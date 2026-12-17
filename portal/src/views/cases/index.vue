<!--
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 售后工单页（需登录）：我的工单分页列表（订单号 / 问题类型 / 状态徽章 / 描述 /
 * 处理备注），进度口径与订单联动——退款确认后订单置已退款、取码入口关闭（商城核心设计 §2.7）
-->
<template>
  <div class="portal-page">
    <PortalHeader />

    <main class="portal-main portal-container">
      <h1 class="portal-page-title">
        售后工单
      </h1>

      <div class="portal-card">
        <p v-if="listError" class="portal-alert portal-alert-danger">
          {{ listError }}
        </p>

        <div class="portal-table-scroll">
          <table class="portal-table">
            <thead>
              <tr>
                <th>订单号</th>
                <th>问题类型</th>
                <th>状态</th>
                <th>问题描述</th>
                <th>申请时间</th>
                <th>处理备注</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in cases" :key="item.id">
                <td class="portal-mono">
                  {{ item.orderNo }}
                </td>
                <td>
                  {{ caseIssueTypeText(item.issueType) }}
                </td>
                <td>
                  <span :class="['portal-badge', caseBadgeClass(item.status)]">{{ caseStatusText(item.status) }}</span>
                </td>
                <td>
                  <div class="portal-cell-sub portal-cell-wrap">
                    {{ item.description }}
                  </div>
                </td>
                <td>
                  {{ formatDateTime(item.createTime) }}
                </td>
                <td>
                  <template v-if="item.decisionNote">
                    <div class="portal-cell-sub portal-cell-wrap">
                      {{ item.decisionNote }}
                    </div>
                    <div v-if="item.handledAt" class="portal-cell-sub">
                      处理时间：{{ formatDateTime(item.handledAt) }}
                    </div>
                  </template>
                  <template v-else>
                    —
                  </template>
                </td>
              </tr>
              <tr v-if="cases.length === 0 && !listLoading">
                <td colspan="6" class="portal-table-empty">
                  暂无工单；如卡密异常可在「我的订单」中对已完成订单开工单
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
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import { resolveErrorMessage } from '@/api/http'
import { getMemberCases } from '@/api/store'
import type { MemberCaseVo } from '@/api/store'
import PortalHeader from '@/components/PortalHeader.vue'
import { formatDateTime } from '@/utils/datetime'
import { caseBadgeClass, caseIssueTypeText, caseStatusText } from '@/utils/order-status'

defineOptions({ name: 'MyCases' })

const PAGE_SIZE = 10

const cases = ref<MemberCaseVo[]>([])
const total = ref(0)
const pageNo = ref(1)
const listLoading = ref(false)
const listError = ref('')

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

async function loadCases() {
  listLoading.value = true
  listError.value = ''
  try {
    const page = await getMemberCases(pageNo.value, PAGE_SIZE)
    cases.value = page.list
    total.value = page.total
  } catch (error) {
    listError.value = resolveErrorMessage(error, '工单列表加载失败，请稍后重试')
  } finally {
    listLoading.value = false
  }
}

function turnPage(next: number) {
  pageNo.value = next
  void loadCases()
}

onMounted(() => {
  void loadCases()
})
</script>
