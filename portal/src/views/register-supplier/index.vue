<!--
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 供应商入驻注册页：账号密码 + 联系方式（手机 / 邮箱 / 微信至少一项）+ 公开简称（可选），
 * 注册即开通（无审核，资质与售卖能力在供应商工作台随时补——供应商端重新设计 §5.1）
-->
<template>
  <div class="portal-login">
    <RouterLink class="portal-brand portal-login-brand" to="/workbench">
      KeyRelay
    </RouterLink>

    <form class="portal-login-card" novalidate @submit.prevent="handleRegister">
      <h1 class="portal-login-title">
        供应商入驻注册
      </h1>
      <p class="portal-login-hint">
        注册即开通：可立即登录工作台维护报价。资质资料注册后随时补充。
      </p>

      <div class="portal-field">
        <label class="portal-field-label" for="supplier-account">账号</label>
        <input
          id="supplier-account"
          v-model.trim="account"
          class="portal-input"
          type="text"
          maxlength="32"
          autocomplete="username"
          placeholder="4-32 位字母、数字或下划线"
        >
        <p v-if="fieldError.account" class="portal-field-error">
          {{ fieldError.account }}
        </p>
      </div>

      <div class="portal-field">
        <label class="portal-field-label" for="supplier-nickname">昵称（可选）</label>
        <input
          id="supplier-nickname"
          v-model.trim="nickname"
          class="portal-input"
          type="text"
          maxlength="64"
          placeholder="未填写时系统自动生成"
        >
      </div>

      <div class="portal-field">
        <label class="portal-field-label" for="supplier-short-name">公开简称（可选）</label>
        <input
          id="supplier-short-name"
          v-model.trim="shortName"
          class="portal-input"
          type="text"
          maxlength="64"
          placeholder="大厅向买家展示的名称，默认分配编号如 S-017"
        >
        <p v-if="fieldError.shortName" class="portal-field-error">
          {{ fieldError.shortName }}
        </p>
      </div>

      <div class="portal-field">
        <label class="portal-field-label" for="supplier-password">密码</label>
        <input
          id="supplier-password"
          v-model="password"
          class="portal-input"
          type="password"
          maxlength="64"
          autocomplete="new-password"
          placeholder="8-64 位，须包含字母与数字"
        >
        <p v-if="fieldError.password" class="portal-field-error">
          {{ fieldError.password }}
        </p>
      </div>

      <div class="portal-field">
        <label class="portal-field-label" for="supplier-confirm">确认密码</label>
        <input
          id="supplier-confirm"
          v-model="confirmPassword"
          class="portal-input"
          type="password"
          maxlength="64"
          autocomplete="new-password"
          placeholder="请再次输入密码"
        >
        <p v-if="fieldError.confirm" class="portal-field-error">
          {{ fieldError.confirm }}
        </p>
      </div>

      <div class="portal-field">
        <label class="portal-field-label" for="supplier-phone">联系手机号</label>
        <input
          id="supplier-phone"
          v-model.trim="contactPhone"
          class="portal-input"
          type="tel"
          maxlength="32"
          placeholder="联系方式至少填写一项（用于接收平台通知）"
        >
      </div>

      <div class="portal-field">
        <label class="portal-field-label" for="supplier-email">联系邮箱</label>
        <input
          id="supplier-email"
          v-model.trim="contactEmail"
          class="portal-input"
          type="email"
          maxlength="128"
          placeholder="选填"
        >
      </div>

      <div class="portal-field">
        <label class="portal-field-label" for="supplier-wx">联系微信</label>
        <input
          id="supplier-wx"
          v-model.trim="contactWx"
          class="portal-input"
          type="text"
          maxlength="64"
          placeholder="选填"
        >
        <p v-if="fieldError.contact" class="portal-field-error">
          {{ fieldError.contact }}
        </p>
      </div>

      <p v-if="submitError" class="portal-alert portal-alert-danger">
        {{ submitError }}
      </p>

      <button class="portal-button portal-button-block" type="submit" :disabled="submitting">
        {{ submitting ? '注册中…' : '注册并开通供应商' }}
      </button>
      <p class="portal-login-hint">
        只想采购？<RouterLink class="portal-inline-link" to="/register">
          注册采购账号
        </RouterLink>
      </p>
      <p class="portal-login-hint">
        已有账号？<RouterLink class="portal-inline-link" to="/login">
          直接登录
        </RouterLink>
      </p>
    </form>

    <p class="portal-login-footer">
      © 2026 KeyRelay · 备案号占位
    </p>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'

import { resolveErrorMessage } from '@/api/http'
import { useAuthStore } from '@/stores/auth'
import { ACCOUNT_PATTERN, PASSWORD_PATTERN } from '@/utils/validators'

defineOptions({ name: 'RegisterSupplier' })

const router = useRouter()
const authStore = useAuthStore()

const account = ref('')
const nickname = ref('')
const shortName = ref('')
const password = ref('')
const confirmPassword = ref('')
const contactPhone = ref('')
const contactEmail = ref('')
const contactWx = ref('')
const fieldError = reactive({ account: '', nickname: '', shortName: '', password: '', confirm: '', contact: '' })
const submitError = ref('')
const submitting = ref(false)

function validate(): boolean {
  fieldError.account = ACCOUNT_PATTERN.test(account.value) ? '' : '账号须为 4-32 位字母、数字或下划线'
  fieldError.nickname = nickname.value.length <= 64 ? '' : '昵称不能超过 64 个字符'
  fieldError.shortName = shortName.value.length <= 64 ? '' : '简称不能超过 64 个字符'
  fieldError.password = PASSWORD_PATTERN.test(password.value) ? '' : '密码须为 8-64 位且同时包含字母与数字'
  fieldError.confirm = confirmPassword.value === password.value ? '' : '两次输入的密码不一致'
  fieldError.contact = (contactPhone.value || contactEmail.value || contactWx.value) ? '' : '联系方式至少填写一项（手机号 / 邮箱 / 微信）'
  return !fieldError.account && !fieldError.nickname && !fieldError.shortName && !fieldError.password && !fieldError.confirm && !fieldError.contact
}

async function handleRegister() {
  submitError.value = ''
  if (!validate()) {
    return
  }
  submitting.value = true
  try {
    await authStore.registerAsSupplier({
      type: 'password',
      identifier: account.value,
      credential: password.value,
      nickname: nickname.value || undefined,
      shortName: shortName.value || undefined,
      contactPhone: contactPhone.value || undefined,
      contactEmail: contactEmail.value || undefined,
      contactWx: contactWx.value || undefined,
    })
    // 注册即开通（role=supplier）：进入供应商工作台
    await router.push('/workbench')
  } catch (error) {
    submitError.value = resolveErrorMessage(error, '注册失败，请稍后重试')
  } finally {
    submitting.value = false
  }
}
</script>
