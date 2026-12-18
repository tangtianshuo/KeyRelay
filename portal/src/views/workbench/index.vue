<!--
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 供应商工作台（v2 报价分发模式）：我的资料（资质选填 / 联系方式 / 售卖能力）+ 我的报价
 * （新增即上架 / 改价即时生效 / 暂停恢复 / 延期——供应商端重新设计 §5.2 / §5.3）。
 * 注册即开通无审核；自营商品与卡密导入属平台自营特例，不在此工作台（API 层保留）
-->
<template>
  <main class="portal-main">
    <div class="portal-container">
      <h1 class="portal-page-title">
        供应商工作台
      </h1>

      <div v-if="loadError" class="portal-card">
        <p class="portal-alert portal-alert-danger">
          {{ loadError }}
        </p>
        <button class="portal-button" type="button" @click="reload">
          重新加载
        </button>
      </div>

      <template v-else-if="profile">
        <!-- ===== 资料卡：编号 / 简称 / 状态徽章 + 分组编辑 ===== -->
        <section class="portal-card">
          <div class="workbench-section-head">
            <h2 class="portal-card-title">
              我的供应商资料
            </h2>
            <span class="workbench-code">{{ profile.code }}</span>
            <span class="workbench-badge" :class="`workbench-badge-${profile.status}`">
              {{ statusText(profile.status) }}
            </span>
          </div>

          <dl class="workbench-profile-grid">
            <div class="workbench-profile-item">
              <dt>公开简称</dt>
              <dd>{{ profile.shortName }}</dd>
            </div>
            <div class="workbench-profile-item">
              <dt>联系方式</dt>
              <dd>{{ contactSummary || '未填写' }}</dd>
            </div>
            <div class="workbench-profile-item">
              <dt>官 key 来源</dt>
              <dd>{{ sourceSummary }}</dd>
            </div>
            <div class="workbench-profile-item">
              <dt>版本 / 海外可用</dt>
              <dd>{{ versionText }} · {{ profile.overseasAvailable ? '可海外' : '仅国内' }}</dd>
            </div>
            <div class="workbench-profile-item">
              <dt>交付</dt>
              <dd>{{ profile.canSupplyKey ? '现货直供' : '需现充' }} · {{ leadTimeText }}</dd>
            </div>
            <div class="workbench-profile-item">
              <dt>开票 / 对公</dt>
              <dd>{{ invoiceText }} · {{ profile.corpPay ? '支持对公' : '不支持对公' }}</dd>
            </div>
            <div class="workbench-profile-item">
              <dt>结算</dt>
              <dd>{{ settleText }}</dd>
            </div>
          </dl>

          <button class="portal-button" type="button" @click="openProfileForm">
            {{ profileFormVisible ? '收起编辑' : '编辑资料' }}
          </button>
          <p v-if="profileNotice" class="portal-alert portal-alert-success">
            {{ profileNotice }}
          </p>
          <p v-if="profileError" class="portal-alert portal-alert-danger">
            {{ profileError }}
          </p>

          <form v-if="profileFormVisible" class="workbench-form" novalidate @submit.prevent="saveProfile">
            <h3 class="workbench-form-title">
              联系方式（至少保留一项，仅平台可见，公开页绝不展示）
            </h3>
            <div class="workbench-form-grid">
              <label class="portal-field">
                <span class="portal-field-label">微信</span>
                <input v-model.trim="profileForm.contactWx" class="portal-input" type="text" maxlength="64">
              </label>
              <label class="portal-field">
                <span class="portal-field-label">手机号</span>
                <input v-model.trim="profileForm.contactPhone" class="portal-input" type="tel" maxlength="32">
              </label>
              <label class="portal-field">
                <span class="portal-field-label">邮箱</span>
                <input v-model.trim="profileForm.contactEmail" class="portal-input" type="email" maxlength="128">
              </label>
              <label class="portal-field">
                <span class="portal-field-label">Telegram / 其他 IM</span>
                <input v-model.trim="profileForm.contactTg" class="portal-input" type="text" maxlength="64">
              </label>
            </div>

            <h3 class="workbench-form-title">
              主体资质（全部选填，开专票 / 签合同时再补齐）
            </h3>
            <div class="workbench-form-grid">
              <label class="portal-field">
                <span class="portal-field-label">主体类型</span>
                <select v-model="profileForm.subjectType" class="portal-input">
                  <option value="">
                    未填写
                  </option>
                  <option value="corp">
                    企业
                  </option>
                  <option value="person">
                    个人
                  </option>
                </select>
              </label>
              <template v-if="profileForm.subjectType === 'corp'">
                <label class="portal-field">
                  <span class="portal-field-label">企业主体全称</span>
                  <input v-model.trim="profileForm.corpName" class="portal-input" type="text" maxlength="128">
                </label>
                <label class="portal-field">
                  <span class="portal-field-label">统一社会信用代码</span>
                  <input v-model.trim="profileForm.creditCode" class="portal-input" type="text" maxlength="64">
                </label>
                <label class="portal-field">
                  <span class="portal-field-label">法人</span>
                  <input v-model.trim="profileForm.legalPerson" class="portal-input" type="text" maxlength="64">
                </label>
              </template>
              <template v-if="profileForm.subjectType === 'person'">
                <label class="portal-field">
                  <span class="portal-field-label">姓名</span>
                  <input v-model.trim="profileForm.personName" class="portal-input" type="text" maxlength="64">
                </label>
                <label class="portal-field">
                  <span class="portal-field-label">身份证后四位</span>
                  <input v-model.trim="profileForm.personIdLast4" class="portal-input" type="text" maxlength="4">
                </label>
              </template>
            </div>

            <h3 class="workbench-form-title">
              售卖能力（决定大厅筛选维度，请如实填写）
            </h3>
            <div class="workbench-form-grid">
              <label class="portal-field">
                <span class="portal-field-label">官 key 来源（多选）</span>
                <select v-model="profileForm.keySourceTypes" class="portal-input" multiple>
                  <option value="direct">
                    原厂直采
                  </option>
                  <option value="cloud">
                    云厂商
                  </option>
                </select>
              </label>
              <label class="portal-field">
                <span class="portal-field-label">版本</span>
                <select v-model="profileForm.versions" class="portal-input">
                  <option value="cn">
                    国内版
                  </option>
                  <option value="overseas">
                    海外版
                  </option>
                  <option value="both">
                    双版本
                  </option>
                </select>
              </label>
              <label class="portal-field">
                <span class="portal-field-label">云厂商清单（逗号分隔，如 azure,aliyun）</span>
                <input v-model.trim="cloudVendorsText" class="portal-input" type="text">
              </label>
              <label class="portal-field portal-field-check">
                <input v-model="profileForm.overseasAvailable" type="checkbox">
                <span>海外可用</span>
              </label>
              <label class="portal-field portal-field-check">
                <input v-model="profileForm.canSupplyKey" type="checkbox">
                <span>能直接提供 key（现货）</span>
              </label>
              <label class="portal-field">
                <span class="portal-field-label">交付时效</span>
                <select v-model="profileForm.leadTime" class="portal-input">
                  <option value="instant">
                    即时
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
                </select>
              </label>
              <label class="portal-field portal-field-check">
                <input v-model="profileForm.corpPay" type="checkbox">
                <span>支持对公</span>
              </label>
              <label class="portal-field">
                <span class="portal-field-label">开票</span>
                <select v-model="profileForm.invoiceType" class="portal-input">
                  <option value="none">
                    不开票
                  </option>
                  <option value="normal">
                    普票
                  </option>
                  <option value="special">
                    专票
                  </option>
                </select>
              </label>
              <label v-if="profileForm.invoiceType === 'special'" class="portal-field">
                <span class="portal-field-label">专票税率（‰）</span>
                <input
                  v-model.number="profileForm.invoiceRatePermille"
                  class="portal-input"
                  type="number"
                  min="0"
                  max="1000"
                >
              </label>
              <label class="portal-field">
                <span class="portal-field-label">结算方式</span>
                <select v-model="profileForm.settleMode" class="portal-input">
                  <option value="cash">
                    现结
                  </option>
                  <option value="prepay">
                    预付
                  </option>
                  <option value="credit">
                    账期
                  </option>
                </select>
              </label>
              <template v-if="profileForm.settleMode === 'prepay'">
                <label class="portal-field">
                  <span class="portal-field-label">预付比例（‰）</span>
                  <input
                    v-model.number="profileForm.prepayPermille"
                    class="portal-input"
                    type="number"
                    min="1"
                    max="1000"
                  >
                </label>
                <label class="portal-field">
                  <span class="portal-field-label">预付金额门槛（元，按原价计）</span>
                  <input v-model.number="prepayThresholdYuan" class="portal-input" type="number" min="1">
                </label>
              </template>
              <label v-if="profileForm.settleMode === 'credit'" class="portal-field">
                <span class="portal-field-label">账期天数</span>
                <input v-model.number="profileForm.creditDays" class="portal-input" type="number" min="1">
              </label>
            </div>

            <button class="portal-button portal-button-primary" type="submit" :disabled="profileSaving">
              {{ profileSaving ? '保存中…' : '保存资料' }}
            </button>
          </form>
        </section>

        <!-- ===== 报价卡：新增即上架 / 改价即时生效 / 暂停恢复 / 延期 ===== -->
        <section class="portal-card">
          <div class="workbench-section-head">
            <h2 class="portal-card-title">
              我的报价
            </h2>
            <div class="workbench-filter">
              <button
                v-for="opt in quoteStatusOptions"
                :key="opt.value"
                class="workbench-filter-item"
                :class="{ 'workbench-filter-active': quoteStatus === opt.value }"
                type="button"
                @click="switchQuoteStatus(opt.value)"
              >
                {{ opt.label }}
              </button>
            </div>
            <button class="portal-button portal-button-primary" type="button" :disabled="profile.status !== 'active'" @click="openQuoteForm">
              新增报价
            </button>
          </div>
          <p v-if="profile.status === 'suspended'" class="portal-alert portal-alert-danger">
            主体已暂停：报价只读，恢复后才能新增或修改。
          </p>
          <p v-if="quoteNotice" class="portal-alert portal-alert-success">
            {{ quoteNotice }}
          </p>
          <p v-if="quoteError" class="portal-alert portal-alert-danger">
            {{ quoteError }}
          </p>

          <div class="portal-table-scroll">
            <table class="portal-table">
              <thead>
                <tr>
                  <th>模型</th>
                  <th>来源</th>
                  <th>版本</th>
                  <th>折扣</th>
                  <th>含税</th>
                  <th>状态</th>
                  <th>有效期至</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="quote in quotes" :key="quote.id">
                  <td>
                    <div class="workbench-model-name">
                      {{ quote.modelDisplayName || quote.modelName }}
                    </div>
                    <div class="workbench-model-vendor">
                      {{ quote.vendor }}
                    </div>
                  </td>
                  <td>{{ sourceText(quote) }}</td>
                  <td>{{ quote.region === 'overseas' ? '海外版' : '国内版' }}</td>
                  <td class="workbench-discount">
                    {{ discountText(quote.discountPermille) }}
                  </td>
                  <td>{{ quote.taxIncluded ? '含税' : '不含税' }}</td>
                  <td>
                    <span class="workbench-badge" :class="`workbench-badge-quote-${quote.status}`">
                      {{ quoteStatusText(quote.status) }}
                    </span>
                  </td>
                  <td>{{ formatDate(quote.validUntil) }}</td>
                  <td class="workbench-actions">
                    <template v-if="quote.status !== 'expired'">
                      <button class="portal-inline-button" type="button" :disabled="profile.status !== 'active'" @click="openQuoteEdit(quote)">
                        编辑
                      </button>
                      <button
                        v-if="quote.status === 'active'"
                        class="portal-inline-button"
                        type="button"
                        :disabled="profile.status !== 'active'"
                        @click="doPauseQuote(quote)"
                      >
                        暂停
                      </button>
                      <button
                        v-else
                        class="portal-inline-button"
                        type="button"
                        :disabled="profile.status !== 'active'"
                        @click="doResumeQuote(quote)"
                      >
                        重新上架
                      </button>
                    </template>
                    <button class="portal-inline-button" type="button" :disabled="profile.status !== 'active'" @click="doExtendQuote(quote)">
                      延期 30 天
                    </button>
                  </td>
                </tr>
                <tr v-if="quotes.length === 0">
                  <td colspan="8" class="portal-table-empty">
                    暂无报价，点击「新增报价」上架你的第一 条报价
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </template>

      <!-- ===== 新增 / 编辑报价弹层 ===== -->
      <div v-if="quoteFormVisible" class="portal-dialog-mask" @click.self="closeQuoteForm">
        <div class="portal-dialog portal-dialog-wide" role="dialog" aria-modal="true">
          <h3 class="portal-dialog-title">
            {{ quoteEditing ? '编辑报价' : '新增报价' }}
          </h3>
          <form class="workbench-form" novalidate @submit.prevent="saveQuote">
            <template v-if="!quoteEditing">
              <label class="portal-field">
                <span class="portal-field-label">模型（平台模型库，不允许自由输入）</span>
                <select v-model="quoteForm.modelId" class="portal-input" required>
                  <option value="" disabled>
                    选择模型
                  </option>
                  <option v-for="model in models" :key="model.id" :value="model.id">
                    {{ model.vendor }} · {{ model.displayName }}
                  </option>
                </select>
              </label>
              <div class="workbench-form-grid">
                <label class="portal-field">
                  <span class="portal-field-label">来源类型</span>
                  <select v-model="quoteForm.sourceType" class="portal-input">
                    <option value="direct">
                      原厂直采
                    </option>
                    <option value="cloud">
                      云厂商
                    </option>
                  </select>
                </label>
                <label v-if="quoteForm.sourceType === 'cloud'" class="portal-field">
                  <span class="portal-field-label">云厂商名（如 azure / aliyun）</span>
                  <input v-model.trim="quoteForm.cloudVendor" class="portal-input" type="text" maxlength="32">
                </label>
                <label class="portal-field">
                  <span class="portal-field-label">版本</span>
                  <select v-model="quoteForm.region" class="portal-input">
                    <option value="cn">
                      国内版
                    </option>
                    <option value="overseas">
                      海外版
                    </option>
                  </select>
                </label>
                <label class="portal-field">
                  <span class="portal-field-label">报价有效期（天，默认 30）</span>
                  <input
                    v-model.number="quoteForm.validDays"
                    class="portal-input"
                    type="number"
                    min="1"
                    max="365"
                  >
                </label>
              </div>
              <label class="portal-field portal-field-check">
                <input v-model="quoteForm.taxIncluded" type="checkbox">
                <span>含税报价</span>
              </label>
            </template>

            <label class="portal-field">
              <span class="portal-field-label">折扣（按折填写，如 3.5 折填 3.5；范围 0.1 - 10）</span>
              <input
                v-model.number="quoteDiscountInput"
                class="portal-input"
                type="number"
                step="0.05"
                min="0.1"
                max="10"
              >
              <span class="workbench-field-hint">{{ discountPreview }}</span>
            </label>

            <label v-if="quoteEditing || quoteFormVisible" class="portal-field">
              <span class="portal-field-label">买家可见备注（选填，如「限国内调用」「需企业实名」）</span>
              <input v-model.trim="quoteForm.publicNote" class="portal-input" type="text" maxlength="255">
            </label>

            <p v-if="quoteFormError" class="portal-alert portal-alert-danger">
              {{ quoteFormError }}
            </p>
            <div class="portal-dialog-actions">
              <button class="portal-button" type="button" @click="closeQuoteForm">
                取消
              </button>
              <button class="portal-button portal-button-primary" type="submit" :disabled="quoteSaving">
                {{ quoteSaving ? '提交中…' : quoteEditing ? '保存（即时生效）' : '提交并上架' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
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
const prepayThresholdYuan = ref<number>()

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
const discountPreview = computed(() => `折合 ${((quoteDiscountInput.value || 0) * 10).toFixed(1)}% 原价（千分比 ${Math.round((quoteDiscountInput.value || 0) * 100)}）`)

function statusText(status: string): string {
  return { active: '在售', suspended: '已暂停', blacklisted: '已拉黑' }[status] ?? status
}
function quoteStatusText(status: string): string {
  return { active: '在售', paused: '暂停', expired: '已过期' }[status] ?? status
}
function sourceText(quote: QuoteSelfVo): string {
  return quote.sourceType === 'cloud' ? `云厂商 · ${quote.cloudVendor}` : '原厂直采'
}
function discountText(permille: number): string {
  return `${(permille / 100).toFixed(1)} 折`
}
function formatDate(value: string): string {
  return new Date(value).toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' })
}

/** 资料回填表单（编辑打开时从 profile 拷贝；jsonb 数组与分→元换算） */
function openProfileForm(): void {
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
    keySourceTypes: [...profile.value.keySourceTypes],
    versions: profile.value.versions,
    overseasAvailable: profile.value.overseasAvailable,
    canSupplyKey: profile.value.canSupplyKey,
    leadTime: profile.value.leadTime,
    corpPay: profile.value.corpPay,
    invoiceType: profile.value.invoiceType,
    invoiceRatePermille: profile.value.invoiceRatePermille ?? undefined,
    settleMode: profile.value.settleMode,
    prepayPermille: profile.value.prepayPermille ?? undefined,
    prepayThresholdCents: profile.value.prepayThresholdCents ?? undefined,
    creditDays: profile.value.creditDays ?? undefined,
    minMonthlyCents: profile.value.minMonthlyCents ?? undefined,
  })
  cloudVendorsText.value = profile.value.cloudVendors.join(',')
  prepayThresholdYuan.value = profile.value.prepayThresholdCents ? profile.value.prepayThresholdCents / 100 : undefined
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
    const payload: SupplierProfileUpdatePayload = {
      ...profileForm,
      cloudVendors: cloudVendorsText.value.split(/[,，]/).map(v => v.trim()).filter(Boolean),
      prepayThresholdCents: prepayThresholdYuan.value !== undefined && prepayThresholdYuan.value !== null
        ? Math.round(prepayThresholdYuan.value * 100)
        : undefined,
    }
    profile.value = await updateSupplierProfile(payload)
    profileNotice.value = '资料已保存（即时生效）'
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

function switchQuoteStatus(status: string) {
  quoteStatus.value = status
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
      quoteNotice.value = '报价已更新（改价即时生效）'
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
      quoteNotice.value = '报价已上架大厅'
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
  quoteNotice.value = ''
  try {
    await pauseQuote(quote.id)
    quoteNotice.value = '报价已暂停（大厅即时下架）'
    await loadQuotes()
  } catch (error) {
    quoteError.value = resolveErrorMessage(error, '操作失败，请稍后重试')
  }
}

async function doResumeQuote(quote: QuoteSelfVo) {
  quoteError.value = ''
  quoteNotice.value = ''
  try {
    await resumeQuote(quote.id)
    quoteNotice.value = '报价已重新上架'
    await loadQuotes()
  } catch (error) {
    quoteError.value = resolveErrorMessage(error, '操作失败：有效期过期的报价请先延期')
  }
}

async function doExtendQuote(quote: QuoteSelfVo) {
  quoteError.value = ''
  quoteNotice.value = ''
  try {
    await extendQuote(quote.id, 30)
    quoteNotice.value = '有效期已延长 30 天'
    await loadQuotes()
  } catch (error) {
    quoteError.value = resolveErrorMessage(error, '操作失败，请稍后重试')
  }
}

onMounted(() => {
  void reload()
})
</script>

<style scoped>
.workbench-section-head {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}

.workbench-code {
  font-family: var(--portal-mono, monospace);
  color: var(--portal-text-secondary, #666);
}

.workbench-badge {
  display: inline-block;
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 12px;
  line-height: 18px;
}

.workbench-badge-active {
  background: var(--portal-success-bg, #e6f7ee);
  color: var(--portal-success, #0a7d43);
}

.workbench-badge-suspended,
.workbench-badge-paused {
  background: var(--portal-warning-bg, #fff4e0);
  color: var(--portal-warning, #b26b00);
}

.workbench-badge-blacklisted,
.workbench-badge-expired {
  background: var(--portal-danger-bg, #fdeaea);
  color: var(--portal-danger, #b3261e);
}

.workbench-profile-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 8px 24px;
  margin: 0 0 16px;
}

.workbench-profile-item dt {
  font-size: 12px;
  color: var(--portal-text-secondary, #666);
}

.workbench-profile-item dd {
  margin: 2px 0 0;
  font-size: 14px;
}

.workbench-filter {
  display: flex;
  gap: 4px;
}

.workbench-filter-item {
  border: 1px solid var(--portal-border, #ddd);
  background: transparent;
  border-radius: 999px;
  padding: 3px 12px;
  font-size: 13px;
  cursor: pointer;
}

.workbench-filter-active {
  background: var(--portal-primary, #2563eb);
  color: #fff;
  border-color: var(--portal-primary, #2563eb);
}

.workbench-form {
  border-top: 1px dashed var(--portal-border, #ddd);
  margin-top: 12px;
  padding-top: 12px;
}

.workbench-form-title {
  font-size: 14px;
  margin: 12px 0 8px;
  color: var(--portal-text-secondary, #444);
}

.workbench-form-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 10px 16px;
}

.portal-field-check {
  display: flex;
  align-items: center;
  gap: 8px;
}

.workbench-model-name {
  font-weight: 600;
}

.workbench-model-vendor {
  font-size: 12px;
  color: var(--portal-text-secondary, #888);
}

.workbench-discount {
  font-family: var(--portal-mono, monospace);
  font-weight: 700;
}

.workbench-actions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.workbench-field-hint {
  display: block;
  font-size: 12px;
  color: var(--portal-text-secondary, #888);
  margin-top: 4px;
}
</style>
