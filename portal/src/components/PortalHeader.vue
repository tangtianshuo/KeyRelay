<!--
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 门户顶栏：品牌 + 首页/工作台/我的订单/售后工单导航与会员会话区
 * （未登录展示登录/注册入口，已登录展示昵称与退出登录）
-->
<template>
  <header class="portal-header">
    <div class="portal-container portal-header-inner">
      <RouterLink class="portal-brand" to="/">
        KeyRelay
      </RouterLink>
      <nav class="portal-header-nav">
        <RouterLink class="portal-nav-link" to="/">
          首页
        </RouterLink>
        <template v-if="authStore.isLoggedIn">
          <RouterLink class="portal-nav-link" to="/my/orders">
            我的订单
          </RouterLink>
          <RouterLink class="portal-nav-link" to="/my/cases">
            售后工单
          </RouterLink>
          <RouterLink class="portal-nav-link" to="/workbench">
            供应商工作台
          </RouterLink>
          <span class="portal-nav-user">{{ authStore.member?.nickname || '会员' }}</span>
          <button class="portal-nav-link portal-nav-button" type="button" @click="handleLogout">
            退出登录
          </button>
        </template>
        <template v-else>
          <RouterLink class="portal-nav-link" to="/login">
            会员登录
          </RouterLink>
          <RouterLink class="portal-nav-link" to="/register">
            会员注册
          </RouterLink>
        </template>
      </nav>
    </div>
  </header>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'

import { useAuthStore } from '@/stores/auth'

defineOptions({ name: 'PortalHeader' })

const router = useRouter()
const authStore = useAuthStore()

/** 退出登录：服务端吊销后回首页（store 内已保证本地清理不因接口失败阻塞） */
async function handleLogout() {
  await authStore.logout()
  router.push('/')
}
</script>
