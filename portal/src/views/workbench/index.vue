<!--
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 供应商工作台：入驻申请 / 审核状态展示 + 商品列表与状态流转 + 卡密批次导入与查看
 * （单页分区，C 端简洁优先——商城核心设计 §3.3；页面登录受限，路由守卫把关）
-->
<template>
  <div class="portal-page">
    <PortalHeader />

    <main class="portal-main portal-container">
      <h1 class="portal-page-title">
        供应商工作台
      </h1>

      <div v-if="supplierLoading" class="portal-empty">
        <p class="portal-empty-text">
          加载中…
        </p>
      </div>

      <div v-else-if="supplierError" class="portal-card">
        <p class="portal-alert portal-alert-danger">
          {{ supplierError }}
        </p>
        <button class="portal-button portal-button-secondary" type="button" @click="initWorkspace">
          重新加载
        </button>
      </div>

      <template v-else-if="supplier">
        <!-- ===== 入驻区：未入驻 / 审核中 / 驳回停用 ===== -->
        <section v-if="supplier.status !== 'approved'" class="portal-card">
          <h2 class="portal-section-title">
            {{ supplier.status === 'none' ? '入驻申请' : '我的供应商主体' }}
          </h2>
          <p class="portal-muted">
            当前状态：{{ supplierStatusText(supplier.status) }}
            <template v-if="supplier.displayName">
              · 展示名：{{ supplier.displayName }}
            </template>
          </p>

          <div v-if="supplier.status === 'pending'" class="portal-alert portal-alert-info">
            入驻申请审核中，运营审核通过后即可开始上架商品，请耐心等待。
          </div>

          <div
            v-else-if="supplier.status === 'rejected' || supplier.status === 'disabled'"
            class="portal-alert portal-alert-danger"
          >
            {{ supplier.status === 'rejected' ? '入驻申请已被驳回' : '供应商主体已停用' }}
            <template v-if="supplier.rejectReason">
              ：{{ supplier.rejectReason }}
            </template>
            ，可修改资料后重新申请。
          </div>

          <form v-if="supplier.status !== 'pending'" class="portal-apply-form" novalidate @submit.prevent="handleApply">
            <div class="portal-field">
              <label class="portal-field-label" for="apply-display-name">展示名 <span class="portal-required">*</span></label>
              <input
                id="apply-display-name"
                v-model.trim="applyForm.displayName"
                class="portal-input"
                type="text"
                maxlength="64"
                placeholder="门户与商品详情可见，如「星桥卡密」"
              >
            </div>
            <div class="portal-field">
              <label class="portal-field-label" for="apply-contact-note">联系说明（可选）</label>
              <textarea
                id="apply-contact-note"
                v-model="applyForm.contactNote"
                class="portal-textarea"
                rows="3"
                maxlength="255"
                placeholder="仅运营审核可见，如联系方式与主体说明"
              />
            </div>
            <p v-if="applyError" class="portal-alert portal-alert-danger">
              {{ applyError }}
            </p>
            <button class="portal-button" type="submit" :disabled="applying">
              {{ applying ? '提交中…' : supplier.status === 'none' ? '提交入驻申请' : '重新申请' }}
            </button>
          </form>
        </section>

        <!-- ===== 工作区：已过审 ===== -->
        <template v-else>
          <section class="portal-card">
            <div class="portal-workbench-info">
              <span class="portal-muted">主体：{{ supplier.displayName }}</span>
              <span class="portal-badge portal-badge-success">
                {{ supplierStatusText(supplier.status) }}
              </span>
            </div>

            <div class="portal-toolbar">
              <form class="portal-toolbar-search" @submit.prevent="handleSearch">
                <input
                  v-model.trim="keywordInput"
                  class="portal-input"
                  type="text"
                  maxlength="50"
                  placeholder="按商品名称搜索"
                >
                <button class="portal-button portal-button-secondary" type="submit">
                  搜索
                </button>
              </form>
              <button class="portal-button" type="button" @click="openCreateForm">
                新建商品
              </button>
            </div>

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
                    <th>名称</th>
                    <th>分类</th>
                    <th>规格</th>
                    <th>状态</th>
                    <th>零售价</th>
                    <th>可用库存</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="item in products" :key="item.id">
                    <td>
                      <div class="portal-cell-title">
                        {{ item.title }}
                      </div>
                      <div v-if="item.summary" class="portal-cell-sub">
                        {{ item.summary }}
                      </div>
                      <div v-if="item.rejectReason" class="portal-cell-sub portal-cell-danger">
                        {{ item.status === 'rejected' ? '驳回原因：' : '审核备注：' }}{{ item.rejectReason }}
                      </div>
                    </td>
                    <td>{{ item.category }}</td>
                    <td>{{ item.spec }}</td>
                    <td>
                      <span :class="['portal-badge', productBadgeClass(item.status)]">{{ productStatusText(item.status) }}</span>
                    </td>
                    <td>{{ formatCents(item.retailPrice) }}</td>
                    <td>{{ item.keyCount ? item.keyCount.available : '—' }}</td>
                    <td>
                      <div class="portal-row-actions">
                        <button
                          v-if="canSubmitReview(item.status)"
                          class="portal-link-button"
                          type="button"
                          :disabled="actionLoadingId === item.id"
                          @click="handleSubmitReview(item)"
                        >
                          提交审核
                        </button>
                        <button
                          v-if="canPutOnSale(item.status)"
                          class="portal-link-button"
                          type="button"
                          :disabled="actionLoadingId === item.id"
                          @click="handleOnSale(item)"
                        >
                          {{ item.status === 'paused' ? '恢复上架' : '上架' }}
                        </button>
                        <button
                          v-if="canPause(item.status)"
                          class="portal-link-button"
                          type="button"
                          :disabled="actionLoadingId === item.id"
                          @click="handlePause(item)"
                        >
                          暂停
                        </button>
                        <button
                          v-if="canTakeDown(item.status)"
                          class="portal-link-button"
                          type="button"
                          :disabled="actionLoadingId === item.id"
                          @click="handleTakeDown(item)"
                        >
                          下架
                        </button>
                        <button class="portal-link-button" type="button" :disabled="actionLoadingId === item.id" @click="openEditForm(item)">
                          编辑
                        </button>
                        <button class="portal-link-button" type="button" @click="openImportModal(item)">
                          导入卡密
                        </button>
                        <button class="portal-link-button" type="button" @click="openBatchesModal(item)">
                          批次
                        </button>
                      </div>
                    </td>
                  </tr>
                  <tr v-if="products.length === 0 && !listLoading">
                    <td colspan="7" class="portal-table-empty">
                      暂无商品，点击「新建商品」创建草稿并导入卡密
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div class="portal-pagination">
              <span class="portal-muted">共 {{ total }} 条 · 第 {{ pageNo }} / {{ totalPages }} 页</span>
              <button class="portal-button-sm portal-button-secondary" type="button" :disabled="pageNo <= 1 || listLoading" @click="turnPage(pageNo - 1)">
                上一页
              </button>
              <button class="portal-button-sm portal-button-secondary" type="button" :disabled="pageNo >= totalPages || listLoading" @click="turnPage(pageNo + 1)">
                下一页
              </button>
            </div>
          </section>
        </template>
      </template>
    </main>

    <footer class="portal-footer">
      <p class="portal-footer-text">
        © 2026 KeyRelay · 备案号占位
      </p>
    </footer>

    <!-- ===== 商品创建 / 编辑弹层 ===== -->
    <div v-if="productFormVisible" class="portal-dialog-mask" @click.self="closeProductForm">
      <div class="portal-dialog portal-dialog-wide" role="dialog" aria-modal="true">
        <div class="portal-dialog-header">
          <h2 class="portal-dialog-title">
            {{ editingProduct ? '编辑商品' : '新建商品' }}
          </h2>
          <button class="portal-dialog-close" type="button" aria-label="关闭" @click="closeProductForm">
            ×
          </button>
        </div>
        <form class="portal-dialog-body" novalidate @submit.prevent="handleSaveProduct">
          <div class="portal-form-grid">
            <div class="portal-field">
              <label class="portal-field-label" for="product-title">名称 <span class="portal-required">*</span></label>
              <input
                id="product-title"
                v-model.trim="productForm.title"
                class="portal-input"
                type="text"
                maxlength="128"
              >
            </div>
            <div class="portal-field">
              <label class="portal-field-label" for="product-category">分类 <span class="portal-required">*</span></label>
              <input
                id="product-category"
                v-model.trim="productForm.category"
                class="portal-input"
                type="text"
                maxlength="32"
              >
            </div>
            <div class="portal-field">
              <label class="portal-field-label" for="product-family">兑换体系 <span class="portal-required">*</span></label>
              <input
                id="product-family"
                v-model.trim="productForm.redemptionFamily"
                class="portal-input"
                type="text"
                maxlength="64"
                :disabled="redemptionLocked"
              >
            </div>
            <div class="portal-field">
              <label class="portal-field-label" for="product-spec">规格 <span class="portal-required">*</span></label>
              <input
                id="product-spec"
                v-model.trim="productForm.spec"
                class="portal-input"
                type="text"
                maxlength="128"
                :disabled="redemptionLocked"
              >
            </div>
            <div class="portal-field">
              <label class="portal-field-label" for="product-region">适用地区</label>
              <input
                id="product-region"
                v-model.trim="productForm.region"
                class="portal-input"
                type="text"
                maxlength="64"
              >
            </div>
            <div class="portal-field">
              <label class="portal-field-label" for="product-summary">摘要</label>
              <input
                id="product-summary"
                v-model.trim="productForm.summary"
                class="portal-input"
                type="text"
                maxlength="500"
              >
            </div>
          </div>
          <div class="portal-field">
            <label class="portal-field-label" for="product-usage">兑换说明 <span class="portal-required">*</span></label>
            <textarea
              id="product-usage"
              v-model="productForm.usageNote"
              class="portal-textarea"
              rows="4"
              maxlength="2000"
              :disabled="redemptionLocked"
            />
          </div>
          <p v-if="redemptionLocked" class="portal-field-hint">
            兑换体系 / 规格 / 兑换说明仅在草稿、已驳回状态下可修改；保存其余字段后将置回待审核。
          </p>
          <div class="portal-field">
            <label class="portal-field-label" for="product-after-sale">售后说明</label>
            <textarea
              id="product-after-sale"
              v-model="productForm.afterSaleNote"
              class="portal-textarea"
              rows="2"
              maxlength="500"
            />
          </div>
          <p v-if="productFormError" class="portal-alert portal-alert-danger">
            {{ productFormError }}
          </p>
          <div class="portal-dialog-footer">
            <button class="portal-button portal-button-secondary" type="button" @click="closeProductForm">
              取消
            </button>
            <button class="portal-button" type="submit" :disabled="productSaving">
              {{ productSaving ? '保存中…' : '保存' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- ===== 卡密导入弹层 ===== -->
    <div v-if="importTarget" class="portal-dialog-mask" @click.self="closeImportModal">
      <div class="portal-dialog portal-dialog-wide" role="dialog" aria-modal="true">
        <div class="portal-dialog-header">
          <h2 class="portal-dialog-title">
            导入卡密 — {{ importTarget.title }}
          </h2>
          <button class="portal-dialog-close" type="button" aria-label="关闭" @click="closeImportModal">
            ×
          </button>
        </div>
        <form class="portal-dialog-body" novalidate @submit.prevent="handleImport">
          <div class="portal-field">
            <label class="portal-field-label" for="import-keys">卡密（每行一枚）</label>
            <textarea
              id="import-keys"
              v-model="importForm.keysText"
              class="portal-textarea portal-textarea-mono"
              rows="8"
              placeholder="粘贴卡密，每行一枚"
            />
            <p class="portal-field-hint">
              当前 {{ keyLines.length }} 行（单批最多 5000 行）；导入不可撤销，平台只存密文且任何列表不回显原文。
            </p>
          </div>
          <div class="portal-form-grid">
            <div class="portal-field">
              <label class="portal-field-label" for="import-price">供货价（元）</label>
              <input
                id="import-price"
                v-model.trim="importForm.supplyPrice"
                class="portal-input"
                type="text"
                inputmode="decimal"
                placeholder="如 12.50"
              >
            </div>
            <div class="portal-field">
              <label class="portal-field-label" for="import-expires">有效期（可选）</label>
              <input id="import-expires" v-model.trim="importForm.expiresAt" class="portal-input" type="date">
            </div>
            <div class="portal-field">
              <label class="portal-field-label" for="import-request-no">请求号（幂等）</label>
              <input
                id="import-request-no"
                v-model.trim="importForm.requestNo"
                class="portal-input"
                type="text"
                maxlength="64"
              >
              <p class="portal-field-hint">
                同号重复提交返回原批次结果，不重复入库。
              </p>
            </div>
          </div>
          <p v-if="importError" class="portal-alert portal-alert-danger">
            {{ importError }}
          </p>
          <div class="portal-dialog-footer">
            <button class="portal-button portal-button-secondary" type="button" @click="closeImportModal">
              关闭
            </button>
            <button class="portal-button" type="submit" :disabled="importing || keyLines.length === 0">
              {{ importing ? '导入中…' : '导入' }}
            </button>
          </div>

          <div v-if="importResult" class="portal-import-result">
            <h3 class="portal-import-result-title">
              导入结果（{{ importResult.requestNo }}）
            </h3>
            <div class="portal-stat-row">
              <span>总计 <strong>{{ importResult.total }}</strong></span>
              <span class="portal-stat-success">成功 <strong>{{ importResult.success }}</strong></span>
              <span class="portal-stat-warning">重复 <strong>{{ importResult.duplicate }}</strong></span>
              <span class="portal-stat-danger">无效 <strong>{{ importResult.invalid }}</strong></span>
            </div>
            <p v-if="importResult.failedLines.length === 0" class="portal-alert portal-alert-success">
              全部导入成功。
            </p>
            <ul v-else class="portal-failed-list">
              <li v-for="failed in importResult.failedLines" :key="failed.line">
                第 {{ failed.line }} 行：{{ failed.reason }}
              </li>
            </ul>
            <p class="portal-field-hint">
              失败行未入库，可修正后换新请求号重导。
            </p>
          </div>
        </form>
      </div>
    </div>

    <!-- ===== 批次查看弹层 ===== -->
    <div v-if="batchesTarget" class="portal-dialog-mask" @click.self="closeBatchesModal">
      <div class="portal-dialog portal-dialog-wide" role="dialog" aria-modal="true">
        <div class="portal-dialog-header">
          <h2 class="portal-dialog-title">
            导入批次 — {{ batchesTarget.title }}
          </h2>
          <button class="portal-dialog-close" type="button" aria-label="关闭" @click="closeBatchesModal">
            ×
          </button>
        </div>
        <div class="portal-dialog-body">
          <p v-if="batchesError" class="portal-alert portal-alert-danger">
            {{ batchesError }}
          </p>
          <p v-if="batchesLoading" class="portal-muted">
            加载中…
          </p>
          <p v-else-if="batches.length === 0 && !batchesError" class="portal-muted">
            暂无导入批次。
          </p>
          <div v-else class="portal-table-scroll">
            <table class="portal-table">
              <thead>
                <tr>
                  <th>导入时间</th>
                  <th>请求号</th>
                  <th>供货价</th>
                  <th>有效期</th>
                  <th>成功</th>
                  <th>重复</th>
                  <th>无效</th>
                  <th>失败行</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="batch in batches" :key="batch.id">
                  <td>{{ formatDateTime(batch.createTime) }}</td>
                  <td>{{ batch.requestNo }}</td>
                  <td>{{ formatCents(batch.supplyPrice) }}</td>
                  <td>{{ batch.expiresAt ? formatDateTime(batch.expiresAt) : '长期' }}</td>
                  <td class="portal-stat-success">
                    {{ batch.success }}
                  </td>
                  <td class="portal-stat-warning">
                    {{ batch.duplicate }}
                  </td>
                  <td class="portal-stat-danger">
                    {{ batch.invalid }}
                  </td>
                  <td>{{ batch.failedLines.length }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'

import { resolveErrorMessage } from '@/api/http'
import {
  applySupplier,
  createProduct,
  getSupplierSelf,
  getProductPage,
  importProductBatch,
  listProductBatches,
  pauseProduct,
  putProductOnSale,
  submitProduct,
  takeDownProduct,
  updateProduct,
} from '@/api/supply'
import type { BatchVo, ManageProductVo, ProductSavePayload, SupplierSelfVo } from '@/api/supply'
import PortalHeader from '@/components/PortalHeader.vue'
import { useAuthStore } from '@/stores/auth'
import { formatCents, parseYuanToCents } from '@/utils/money'
import {
  canPause,
  canPutOnSale,
  canSubmitReview,
  canTakeDown,
  isRedemptionEditable,
  productBadgeClass,
  productStatusText,
  supplierStatusText,
} from '@/utils/product-status'

defineOptions({ name: 'Workbench' })

const authStore = useAuthStore()
const PAGE_SIZE = 10

// ===== 供应商主体（入驻区） =====

const supplier = ref<SupplierSelfVo | null>(null)
const supplierLoading = ref(true)
const supplierError = ref('')
const applyForm = reactive({ displayName: '', contactNote: '' })
const applyError = ref('')
const applying = ref(false)

async function initWorkspace() {
  supplierLoading.value = true
  supplierError.value = ''
  try {
    supplier.value = await getSupplierSelf()
    if (supplier.value.status === 'approved') {
      await loadProducts()
    }
  } catch (error) {
    supplierError.value = resolveErrorMessage(error, '供应商信息加载失败，请稍后重试')
  } finally {
    supplierLoading.value = false
  }
}

/** 入驻申请（none 首次申请 / rejected、disabled 重新申请）：成功后刷新主体状态 */
async function handleApply() {
  applyError.value = ''
  const displayName = applyForm.displayName.trim()
  if (!displayName) {
    applyError.value = '请填写展示名'
    return
  }
  applying.value = true
  try {
    supplier.value = await applySupplier({ displayName, contactNote: applyForm.contactNote.trim() || undefined })
  } catch (error) {
    applyError.value = resolveErrorMessage(error, '入驻申请提交失败，请稍后重试')
  } finally {
    applying.value = false
  }
}

// ===== 商品列表 =====

const products = ref<ManageProductVo[]>([])
const total = ref(0)
const pageNo = ref(1)
const keywordInput = ref('')
const listLoading = ref(false)
const listError = ref('')

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

async function loadProducts() {
  listLoading.value = true
  listError.value = ''
  try {
    const page = await getProductPage({ pageNo: pageNo.value, pageSize: PAGE_SIZE, keyword: keywordInput.value || undefined })
    products.value = page.list
    total.value = page.total
  } catch (error) {
    listError.value = resolveErrorMessage(error, '商品列表加载失败，请稍后重试')
  } finally {
    listLoading.value = false
  }
}

function handleSearch() {
  pageNo.value = 1
  void loadProducts()
}

function turnPage(next: number) {
  pageNo.value = next
  void loadProducts()
}

// ===== 页内提示（行操作 / 保存结果） =====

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

onBeforeUnmount(() => {
  if (noticeTimer) {
    clearTimeout(noticeTimer)
  }
})

// ===== 行操作（状态流转） =====

const actionLoadingId = ref('')

async function runRowAction(item: ManageProductVo, action: () => Promise<void>, successText: string) {
  actionLoadingId.value = item.id
  try {
    await action()
    setNotice('success', successText)
    await loadProducts()
  } catch (error) {
    setNotice('danger', resolveErrorMessage(error, '操作失败，请稍后重试'))
  } finally {
    actionLoadingId.value = ''
  }
}

function handleSubmitReview(item: ManageProductVo) {
  void runRowAction(item, () => submitProduct(item.id), `「${item.title}」已提交审核`)
}

function handleOnSale(item: ManageProductVo) {
  void runRowAction(item, () => putProductOnSale(item.id), `「${item.title}」已${item.status === 'paused' ? '恢复上架' : '上架'}`)
}

function handlePause(item: ManageProductVo) {
  void runRowAction(item, () => pauseProduct(item.id), `「${item.title}」已暂停供货`)
}

function handleTakeDown(item: ManageProductVo) {
  void runRowAction(item, () => takeDownProduct(item.id), `「${item.title}」已下架`)
}

// ===== 商品创建 / 编辑弹层 =====

const productFormVisible = ref(false)
const editingProduct = ref<ManageProductVo | null>(null)
const productFormError = ref('')
const productSaving = ref(false)
const productForm = reactive({
  title: '',
  summary: '',
  category: '',
  redemptionFamily: '',
  spec: '',
  region: '',
  usageNote: '',
  afterSaleNote: '',
})

/** 兑换相关字段（兑换体系 / 规格 / 兑换说明）仅草稿与驳回态可改，其余状态服务端锁定 */
const redemptionLocked = computed(() => editingProduct.value !== null && !isRedemptionEditable(editingProduct.value.status))

function openCreateForm() {
  editingProduct.value = null
  Object.assign(productForm, {
    title: '',
    summary: '',
    category: '',
    redemptionFamily: '',
    spec: '',
    region: '',
    usageNote: '',
    afterSaleNote: '',
  })
  productFormError.value = ''
  productFormVisible.value = true
}

function openEditForm(item: ManageProductVo) {
  editingProduct.value = item
  Object.assign(productForm, {
    title: item.title,
    summary: item.summary ?? '',
    category: item.category,
    redemptionFamily: item.redemptionFamily,
    spec: item.spec,
    region: item.region ?? '',
    usageNote: item.usageNote,
    afterSaleNote: item.afterSaleNote ?? '',
  })
  productFormError.value = ''
  productFormVisible.value = true
}

function closeProductForm() {
  productFormVisible.value = false
}

async function handleSaveProduct() {
  productFormError.value = ''
  const title = productForm.title.trim()
  const category = productForm.category.trim()
  const redemptionFamily = productForm.redemptionFamily.trim()
  const spec = productForm.spec.trim()
  const usageNote = productForm.usageNote.trim()
  if (!title || !category || !redemptionFamily || !spec || !usageNote) {
    productFormError.value = '请完整填写名称、分类、兑换体系、规格与兑换说明'
    return
  }
  const editing = editingProduct.value
  productSaving.value = true
  try {
    const payload: ProductSavePayload = {
      title,
      category,
      redemptionFamily,
      spec,
      usageNote,
      summary: productForm.summary.trim() || undefined,
      region: productForm.region.trim() || undefined,
      afterSaleNote: productForm.afterSaleNote.trim() || undefined,
    }
    if (editing) {
      await updateProduct(editing.id, payload)
      setNotice('success', `「${title}」已保存`)
    } else {
      await createProduct(payload)
      setNotice('success', `「${title}」已创建为草稿`)
    }
    productFormVisible.value = false
    await loadProducts()
  } catch (error) {
    productFormError.value = resolveErrorMessage(error, '商品保存失败，请稍后重试')
  } finally {
    productSaving.value = false
  }
}

// ===== 卡密导入弹层 =====

const importTarget = ref<ManageProductVo | null>(null)
const importForm = reactive({ keysText: '', supplyPrice: '', expiresAt: '', requestNo: '' })
const importError = ref('')
const importing = ref(false)
const importResult = ref<BatchVo | null>(null)

/** 待导入卡密行：去首尾空白、剔除空行，行内内容原样保留 */
const keyLines = computed(() => {
  return importForm.keysText.split('\n').map(line => line.trim()).filter(line => line !== '')
})

/** 请求号默认值：import-<日期>-<随机>，可手工改写（幂等键） */
function generateRequestNo(): string {
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  const random = Math.random().toString(36).slice(2, 8)
  return `import-${day}-${random}`
}

function openImportModal(item: ManageProductVo) {
  importTarget.value = item
  importResult.value = null
  importError.value = ''
  importForm.keysText = ''
  importForm.supplyPrice = ''
  importForm.expiresAt = ''
  importForm.requestNo = generateRequestNo()
}

function closeImportModal() {
  importTarget.value = null
  importResult.value = null
}

async function handleImport() {
  importError.value = ''
  const target = importTarget.value
  if (!target) {
    return
  }
  if (keyLines.value.length === 0) {
    importError.value = '请粘贴至少一行卡密'
    return
  }
  const supplyPrice = parseYuanToCents(importForm.supplyPrice)
  if (supplyPrice === null || supplyPrice < 0) {
    importError.value = '请填写正确的供货价（元，可为 0）'
    return
  }
  const requestNo = importForm.requestNo.trim()
  if (!requestNo) {
    importError.value = '请填写批次请求号（同号重复提交返回原结果）'
    return
  }
  importing.value = true
  try {
    importResult.value = await importProductBatch(target.id, {
      keys: keyLines.value,
      supplyPrice,
      expiresAt: importForm.expiresAt ? new Date(`${importForm.expiresAt}T00:00:00`).toISOString() : undefined,
      requestNo,
    })
  } catch (error) {
    importError.value = resolveErrorMessage(error, '卡密导入失败，请稍后重试')
  } finally {
    importing.value = false
  }
}

// ===== 批次查看弹层 =====

const batchesTarget = ref<ManageProductVo | null>(null)
const batches = ref<BatchVo[]>([])
const batchesLoading = ref(false)
const batchesError = ref('')

async function openBatchesModal(item: ManageProductVo) {
  batchesTarget.value = item
  batchesLoading.value = true
  batchesError.value = ''
  batches.value = []
  try {
    batches.value = await listProductBatches(item.id)
  } catch (error) {
    batchesError.value = resolveErrorMessage(error, '批次加载失败，请稍后重试')
  } finally {
    batchesLoading.value = false
  }
}

function closeBatchesModal() {
  batchesTarget.value = null
}

// ===== 展示辅助 =====

function formatDateTime(value: string | null): string {
  if (!value) {
    return '—'
  }
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('zh-CN', { hour12: false })
}

onMounted(() => {
  // 预热会话内存态（守卫已恢复，此处兜底直链场景）并拉取供应商主体
  authStore.loadSession()
  void initWorkspace()
})
</script>
