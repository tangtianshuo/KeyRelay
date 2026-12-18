<!--
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 售后工单页（Tailwind 体系）：分页列表（订单 / 问题类型 / 状态 / 描述 / 处理备注）
-->
<template>
  <main class="ui-container min-h-screen py-8">
    <div class="mx-auto max-w-3xl">
      <h1 class="mb-5 text-2xl font-bold text-fg">
        售后工单
      </h1>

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
                  问题类型
                </th>
                <th class="py-2.5 pr-3 font-medium">
                  状态
                </th>
                <th class="py-2.5 pr-3 font-medium">
                  问题描述
                </th>
                <th class="py-2.5 pr-3 font-medium">
                  申请时间
                </th>
                <th class="py-2.5 font-medium">
                  处理备注
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in cases" :key="item.id" class="border-b border-border/60 transition hover:bg-primary-soft/40">
                <td class="py-2.5 pr-3 font-mono-ui text-xs text-fg">
                  {{ item.orderNo }}
                </td>
                <td class="py-2.5 pr-3 text-muted">
                  {{ caseIssueTypeText(item.issueType) }}
                </td>
                <td class="py-2.5 pr-3">
                  <UiBadge :variant="caseBadgeVariant(item.status)">
                    {{ caseStatusText(item.status) }}
                  </UiBadge>
                </td>
                <td class="max-w-52 truncate py-2.5 pr-3 text-fg" :title="item.description">
                  {{ item.description }}
                </td>
                <td class="py-2.5 pr-3 text-muted">
                  {{ formatDateTime(item.createTime) }}
                </td>
                <td class="py-2.5 text-muted">
                  <template v-if="item.decisionNote">
                    <div>{{ item.decisionNote }}</div>
                    <div class="mt-0.5 text-xs">
                      处理时间：{{ formatDateTime(item.handledAt) }}
                    </div>
                  </template>
                  <template v-else>
                    —
                  </template>
                </td>
              </tr>
              <tr v-if="cases.length === 0 && !listLoading">
                <td colspan="6" class="py-8 text-center text-muted">
                  暂无工单；如卡密异常可在「我的订单」中对已完成订单开工单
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
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import { resolveErrorMessage } from '@/api/http'
import { getMemberCases } from '@/api/store'
import type { MemberCaseVo } from '@/api/store'
import UiBadge from '@/components/ui/UiBadge.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import { formatDateTime } from '@/utils/datetime'
import { caseBadgeVariant, caseIssueTypeText, caseStatusText } from '@/utils/order-status'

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
