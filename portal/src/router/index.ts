/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 门户路由定义：首页与会员登录两条静态路由，路由 name 一律 PascalCase（与页面 defineOptions name 对齐）
 */
import { createRouter, createWebHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'

import Home from '@/views/home/index.vue'
import Login from '@/views/login/index.vue'

declare module 'vue-router' {
  interface RouteMeta {
    /** 页面标题，写入浏览器标签页 */
    title?: string
  }
}

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'Home',
    component: Home,
    meta: { title: 'KeyRelay - 首页' },
  },
  {
    path: '/login',
    name: 'Login',
    component: Login,
    meta: { title: 'KeyRelay - 会员登录' },
  },
]

const router = createRouter({
  // base 取 Vite 注入的 BASE_URL（生产 /portal/ 子路径，见 vite.config.ts；开发态同前缀）
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
})

// 页面标题随路由切换写入浏览器标签页
router.afterEach((to) => {
  if (to.meta.title) {
    document.title = to.meta.title
  }
})

export default router
