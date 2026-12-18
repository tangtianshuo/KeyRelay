<!--
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 采购账号注册页（Tailwind 体系）：账号 + 昵称（可选）+ 密码 + 确认密码，注册即登录
 * （role=buyer）——成功后回采购区首页；供应商入口引导至入驻注册页
-->
<template>
  <div class="ui-container flex min-h-screen items-center justify-center py-10">
    <div class="w-full max-w-sm">
      <RouterLink class="mb-8 flex items-center justify-center gap-2" to="/">
        <span aria-hidden="true" class="grid size-8 place-items-center rounded-lg bg-primary text-base font-black text-primary-fg">K</span>
        <span class="text-lg font-bold text-fg">KeyRelay</span>
      </RouterLink>

      <UiCard class="p-6">
        <h1 class="mb-6 text-lg font-semibold text-fg">
          注册采购账号
        </h1>
        <form class="flex flex-col gap-4" novalidate @submit.prevent="handleRegister">
          <label class="block">
            <span class="mb-1.5 block text-[13px] font-medium text-muted">账号</span>
            <UiInput v-model="account" maxlength="32" autocomplete="username" placeholder="4-32 位字母、数字或下划线" />
            <span v-if="fieldError.account" class="mt-1 block text-xs text-danger">{{ fieldError.account }}</span>
          </label>
          <label class="block">
            <span class="mb-1.5 block text-[13px] font-medium text-muted">昵称（可选）</span>
            <UiInput v-model="nickname" maxlength="64" placeholder="未填写时系统自动生成" />
          </label>
          <label class="block">
            <span class="mb-1.5 block text-[13px] font-medium text-muted">密码</span>
            <UiInput
              v-model="password"
              type="password"
              maxlength="64"
              autocomplete="new-password"
              placeholder="8-64 位，须包含字母与数字"
            />
            <span v-if="fieldError.password" class="mt-1 block text-xs text-danger">{{ fieldError.password }}</span>
          </label>
          <label class="block">
            <span class="mb-1.5 block text-[13px] font-medium text-muted">确认密码</span>
            <UiInput
              v-model="confirmPassword"
              type="password"
              maxlength="64"
              autocomplete="new-password"
              placeholder="请再次输入密码"
            />
            <span v-if="fieldError.confirm" class="mt-1 block text-xs text-danger">{{ fieldError.confirm }}</span>
          </label>
          <p v-if="submitError" class="rounded-lg bg-danger/10 px-3 py-2 text-xs text-danger">
            {{ submitError }}
          </p>
          <UiButton
            variant="primary"
            size="lg"
            type="submit"
            class="w-full"
            :loading="submitting"
          >
            {{ submitting ? '注册中…' : '注册' }}
          </UiButton>
        </form>
        <p class="mt-5 text-center text-xs text-muted">
          想在平台供货？
          <RouterLink class="font-medium text-primary hover:underline" to="/register-supplier">
            供应商入驻注册
          </RouterLink>
        </p>
        <p class="mt-2 text-center text-xs text-muted">
          已有账号？
          <RouterLink class="font-medium text-primary hover:underline" :to="loginLink">
            直接登录
          </RouterLink>
        </p>
      </UiCard>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { resolveErrorMessage } from '@/api/http'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import UiInput from '@/components/ui/UiInput.vue'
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
const fieldError = reactive({ account: '', password: '', confirm: '' })
const submitError = ref('')
const submitting = ref(false)

/** 回跳地址：仅接受站内相对路径（与登录页同一防开放跳转约定） */
const redirectPath = computed(() => {
  const target = typeof route.query.redirect === 'string' ? route.query.redirect : ''
  return target.startsWith('/') && !target.startsWith('//') ? target : '/'
})

const loginLink = computed(() => {
  return redirectPath.value === '/' ? '/login' : `/login?redirect=${encodeURIComponent(redirectPath.value)}`
})

function validate(): boolean {
  fieldError.account = ACCOUNT_PATTERN.test(account.value) ? '' : '账号须为 4-32 位字母、数字或下划线'
  fieldError.password = PASSWORD_PATTERN.test(password.value) ? '' : '密码须为 8-64 位且同时包含字母与数字'
  fieldError.confirm = confirmPassword.value === password.value ? '' : '两次输入的密码不一致'
  return !fieldError.account && !fieldError.password && !fieldError.confirm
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
