<!--
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 会员登录页（Tailwind 体系）：账号密码表单 + 失败提示；成功后按角色分流
 * （供应商落工作台、采购人按回跳或首页）；注册双入口（采购 / 供应商入驻）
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
          会员登录
        </h1>
        <form class="flex flex-col gap-4" novalidate @submit.prevent="handleLogin">
          <label class="block">
            <span class="mb-1.5 block text-[13px] font-medium text-muted">账号</span>
            <UiInput v-model="account" maxlength="32" autocomplete="username" placeholder="4-32 位字母、数字或下划线" />
            <span v-if="fieldError.account" class="mt-1 block text-xs text-danger">{{ fieldError.account }}</span>
          </label>
          <label class="block">
            <span class="mb-1.5 block text-[13px] font-medium text-muted">密码</span>
            <UiInput
              v-model="password"
              type="password"
              maxlength="64"
              autocomplete="current-password"
              placeholder="8-64 位，须包含字母与数字"
            />
            <span v-if="fieldError.password" class="mt-1 block text-xs text-danger">{{ fieldError.password }}</span>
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
            {{ submitting ? '登录中…' : '登录' }}
          </UiButton>
        </form>
        <p class="mt-5 text-center text-xs text-muted">
          还没有账号？
          <RouterLink class="font-medium text-primary hover:underline" :to="registerLink">
            注册采购账号
          </RouterLink>
          <span class="mx-1">·</span>
          <RouterLink class="font-medium text-primary hover:underline" to="/register-supplier">
            供应商入驻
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
