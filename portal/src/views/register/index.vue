<!--
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 会员注册页：账号 + 昵称（可选）+ 密码 + 确认密码（password 凭证类型），
 * 注册即登录——成功后进入供应商工作台（或按 redirect 回跳参数返回受限页）
-->
<template>
  <div class="portal-login">
    <RouterLink class="portal-brand portal-login-brand" to="/">
      KeyRelay
    </RouterLink>

    <form class="portal-login-card" novalidate @submit.prevent="handleRegister">
      <h1 class="portal-login-title">
        会员注册
      </h1>

      <div class="portal-field">
        <label class="portal-field-label" for="register-account">账号</label>
        <input
          id="register-account"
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
        <label class="portal-field-label" for="register-nickname">昵称（可选）</label>
        <input
          id="register-nickname"
          v-model.trim="nickname"
          class="portal-input"
          type="text"
          maxlength="64"
          placeholder="未填写时系统自动生成"
        >
        <p v-if="fieldError.nickname" class="portal-field-error">
          {{ fieldError.nickname }}
        </p>
      </div>

      <div class="portal-field">
        <label class="portal-field-label" for="register-password">密码</label>
        <input
          id="register-password"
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
        <label class="portal-field-label" for="register-confirm">确认密码</label>
        <input
          id="register-confirm"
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

      <p v-if="submitError" class="portal-alert portal-alert-danger">
        {{ submitError }}
      </p>

      <button class="portal-button portal-button-block" type="submit" :disabled="submitting">
        {{ submitting ? '注册中…' : '注册' }}
      </button>
      <p class="portal-login-hint">
        想在平台供货？<RouterLink class="portal-inline-link" to="/register-supplier">
          供应商入驻注册
        </RouterLink>
      </p>
      <p class="portal-login-hint">
        已有账号？<RouterLink class="portal-inline-link" :to="loginLink">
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
import { computed, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { resolveErrorMessage } from '@/api/http'
import { useAuthStore } from '@/stores/auth'
import { ACCOUNT_PATTERN, PASSWORD_PATTERN } from '@/utils/validators'

defineOptions({ name: 'Register' })

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const account = ref('')
const nickname = ref('')
const password = ref('')
const confirmPassword = ref('')
const fieldError = reactive({ account: '', nickname: '', password: '', confirm: '' })
const submitError = ref('')
const submitting = ref(false)

/** 回跳地址：仅接受站内相对路径（与登录页同一防开放跳转约定） */
const redirectPath = computed(() => {
  const target = typeof route.query.redirect === 'string' ? route.query.redirect : ''
  return target.startsWith('/') && !target.startsWith('//') ? target : '/'
})

const loginLink = computed(() => {
  return redirectPath.value === '/workbench' ? '/login' : `/login?redirect=${encodeURIComponent(redirectPath.value)}`
})

function validate(): boolean {
  fieldError.account = ACCOUNT_PATTERN.test(account.value) ? '' : '账号须为 4-32 位字母、数字或下划线'
  fieldError.nickname = nickname.value.length <= 64 ? '' : '昵称不能超过 64 个字符'
  fieldError.password = PASSWORD_PATTERN.test(password.value) ? '' : '密码须为 8-64 位且同时包含字母与数字'
  fieldError.confirm = confirmPassword.value === password.value ? '' : '两次输入的密码不一致'
  return !fieldError.account && !fieldError.nickname && !fieldError.password && !fieldError.confirm
}

async function handleRegister() {
  submitError.value = ''
  if (!validate()) {
    return
  }
  submitting.value = true
  try {
    await authStore.register(account.value, password.value, nickname.value)
    // 注册即登录（role=buyer 采购账号）：回到采购区首页（带 redirect 时回到原目标）
    await router.push(redirectPath.value)
  } catch (error) {
    submitError.value = resolveErrorMessage(error, '注册失败，请稍后重试')
  } finally {
    submitting.value = false
  }
}
</script>
