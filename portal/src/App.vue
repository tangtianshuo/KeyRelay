<!--
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 应用根组件：主题初始化（明暗双主题）+ 全局 toast 宿主 + 路由出口（页面切换淡入过渡）
-->
<template>
  <PortalHeader v-if="!hideChrome" />
  <router-view v-slot="{ Component }">
    <transition
      enter-active-class="transition-all duration-300 ease-out"
      enter-from-class="opacity-0 translate-y-1.5"
      enter-to-class="opacity-100 translate-y-0"
      mode="out-in"
    >
      <component :is="Component" />
    </transition>
  </router-view>
  <UiToastHost />
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'

import PortalHeader from '@/components/PortalHeader.vue'
import UiToastHost from '@/components/ui/UiToastHost.vue'
import { initTheme } from '@/utils/theme'

const route = useRoute()

/** 沉浸表单页（登录 / 注册双入口）不挂全局导航，自带品牌回链 */
const HIDE_CHROME_PATHS = ['/login', '/register', '/register-supplier']
const hideChrome = computed(() => HIDE_CHROME_PATHS.includes(route.path))

onMounted(() => {
  initTheme()
})
</script>
