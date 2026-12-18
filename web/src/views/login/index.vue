<!--
 * 作者: Harley-xk
 * 创建: 2026-09-28
 *
 * 描述: 登录页（Tailwind + 动效体系重构）：品牌卡 BorderBeam 光束 + spotlight 跟随光斑，
 * 账号口令登录，redirect 参数回带。文案契约（浏览器 e2e 依赖）：placeholder
 * 「请输入登录账号 / 请输入登录密码」、按钮「登 录」
-->
<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import BrandMark from '@/components/BrandMark/index.vue'
import { BorderBeam } from '@/components/effects'
import { toast } from '@/components/ui/toast'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import UiInput from '@/components/ui/UiInput.vue'
import { useAuthStore } from '@/stores/auth'

defineOptions({ name: 'Login' })

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const form = reactive({
  username: '',
  password: '',
})

const loading = ref(false)

/** 登录：成功后回带 redirect 跳转（守卫将在此后的首次导航拉取权限信息） */
async function handleLogin(): Promise<void> {
  if (!form.username || !form.password) {
    toast.warning('请输入登录账号与登录密码')
    return
  }
  loading.value = true
  try {
    await auth.login(form.username, form.password)
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/'
    await router.push(redirect)
  }
  catch {
    // 失败提示已由 http 层统一弹出（携带后端业务 message），此处仅停留登录页
  }
  finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="flex min-h-screen flex-col items-center justify-center gap-6 py-12">
    <UiCard spotlight class="relative w-[380px] max-w-[calc(100vw-32px)] overflow-hidden p-9">
      <BorderBeam radius="10px" :duration="6" />
      <header class="mb-7 text-center">
        <BrandMark class="mx-auto block size-11" />
        <h1 class="mt-3 text-[22px] font-bold text-fg">
          KeyRelay 运营站
        </h1>
      </header>

      <form class="flex flex-col gap-4" @submit.prevent="handleLogin">
        <UiInput
          v-model="form.username"
          name="username"
          placeholder="请输入登录账号"
          autocomplete="username"
        />
        <UiInput
          v-model="form.password"
          type="password"
          name="password"
          placeholder="请输入登录密码"
          autocomplete="current-password"
          @keyup.enter="handleLogin"
        />
        <UiButton
          variant="primary"
          size="lg"
          type="submit"
          class="mt-1 w-full"
          :loading="loading"
        >
          登 录
        </UiButton>
      </form>
    </UiCard>
  </div>
</template>
