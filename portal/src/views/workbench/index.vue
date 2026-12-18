<!--
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 供应商工作台（Tailwind + 动效体系）：我的资料（资质选填 / 联系方式 / 售卖能力分组表单）+
 * 我的报价（新增即上架 / 改价即时生效 / 暂停恢复 / 延期；BorderBeam 状态卡）
 * （供应商端重新设计 §5.2 / §5.3；自营商品与卡密导入属平台自营特例，不在此工作台）
-->
<template>
  <main class="ui-container min-h-screen py-8">
    <h1 class="mb-5 text-2xl font-bold text-fg">
      供应商工作台
    </h1>

    <div v-if="loadError" class="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
      {{ loadError }}
    </div>

    <template v-if="profile">
      <!-- ===== 状态卡（BorderBeam 强调）===== -->
      <FadeIn>
        <UiCard class="relative overflow-hidden p-5">
          <BorderBeam radius="12px" :duration="6" />
          <div class="flex flex-wrap items-center gap-3">
            <span class="grid size-10 place-items-center rounded-xl bg-primary-soft font-mono-ui text-sm font-bold text-primary">
              {{ profile.code }}
            </span>
            <div>
              <div class="font-bold text-fg">
                {{ profile.shortName }}
              </div>
              <div class="text-xs text-muted">
                {{ statusText(profile.status) }} · 入驻于 {{ formatDate(profile.createTime) }}
              </div>
            </div>
          </div>
        </UiCard>
      </FadeIn>

      <!-- ===== 我的资料 ===== -->
      <FadeIn :delay="0.08">
        <UiCard class="mt-4 p-5">
          <div class="mb-3 flex items-center justify-between">
            <h2 class="m-0 text-base font-bold text-fg">
              我的资料
            </h2>
            <UiButton size="sm" @click="toggleProfileForm">
              {{ profileFormVisible ? '收起' : '编辑资料' }}
            </UiButton>
          </div>
          <div class="grid grid-cols-1 gap-x-6 gap-y-2 text-sm md:grid-cols-2">
            <div><span class="text-muted">联系方式：</span>{{ contactSummary || '未填写' }}</div>
            <div><span class="text-muted">官 key 来源：</span>{{ sourceSummary }}</div>
            <div><span class="text-muted">版本：</span>{{ versionText }} · {{ profile.overseasAvailable ? '可海外' : '仅国内' }}</div>
            <div><span class="text-muted">交付：</span>{{ profile.canSupplyKey ? '现货直供' : '需现充' }} · {{ leadTimeText }}</div>
            <div><span class="text-muted">开票：</span>{{ invoiceText }}</div>
            <div><span class="text-muted">结算：</span>{{ settleText }}</div>
          </div>

          <p v-if="profileNotice" class="mt-3 rounded-lg bg-success/10 px-3 py-2 text-xs text-success">
            {{ profileNotice }}
          </p>
          <p v-if="profileError" class="mt-3 rounded-lg bg-danger/10 px-3 py-2 text-xs text-danger">
            {{ profileError }}
          </p>

          <form v-if="profileFormVisible" class="mt-4 flex flex-col gap-4 border-t border-dashed border-border pt-4" novalidate @submit.prevent="saveProfile">
            <div>
              <h3 class="mb-2 text-[13px] font-semibold text-muted">
                联系方式（至少保留一项，仅平台可见，公开页绝不展示）
              </h3>
              <div class="grid grid-cols-2 gap-2 md:grid-cols-4">
                <UiInput v-model="profileForm.contactWx" placeholder="微信" />
                <UiInput v-model="profileForm.contactPhone" type="tel" placeholder="手机号" />
                <UiInput v-model="profileForm.contactEmail" type="email" placeholder="邮箱" />
                <UiInput v-model="profileForm.contactTg" placeholder="Telegram / 其他 IM" />
              </div>
            </div>
            <div>
              <h3 class="mb-2 text-[13px] font-semibold text-muted">
                主体资质（全部选填，开专票 / 签合同时再补齐）
              </h3>
              <div class="grid grid-cols-2 gap-2 md:grid-cols-4">
                <UiInput v-model="profileForm.subjectType" as="select">
                  <option value="">
                    未选择主体类型
                  </option>
                  <option value="corp">
                    企业
                  </option>
                  <option value="person">
                    个人
                  </option>
                </UiInput>
                <template v-if="profileForm.subjectType === 'corp'">
                  <UiInput v-model="profileForm.corpName" placeholder="企业主体全称" />
                  <UiInput v-model="profileForm.creditCode" placeholder="统一社会信用代码" />
                  <UiInput v-model="profileForm.legalPerson" placeholder="法人" />
                </template>
                <template v-if="profileForm.subjectType === 'person'">
                  <UiInput v-model="profileForm.personName" placeholder="姓名" />
                  <UiInput v-model="profileForm.personIdLast4" placeholder="身份证后四位" />
                </template>
              </div>
            </div>
            <div>
              <h3 class="mb-2 text-[13px] font-semibold text-muted">
                售卖能力（决定大厅筛选维度，请如实填写）
              </h3>
              <div class="grid grid-cols-2 gap-2 md:grid-cols-4">
                <label class="flex items-center gap-2 text-sm text-muted">
                  <input v-model="hasDirect" type="checkbox" class="accent-[var(--ui-primary)]">
                  原厂直采
                </label>
                <label class="flex items-center gap-2 text-sm text-muted">
                  <input v-model="hasCloud" type="checkbox" class="accent-[var(--ui-primary)]">
                  云厂商
                </label>
                <UiInput v-model="cloudVendorsText" placeholder="云厂商清单（逗号分隔）" />
                <UiInput v-model="profileForm.versions" as="select">
                  <option value="cn">
                    国内版
                  </option>
                  <option value="overseas">
                    海外版
                  </option>
                  <option value="both">
                    双版本
                  </option>
                </UiInput>
                <label class="flex items-center gap-2 text-sm text-muted">
                  <input v-model="profileForm.overseasAvailable" type="checkbox" class="accent-[var(--ui-primary)]">
                  海外可用
                </label>
                <label class="flex items-center gap-2 text-sm text-muted">
                  <input v-model="profileForm.canSupplyKey" type="checkbox" class="accent-[var(--ui-primary)]">
                  能直接提供 key（现货）
                </label>
                <UiInput v-model="profileForm.leadTime" as="select">
                  <option value="instant">
                    即时交付
                  </option>
                  <option value="1h">
                    1 小时内
                  </option>
                  <option value="sameday">
                    当日
                  </option>
                  <option value="1_3d">
                    1-3 日
                  </option>
                  <option value="scheduled">
                    需预约
                  </option>
                </UiInput>
                <label class="flex items-center gap-2 text-sm text-muted">
                  <input v-model="profileForm.corpPay" type="checkbox" class="accent-[var(--ui-primary)]">
                  支持对公
                </label>
                <UiInput v-model="profileForm.invoiceType" as="select">
                  <option value="none">
                    不开票
                  </option>
                  <option value="normal">
                    普票
                  </option>
                  <option value="special">
                    专票
                  </option>
                </UiInput>
                <UiInput v-if="profileForm.invoiceType === 'special'" v-model="invoiceRatePermille" type="number" placeholder="专票税率（‰）" />
                <UiInput v-model="profileForm.settleMode" as="select">
                  <option value="cash">
                    现结
                  </option>
                  <option value="prepay">
                    预付
                  </option>
                  <option value="credit">
                    账期
                  </option>
                </UiInput>
                <UiInput v-if="profileForm.settleMode === 'prepay'" v-model="prepayPermille" type="number" placeholder="预付比例（‰）" />
                <UiInput v-if="profileForm.settleMode === 'prepay'" v-model="prepayThresholdYuan" type="number" placeholder="预付金额门槛（元）" />
                <UiInput v-if="profileForm.settleMode === 'credit'" v-model="creditDays" type="number" placeholder="账期天数" />
              </div>
            </div>
            <UiButton variant="primary" type="submit" :loading="profileSaving" class="self-start">
              保存资料（即时生效）
            </UiButton>
          </form>
        </UiCard>
      </FadeIn>

      <!-- ===== 我的报价 ===== -->
      <FadeIn :delay="0.16">
        <UiCard class="mt-4 p-5">
          <div class="mb-3 flex flex-wrap items-center gap-2">
            <h2 class="m-0 text-base font-bold text-fg">
              我的报价
            </h2>
            <div class="flex gap-1.5">
              <button
                v-for="opt in quoteStatusOptions"
                :key="opt.value"
                type="button"
                :class="[
                  'rounded-full px-3 py-1 text-[13px] transition',
                  quoteStatus === opt.value ? 'bg-primary text-primary-fg' : 'border border-border text-muted hover:border-primary/50 hover:text-primary',
                ]"
                @click="switchQuoteStatus(opt.value)"
              >
                {{ opt.label }}
              </button>
            </div>
            <UiButton
              variant="primary"
              size="sm"
              class="ml-auto"
              :disabled="profile.status !== 'active'"
              @click="openQuoteForm"
            >
              新增报价
            </UiButton>
          </div>
          <p v-if="profile.status === 'suspended'" class="mb-3 rounded-lg bg-danger/10 px-3 py-2 text-xs text-danger">
            主体已暂停：报价只读，恢复后才能新增或修改。
          </p>
          <p v-if="quoteNotice" class="mb-3 rounded-lg bg-success/10 px-3 py-2 text-xs text-success">
            {{ quoteNotice }}
          </p>
          <p v-if="quoteError" class="mb-3 rounded-lg bg-danger/10 px-3 py-2 text-xs text-danger">
            {{ quoteError }}
          </p>

          <div class="overflow-x-auto">
            <table class="w-full border-collapse text-sm">
              <thead>
                <tr class="border-b border-border text-left text-xs text-muted">
                  <th class="py-2 pr-3 font-medium">
                    模型
                  </th>
                  <th class="py-2 pr-3 font-medium">
                    来源
                  </th>
                  <th class="py-2 pr-3 font-medium">
                    版本
                  </th>
                  <th class="py-2 pr-3 font-medium">
                    折扣
                  </th>
                  <th class="py-2 pr-3 font-medium">
                    状态
                  </th>
                  <th class="py-2 pr-3 font-medium">
                    有效期至
                  </th>
                  <th class="py-2 font-medium">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="quote in quotes" :key="quote.id" class="border-b border-border/60 transition hover:bg-primary-soft/40">
                  <td class="py-2.5 pr-3">
                    <div class="font-semibold text-fg">
                      {{ quote.modelDisplayName || quote.modelName }}
                    </div>
                    <div class="text-xs text-muted">
                      {{ quote.vendor }}
                    </div>
                  </td>
                  <td class="py-2.5 pr-3 text-muted">
                    {{ sourceText(quote) }}
                  </td>
                  <td class="py-2.5 pr-3 text-muted">
                    {{ quote.region === 'overseas' ? '海外版' : '国内版' }}
                  </td>
                  <td class="py-2.5 pr-3 font-mono-ui font-bold text-primary">
                    {{ discountText(quote.discountPermille) }}
                  </td>
                  <td class="py-2.5 pr-3">
                    <UiBadge :variant="quoteStatusVariant(quote.status)">
                      {{ quoteStatusText(quote.status) }}
                    </UiBadge>
                  </td>
                  <td class="py-2.5 pr-3 text-muted">
                    {{ formatDate(quote.validUntil) }}
                  </td>
                  <td class="flex flex-wrap gap-1.5 py-2.5">
                    <template v-if="quote.status !== 'expired'">
                      <UiButton size="sm" variant="ghost" :disabled="profile.status !== 'active'" @click="openQuoteEdit(quote)">
                        编辑
                      </UiButton>
                      <UiButton
                        v-if="quote.status === 'active'"
                        size="sm"
                        variant="ghost"
                        :disabled="profile.status !== 'active'"
                        @click="doPauseQuote(quote)"
                      >
                        暂停
                      </UiButton>
                      <UiButton
                        v-else
                        size="sm"
                        variant="ghost"
                        :disabled="profile.status !== 'active'"
                        @click="doResumeQuote(quote)"
                      >
                        重新上架
                      </UiButton>
                    </template>
                    <UiButton size="sm" variant="ghost" :disabled="profile.status !== 'active'" @click="doExtendQuote(quote)">
                      延期 30 天
                    </UiButton>
                  </td>
                </tr>
                <tr v-if="quotes.length === 0">
                  <td colspan="7" class="py-8 text-center text-muted">
                    暂无报价，点击「新增报价」上架你的第一条报价
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </UiCard>
      </FadeIn>

      <!-- 新增 / 编辑报价弹层 -->
      <UiDialog :open="quoteFormVisible" :title="quoteEditing ? '编辑报价' : '新增报价'" wide @close="closeQuoteForm">
        <form class="flex flex-col gap-3" novalidate @submit.prevent="saveQuote">
          <template v-if="!quoteEditing">
            <label class="block">
              <span class="mb-1.5 block text-[13px] font-medium text-muted">模型（平台模型库，不允许自由输入）</span>
              <UiInput v-model="quoteForm.modelId" as="select">
                <option value="" disabled>
                  选择模型
                </option>
                <option v-for="model in models" :key="model.id" :value="model.id">
                  {{ model.vendor }} · {{ model.displayName }}
                </option>
              </UiInput>
            </label>
            <div class="grid grid-cols-2 gap-2 md:grid-cols-4">
              <UiInput v-model="quoteForm.sourceType" as="select">
                <option value="direct">
                  原厂直采
                </option>
                <option value="cloud">
                  云厂商
                </option>
              </UiInput>
              <UiInput v-if="quoteForm.sourceType === 'cloud'" v-model="quoteForm.cloudVendor" placeholder="云厂商名（如 azure）" />
              <UiInput v-model="quoteForm.region" as="select">
                <option value="cn">
                  国内版
                </option>
                <option value="overseas">
                  海外版
                </option>
              </UiInput>
              <UiInput v-model="quoteForm.validDays" type="number" placeholder="有效期（天，默认 30）" />
            </div>
            <label class="flex items-center gap-2 text-sm text-muted">
              <input v-model="quoteForm.taxIncluded" type="checkbox" class="accent-[var(--ui-primary)]">
              含税报价
            </label>
          </template>
          <label class="block">
            <span class="mb-1.5 block text-[13px] font-medium text-muted">折扣（按折填写，如 3.5 折填 3.5；范围 0.1 - 10）</span>
            <UiInput
              v-model="quoteDiscountInput"
              type="number"
              step="0.05"
              min="0.1"
              max="10"
            />
            <span class="mt-1 block text-xs text-muted">折合 {{ ((quoteDiscountInput || 0) * 10).toFixed(1) }}% 原价（千分比 {{ Math.round((quoteDiscountInput || 0) * 100) }}）</span>
          </label>
          <UiInput v-model="quoteForm.publicNote" maxlength="255" placeholder="买家可见备注（选填，如「限国内调用」「需企业实名」）" />
          <p v-if="quoteFormError" class="rounded-lg bg-danger/10 px-3 py-2 text-xs text-danger">
            {{ quoteFormError }}
          </p>
          <div class="flex justify-end gap-2">
            <UiButton @click="closeQuoteForm">
              取消
            </UiButton>
            <UiButton variant="primary" type="submit" :loading="quoteSaving">
              {{ quoteSaving ? '提交中…' : quoteEditing ? '保存（即时生效）' : '提交并上架' }}
            </UiButton>
          </div>
        </form>
      </UiDialog>
    </template>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'

import { resolveErrorMessage } from '@/api/http'
import {
  type QuoteCreatePayload,
  type QuoteSelfVo,
  type QuoteUpdatePayload,
  type SupplierProfileUpdatePayload,
  type SupplierProfileVo,
  createQuote,
  extendQuote,
  getQuotePage,
  getSupplierProfile,
  listSelectableModels,
  pauseQuote,
  resumeQuote,
  type ModelOption,
  updateQuote,
  updateSupplierProfile,
} from '@/api/supply'
import { BorderBeam, FadeIn } from '@/components/effects'
import { toast } from '@/components/ui/toast'
import UiBadge from '@/components/ui/UiBadge.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import UiDialog from '@/components/ui/UiDialog.vue'
import UiInput from '@/components/ui/UiInput.vue'

defineOptions({ name: 'Workbench' })

// ===== 资料区 =====
const profile = ref<SupplierProfileVo | null>(null)
const loadError = ref('')
const profileFormVisible = ref(false)
const profileSaving = ref(false)
const profileNotice = ref('')
const profileError = ref('')

const profileForm = reactive<SupplierProfileUpdatePayload>({})
const cloudVendorsText = ref('')
const invoiceRatePermille = ref<number>()
const prepayPermille = ref<number>()
const prepayThresholdYuan = ref<number>()
const creditDays = ref<number>()
const hasDirect = ref(false)
const hasCloud = ref(false)

const quoteStatusOptions = [
  { value: '', label: '全部' },
  { value: 'active', label: '在售' },
  { value: 'paused', label: '暂停' },
  { value: 'expired', label: '已过期' },
]
const quotes = ref<QuoteSelfVo[]>([])
const quoteStatus = ref('')
const quoteNotice = ref('')
const quoteError = ref('')
const models = ref<ModelOption[]>([])

const quoteFormVisible = ref(false)
const quoteEditing = ref<QuoteSelfVo | null>(null)
const quoteSaving = ref(false)
const quoteFormError = ref('')
const quoteDiscountInput = ref<number>(3.5)
const quoteForm = reactive<QuoteCreatePayload & QuoteUpdatePayload>({
  modelId: '',
  sourceType: 'direct',
  cloudVendor: '',
  region: 'cn',
  discountPermille: 350,
  taxIncluded: false,
  validDays: 30,
  publicNote: '',
})

const contactSummary = computed(() => {
  if (!profile.value) return ''
  return [profile.value.contactPhone, profile.value.contactEmail, profile.value.contactWx, profile.value.contactTg]
    .filter(Boolean).join(' / ')
})
const sourceSummary = computed(() => {
  if (!profile.value) return ''
  const parts: string[] = []
  if (profile.value.keySourceTypes.includes('direct')) parts.push('原厂直采')
  if (profile.value.keySourceTypes.includes('cloud')) {
    parts.push(profile.value.cloudVendors.length > 0 ? `云厂商（${profile.value.cloudVendors.join('、')}）` : '云厂商')
  }
  return parts.join(' + ') || '未填写'
})
const versionText = computed(() => ({ cn: '国内版', overseas: '海外版', both: '双版本' })[profile.value?.versions ?? 'both'] ?? '—')
const leadTimeText = computed(() => ({ instant: '即时', '1h': '1 小时内', sameday: '当日', '1_3d': '1-3 日', scheduled: '需预约' })[profile.value?.leadTime ?? 'instant'] ?? '—')
const invoiceText = computed(() => ({ none: '不开票', normal: '普票', special: '专票' })[profile.value?.invoiceType ?? 'none'] ?? '—')
const settleText = computed(() => {
  const p = profile.value
  if (!p) return '—'
  if (p.settleMode === 'prepay') return `预付 ${((p.prepayPermille ?? 0) / 10).toFixed(1)}%（门槛 ¥${((p.prepayThresholdCents ?? 0) / 100).toFixed(0)}）`
  if (p.settleMode === 'credit') return `账期 ${p.creditDays ?? 0} 天`
  return '现结'
})

function statusText(value: string): string {
  return { active: '在售', suspended: '已暂停', blacklisted: '已拉黑' }[value] ?? value
}
function quoteStatusText(value: string): string {
  return { active: '在售', paused: '暂停', expired: '已过期' }[value] ?? value
}
function quoteStatusVariant(value: string): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  const map: Record<string, 'success' | 'warning' | 'danger' | 'info' | 'neutral'> = { active: 'success', paused: 'warning', expired: 'danger' }
  return map[value] ?? 'neutral'
}
function sourceText(quote: QuoteSelfVo): string {
  return quote.sourceType === 'cloud' ? `云厂商 · ${quote.cloudVendor}` : '原厂直采'
}
function discountText(permille: number): string {
  return `${(permille / 100).toFixed(1)} 折`
}
function formatDate(value: string | Date): string {
  return new Date(value).toLocaleDateString('zh-CN')
}

/** 展开 / 收起编辑（展开时回填表单：jsonb 数组与分→元换算） */
function toggleProfileForm(): void {
  if (!profile.value) return
  Object.assign(profileForm, {
    shortName: profile.value.shortName,
    subjectType: profile.value.subjectType,
    corpName: profile.value.corpName,
    creditCode: profile.value.creditCode,
    licenseUrl: profile.value.licenseUrl,
    legalPerson: profile.value.legalPerson,
    corpRegion: profile.value.corpRegion,
    personName: profile.value.personName,
    personIdLast4: profile.value.personIdLast4,
    licenseExpiresAt: profile.value.licenseExpiresAt,
    contactWx: profile.value.contactWx,
    contactPhone: profile.value.contactPhone,
    contactEmail: profile.value.contactEmail,
    contactTg: profile.value.contactTg,
    contactBackup: profile.value.contactBackup,
    versions: profile.value.versions,
    overseasAvailable: profile.value.overseasAvailable,
    canSupplyKey: profile.value.canSupplyKey,
    leadTime: profile.value.leadTime,
    corpPay: profile.value.corpPay,
    invoiceType: profile.value.invoiceType,
    settleMode: profile.value.settleMode,
  })
  hasDirect.value = profile.value.keySourceTypes.includes('direct')
  hasCloud.value = profile.value.keySourceTypes.includes('cloud')
  cloudVendorsText.value = profile.value.cloudVendors.join(',')
  invoiceRatePermille.value = profile.value.invoiceRatePermille ?? undefined
  prepayPermille.value = profile.value.prepayPermille ?? undefined
  prepayThresholdYuan.value = profile.value.prepayThresholdCents ? profile.value.prepayThresholdCents / 100 : undefined
  creditDays.value = profile.value.creditDays ?? undefined
  profileNotice.value = ''
  profileError.value = ''
  profileFormVisible.value = !profileFormVisible.value
}

async function saveProfile() {
  if (!profile.value) return
  profileError.value = ''
  profileNotice.value = ''
  profileSaving.value = true
  try {
    const keySourceTypes = [hasDirect.value ? 'direct' : '', hasCloud.value ? 'cloud' : ''].filter(Boolean)
    const payload: SupplierProfileUpdatePayload = {
      ...profileForm,
      keySourceTypes,
      cloudVendors: cloudVendorsText.value.split(/[,，]/).map(v => v.trim()).filter(Boolean),
      invoiceRatePermille: invoiceRatePermille.value ?? undefined,
      prepayPermille: prepayPermille.value ?? undefined,
      prepayThresholdCents: prepayThresholdYuan.value !== undefined && prepayThresholdYuan.value !== null
        ? Math.round(prepayThresholdYuan.value * 100)
        : undefined,
      creditDays: creditDays.value ?? undefined,
    }
    profile.value = await updateSupplierProfile(payload)
    profileNotice.value = ''
    toast.success('资料已保存（即时生效）')
    profileFormVisible.value = false
  } catch (error) {
    profileError.value = resolveErrorMessage(error, '资料保存失败，请稍后重试')
  } finally {
    profileSaving.value = false
  }
}

// ===== 报价区 =====
async function reload() {
  loadError.value = ''
  try {
    profile.value = await getSupplierProfile()
    await loadQuotes()
    models.value = await listSelectableModels()
  } catch (error) {
    loadError.value = resolveErrorMessage(error, '供应商资料加载失败，请稍后重试')
  }
}

async function loadQuotes() {
  quoteError.value = ''
  try {
    const page = await getQuotePage({ pageNo: 1, pageSize: 50, status: quoteStatus.value || undefined })
    quotes.value = page.list
  } catch (error) {
    quoteError.value = resolveErrorMessage(error, '报价加载失败，请稍后重试')
  }
}

function switchQuoteStatus(value: string) {
  quoteStatus.value = value
  void loadQuotes()
}

function openQuoteForm() {
  quoteEditing.value = null
  Object.assign(quoteForm, { modelId: '', sourceType: 'direct', cloudVendor: '', region: 'cn', discountPermille: 350, taxIncluded: false, validDays: 30, publicNote: '' })
  quoteDiscountInput.value = 3.5
  quoteFormError.value = ''
  quoteFormVisible.value = true
}

function openQuoteEdit(quote: QuoteSelfVo) {
  quoteEditing.value = quote
  Object.assign(quoteForm, { publicNote: quote.publicNote, taxIncluded: quote.taxIncluded, discountPermille: quote.discountPermille })
  quoteDiscountInput.value = quote.discountPermille / 100
  quoteFormError.value = ''
  quoteFormVisible.value = true
}

function closeQuoteForm() {
  quoteFormVisible.value = false
  quoteEditing.value = null
}

async function saveQuote() {
  quoteFormError.value = ''
  // 折 → 千分比换算（0.35 → 350；边界由服务端复核）
  const permille = Math.round((quoteDiscountInput.value || 0) * 100)
  if (permille < 1 || permille > 1000) {
    quoteFormError.value = '折扣须在 0.1 折至原价之间'
    return
  }
  if (!quoteEditing.value && !quoteForm.modelId) {
    quoteFormError.value = '请选择模型'
    return
  }
  quoteSaving.value = true
  try {
    if (quoteEditing.value) {
      const payload: QuoteUpdatePayload = { discountPermille: permille, taxIncluded: quoteForm.taxIncluded, publicNote: quoteForm.publicNote }
      await updateQuote(quoteEditing.value.id, payload)
      quoteNotice.value = ''
      toast.success('报价已更新（改价即时生效）')
    } else {
      const payload: QuoteCreatePayload = {
        modelId: quoteForm.modelId,
        sourceType: quoteForm.sourceType,
        cloudVendor: quoteForm.cloudVendor,
        region: quoteForm.region,
        discountPermille: permille,
        taxIncluded: quoteForm.taxIncluded,
        validDays: quoteForm.validDays,
        publicNote: quoteForm.publicNote,
      }
      await createQuote(payload)
      quoteNotice.value = ''
      toast.success('报价已上架大厅')
    }
    closeQuoteForm()
    await loadQuotes()
  } catch (error) {
    quoteFormError.value = resolveErrorMessage(error, '报价保存失败，请稍后重试')
  } finally {
    quoteSaving.value = false
  }
}

async function doPauseQuote(quote: QuoteSelfVo) {
  quoteError.value = ''
  try {
    await pauseQuote(quote.id)
    toast.success('报价已暂停（大厅即时下架）')
    await loadQuotes()
  } catch (error) {
    quoteError.value = resolveErrorMessage(error, '操作失败，请稍后重试')
  }
}

async function doResumeQuote(quote: QuoteSelfVo) {
  quoteError.value = ''
  try {
    await resumeQuote(quote.id)
    toast.success('报价已重新上架')
    await loadQuotes()
  } catch (error) {
    quoteError.value = resolveErrorMessage(error, '操作失败：有效期过期的报价请先延期')
  }
}

async function doExtendQuote(quote: QuoteSelfVo) {
  quoteError.value = ''
  try {
    await extendQuote(quote.id, 30)
    toast.success('有效期已延长 30 天')
    await loadQuotes()
  } catch (error) {
    quoteError.value = resolveErrorMessage(error, '操作失败，请稍后重试')
  }
}

onMounted(() => {
  void reload()
})
</script>
