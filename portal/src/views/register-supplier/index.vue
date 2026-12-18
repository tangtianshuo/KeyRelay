<!--
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 供应商入驻注册页（Tailwind 体系）：账号密码 + 联系方式（手机 / 邮箱 / 微信至少一项）+
 * 公开简称（可选），注册即开通（无审核，资质在供应商工作台随时补——供应商端重新设计 §5.1）
-->
<template>
  <div class="ui-container flex min-h-screen items-center justify-center py-10">
    <div class="w-full max-w-md">
      <RouterLink class="mb-8 flex items-center justify-center gap-2" to="/workbench">
        <span aria-hidden="true" class="grid size-8 place-items-center rounded-lg bg-primary text-base font-black text-primary-fg">K</span>
        <span class="text-lg font-bold text-fg">KeyRelay</span>
      </RouterLink>

      <UiCard class="relative p-6">
        <!-- 入驻卡边框光束：注册即开通的核心卖点强调 -->
        <BorderBeam radius="12px" :duration="6" />
        <h1 class="mb-1 text-lg font-semibold text-fg">
          供应商入驻注册
        </h1>
        <p class="mb-5 text-xs text-muted">
          注册即开通：可立即登录工作台维护报价，资质资料随时补充。
        </p>
        <form class="flex flex-col gap-4" novalidate @submit.prevent="handleRegister">
          <label class="block">
            <span class="mb-1.5 block text-[13px] font-medium text-muted">账号</span>
            <UiInput v-model="account" maxlength="32" autocomplete="username" placeholder="4-32 位字母、数字或下划线" />
            <span v-if="fieldError.account" class="mt-1 block text-xs text-danger">{{ fieldError.account }}</span>
          </label>
          <div class="grid grid-cols-2 gap-3">
            <label class="block">
              <span class="mb-1.5 block text-[13px] font-medium text-muted">昵称（可选）</span>
              <UiInput v-model="nickname" maxlength="64" placeholder="自动生成" />
            </label>
            <label class="block">
              <span class="mb-1.5 block text-[13px] font-medium text-muted">公开简称（可选）</span>
              <UiInput v-model="shortName" maxlength="64" placeholder="默认分配编号" />
              <span v-if="fieldError.shortName" class="mt-1 block text-xs text-danger">{{ fieldError.shortName }}</span>
            </label>
          </div>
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
          <div class="rounded-lg border border-dashed border-border p-3">
            <p class="mb-2 text-[13px] font-medium text-muted">
              联系方式（至少填写一项，仅平台可见）
            </p>
            <div class="grid grid-cols-3 gap-2">
              <UiInput v-model="contactPhone" type="tel" maxlength="32" placeholder="手机号" />
              <UiInput v-model="contactEmail" type="email" maxlength="128" placeholder="邮箱" />
              <UiInput v-model="contactWx" maxlength="64" placeholder="微信" />
            </div>
            <span v-if="fieldError.contact" class="mt-1 block text-xs text-danger">{{ fieldError.contact }}</span>
          </div>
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
            {{ submitting ? '注册中…' : '注册并开通供应商' }}
          </UiButton>
        </form>
        <p class="mt-5 text-center text-xs text-muted">
          只想采购？
          <RouterLink class="font-medium text-primary hover:underline" to="/register">
            注册采购账号
          </RouterLink>
          <span class="mx-1">·</span>
          <RouterLink class="font-medium text-primary hover:underline" to="/login">
            直接登录
          </RouterLink>
        </p>
      </UiCard>
    </div>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'

import { resolveErrorMessage } from '@/api/http'
import { BorderBeam } from '@/components/effects'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'
import UiInput from '@/components/ui/UiInput.vue'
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
const fieldError = reactive({ account: '', shortName: '', password: '', confirm: '', contact: '' })
const submitError = ref('')
const submitting = ref(false)

function validate(): boolean {
  fieldError.account = ACCOUNT_PATTERN.test(account.value) ? '' : '账号须为 4-32 位字母、数字或下划线'
  fieldError.shortName = shortName.value.length <= 64 ? '' : '简称不能超过 64 个字符'
  fieldError.password = PASSWORD_PATTERN.test(password.value) ? '' : '密码须为 8-64 位且同时包含字母与数字'
  fieldError.confirm = confirmPassword.value === password.value ? '' : '两次输入的密码不一致'
  fieldError.contact = (contactPhone.value || contactEmail.value || contactWx.value) ? '' : '联系方式至少填写一项（手机号 / 邮箱 / 微信）'
  return !fieldError.account && !fieldError.shortName && !fieldError.password && !fieldError.confirm && !fieldError.contact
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
