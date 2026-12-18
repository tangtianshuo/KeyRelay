<!--
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 门户顶栏：品牌 + 按角色渲染的导航（角色定型互斥——供应商只见工作台、采购人只见采购区）
 * （未登录展示登录/注册入口，已登录展示昵称与退出登录）
-->
<template>
  <header class="portal-header">
    <div class="portal-container portal-header-inner">
      <RouterLink class="portal-brand" :to="authStore.isLoggedIn && authStore.isSupplier ? '/workbench' : '/'">
        KeyRelay
      </RouterLink>
      <nav class="portal-header-nav">
        <template v-if="authStore.isLoggedIn && authStore.isSupplier">
          <!-- 供应商区：不出现任何采购入口（角色互斥，服务端接口另有强校验） -->
          <RouterLink class="portal-nav-link" to="/workbench">
            供应商工作台
          </RouterLink>
          <span class="portal-nav-user">{{ authStore.member?.nickname || '供应商' }}</span>
          <button class="portal-nav-link portal-nav-button" type="button" @click="handleLogout">
            退出登录
          </button>
        </template>
        <template v-else-if="authStore.isLoggedIn">
          <!-- 采购区：不出现工作台入口 -->
          <RouterLink class="portal-nav-link" to="/">
            首页
          </RouterLink>
          <RouterLink class="portal-nav-link" to="/hall">
            报价大厅
          </RouterLink>
          <RouterLink class="portal-nav-link" to="/my/orders">
            我的订单
          </RouterLink>
          <RouterLink class="portal-nav-link" to="/my/inquiries">
            我的询价
          </RouterLink>
          <RouterLink class="portal-nav-link" to="/my/cases">
            售后工单
          </RouterLink>
          <span class="portal-nav-user">{{ authStore.member?.nickname || '会员' }}</span>
          <button class="portal-nav-link portal-nav-button" type="button" @click="handleLogout">
            退出登录
          </button>
        </template>
        <template v-else>
          <RouterLink class="portal-nav-link" to="/">
            首页
          </RouterLink>
          <RouterLink class="portal-nav-link" to="/login">
            会员登录
          </RouterLink>
          <RouterLink class="portal-nav-link" to="/register">
            注册采购账号
          </RouterLink>
          <RouterLink class="portal-nav-link" to="/register-supplier">
            供应商入驻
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

/** 退出登录：服务端吊销后按角色回各自首屏（store 内已保证本地清理不因接口失败阻塞） */
async function handleLogout() {
  const wasSupplier = authStore.isSupplier
  await authStore.logout()
  router.push(wasSupplier ? '/login' : '/')
}
</script>
