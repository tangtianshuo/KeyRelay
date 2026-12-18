<!--
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 门户顶栏（Tailwind 体系）：sticky 毛玻璃 + 按角色渲染的导航（角色定型互斥——供应商只见
 * 工作台、采购人只见采购区）+ 明暗主题切换（UI/UX 重构设计 §6.1）
-->
<template>
  <header class="sticky top-0 z-40 border-b border-border/60 bg-card/70 backdrop-blur-md">
    <div class="ui-container flex h-14 items-center justify-between">
      <RouterLink class="flex items-center gap-2" :to="authStore.isLoggedIn && authStore.isSupplier ? '/workbench' : '/'">
        <span aria-hidden="true" class="grid size-7 place-items-center rounded-lg bg-primary text-sm font-black text-primary-fg">K</span>
        <span class="text-[15px] font-bold tracking-wide text-fg">KeyRelay</span>
      </RouterLink>
      <nav class="flex items-center gap-1 text-sm">
        <template v-if="authStore.isLoggedIn && authStore.isSupplier">
          <RouterLink class="nav-link" to="/workbench">
            供应商工作台
          </RouterLink>
          <span class="mx-1 text-muted">{{ authStore.member?.nickname || '供应商' }}</span>
          <button class="nav-link" type="button" @click="handleLogout">
            退出登录
          </button>
        </template>
        <template v-else-if="authStore.isLoggedIn">
          <RouterLink class="nav-link" to="/">
            首页
          </RouterLink>
          <RouterLink class="nav-link" to="/hall">
            报价大厅
          </RouterLink>
          <RouterLink class="nav-link" to="/my/orders">
            我的订单
          </RouterLink>
          <RouterLink class="nav-link" to="/my/inquiries">
            我的询价
          </RouterLink>
          <RouterLink class="nav-link" to="/my/cases">
            售后工单
          </RouterLink>
          <span class="mx-1 text-muted">{{ authStore.member?.nickname || '会员' }}</span>
          <button class="nav-link" type="button" @click="handleLogout">
            退出登录
          </button>
        </template>
        <template v-else>
          <RouterLink class="nav-link" to="/">
            首页
          </RouterLink>
          <RouterLink class="nav-link" to="/login">
            会员登录
          </RouterLink>
          <RouterLink class="nav-link" to="/register">
            注册采购账号
          </RouterLink>
          <RouterLink
            class="ml-1 inline-flex h-8 items-center rounded-lg bg-primary px-3 font-medium text-primary-fg transition hover:brightness-110"
            to="/register-supplier"
          >
            供应商入驻
          </RouterLink>
        </template>
        <button
          class="ml-1 grid size-8 place-items-center rounded-lg text-muted transition hover:bg-primary-soft hover:text-primary"
          type="button"
          :title="isDark ? '切换到明色' : '切换到暗色'"
          @click="toggleTheme"
        >
          <Sun v-if="isDark" class="size-4" />
          <Moon v-else class="size-4" />
        </button>
      </nav>
    </div>
  </header>
</template>

<script setup lang="ts">
import { Moon, Sun } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'

import { useAuthStore } from '@/stores/auth'
import { applyTheme, getStoredTheme, setTheme } from '@/utils/theme'

defineOptions({ name: 'PortalHeader' })

const router = useRouter()
const authStore = useAuthStore()

const isDark = ref(getStoredTheme() === 'dark')
const themeIcon = computed(() => (isDark.value ? Sun : Moon))
void themeIcon.value

function toggleTheme() {
  isDark.value = !isDark.value
  setTheme(isDark.value ? 'dark' : 'light')
  applyTheme(isDark.value ? 'dark' : 'light')
}

/** 退出登录：服务端吊销后按角色回各自首屏（store 内已保证本地清理不因接口失败阻塞） */
async function handleLogout() {
  const wasSupplier = authStore.isSupplier
  await authStore.logout()
  router.push(wasSupplier ? '/login' : '/')
}
</script>

<style scoped>
.nav-link {
  display: inline-flex;
  align-items: center;
  height: 32px;
  padding-inline: 10px;
  border-radius: 8px;
  color: var(--ui-fg-muted);
  transition: all 0.2s ease;
}

.nav-link:hover {
  color: var(--ui-primary);
  background: var(--ui-primary-soft);
}

.nav-link.router-link-active {
  color: var(--ui-primary);
  background: var(--ui-primary-soft);
}
</style>
