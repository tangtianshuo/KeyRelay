<!--
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 会员登录页：账号密码登录（password 凭证类型），前端先行格式校验，
 * 成功后按 redirect 回跳参数返回受限页或回首页；无账号可跳注册页
-->
<template>
  <div class="portal-login">
    <RouterLink class="portal-brand portal-login-brand" to="/">
      KeyRelay
    </RouterLink>

    <form class="portal-login-card" novalidate @submit.prevent="handleLogin">
      <h1 class="portal-login-title">
        会员登录
      </h1>

      <div class="portal-field">
        <label class="portal-field-label" for="login-account">账号</label>
        <input
          id="login-account"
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
        <label class="portal-field-label" for="login-password">密码</label>
        <input
          id="login-password"
          v-model="password"
          class="portal-input"
          type="password"
          maxlength="64"
          autocomplete="current-password"
          placeholder="8-64 位，须包含字母与数字"
        >
        <p v-if="fieldError.password" class="portal-field-error">
          {{ fieldError.password }}
        </p>
      </div>

      <p v-if="submitError" class="portal-alert portal-alert-danger">
        {{ submitError }}
      </p>

      <button class="portal-button portal-button-block" type="submit" :disabled="submitting">
        {{ submitting ? '登录中…' : '登录' }}
      </button>
      <p class="portal-login-hint">
        还没有账号？<RouterLink class="portal-inline-link" :to="registerLink">
          注册采购账号
        </RouterLink>
        <RouterLink class="portal-inline-link" to="/register-supplier">
          供应商入驻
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

defineOptions({ name: 'Login' })

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const account = ref('')
const password = ref('')
const fieldError = reactive({ account: '', password: '' })
const submitError = ref('')
const submitting = ref(false)

/** 回跳地址：仅接受站内相对路径（拒绝协议串与双斜杠，防开放跳转） */
const redirectPath = computed(() => {
  const target = typeof route.query.redirect === 'string' ? route.query.redirect : ''
  return target.startsWith('/') && !target.startsWith('//') ? target : '/'
})

/** 注册入口透传回跳地址：注册成功后继续回到原目标 */
const registerLink = computed(() => {
  return redirectPath.value === '/' ? '/register' : `/register?redirect=${encodeURIComponent(redirectPath.value)}`
})

function validate(): boolean {
  fieldError.account = ACCOUNT_PATTERN.test(account.value) ? '' : '账号须为 4-32 位字母、数字或下划线'
  fieldError.password = PASSWORD_PATTERN.test(password.value) ? '' : '密码须为 8-64 位且同时包含字母与数字'
  return !fieldError.account && !fieldError.password
}

async function handleLogin() {
  submitError.value = ''
  if (!validate()) {
    return
  }
  submitting.value = true
  try {
    await authStore.login(account.value, password.value)
    // 登录分流（角色定型互斥）：供应商落工作台、采购人按回跳或首页
    const target = authStore.isSupplier ? '/workbench' : redirectPath.value
    await router.push(target)
  } catch (error) {
    submitError.value = resolveErrorMessage(error, '登录失败，请稍后重试')
  } finally {
    submitting.value = false
  }
}
</script>
