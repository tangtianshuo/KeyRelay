/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 门户路由定义：首页（商品目录）/ 登录 / 注册 / 供应商工作台 + 商城购买链路
 * （详情 / 结算 / 支付结果 / 我的订单 / 售后工单），路由 name 一律 PascalCase（与页面 defineOptions name 对齐）
 */
import { createRouter, createWebHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'

import { useAuthStore } from '@/stores/auth'
import Cases from '@/views/cases/index.vue'
import Checkout from '@/views/checkout/index.vue'
import Hall from '@/views/hall/index.vue'
import Home from '@/views/home/index.vue'
import MyInquiries from '@/views/inquiries/index.vue'
import Login from '@/views/login/index.vue'
import MyOrders from '@/views/orders/index.vue'
import PayResult from '@/views/pay-result/index.vue'
import Product from '@/views/product/index.vue'
import Register from '@/views/register/index.vue'
import RegisterSupplier from '@/views/register-supplier/index.vue'
import Workbench from '@/views/workbench/index.vue'

declare module 'vue-router' {
  interface RouteMeta {
    /** 页面标题，写入浏览器标签页 */
    title?: string
    /** 登录受限：未登录访问跳转登录页并携回跳地址 */
    requiresAuth?: boolean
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
  {
    path: '/register',
    name: 'Register',
    component: Register,
    meta: { title: 'KeyRelay - 会员注册' },
  },
  {
    // 报价大厅（公开浏览，未登录可看；询价动作在页内按登录态分流）
    path: '/hall',
    name: 'QuoteHall',
    component: Hall,
    meta: { title: 'KeyRelay - 报价大厅' },
  },
  {
    path: '/my/inquiries',
    name: 'MyInquiries',
    component: MyInquiries,
    meta: { title: 'KeyRelay - 我的询价', requiresAuth: true, role: 'buyer' },
  },
  {
    path: '/register-supplier',
    name: 'RegisterSupplier',
    component: RegisterSupplier,
    meta: { title: 'KeyRelay - 供应商入驻注册' },
  },
  {
    path: '/workbench',
    name: 'Workbench',
    component: Workbench,
    meta: { title: 'KeyRelay - 供应商工作台', requiresAuth: true, role: 'supplier' },
  },
  {
    // 商品详情（公开可看；购买动作在页内按登录态分流）
    path: '/product/:id',
    name: 'ProductDetail',
    component: Product,
    meta: { title: 'KeyRelay - 商品详情' },
  },
  {
    path: '/checkout/:id',
    name: 'OrderCheckout',
    component: Checkout,
    meta: { title: 'KeyRelay - 确认下单', requiresAuth: true, role: 'buyer' },
  },
  {
    path: '/pay/:orderNo',
    name: 'PayResult',
    component: PayResult,
    meta: { title: 'KeyRelay - 支付结果', requiresAuth: true, role: 'buyer' },
  },
  {
    path: '/my/orders',
    name: 'MyOrders',
    component: MyOrders,
    meta: { title: 'KeyRelay - 我的订单', requiresAuth: true, role: 'buyer' },
  },
  {
    path: '/my/cases',
    name: 'MyCases',
    component: Cases,
    meta: { title: 'KeyRelay - 售后工单', requiresAuth: true, role: 'buyer' },
  },
]

const router = createRouter({
  // base 取 Vite 注入的 BASE_URL（生产 /portal/ 子路径，见 vite.config.ts；开发态同前缀）
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
})

// 受限页守卫：每次导航先从 localStorage 恢复会话内存态（对齐 http 层静默续期写入的令牌），
// 未登录访问受限页跳转登录页并记录回跳地址
router.beforeEach((to) => {
  const authStore = useAuthStore()
  authStore.loadSession()
  if (to.meta.requiresAuth && !authStore.isLoggedIn) {
    return { path: '/login', query: { redirect: to.fullPath } }
  }
  // 角色分区守卫（角色定型互斥的体验层；服务端接口校验才是硬边界）：
  // 未到角色不符时按身份回各自首屏——supplier 落工作台、buyer / 游客按回跳或首页
  const requiredRole = to.meta.role as string | undefined
  if (requiredRole && authStore.isLoggedIn && authStore.role !== requiredRole) {
    return { path: authStore.role === 'supplier' ? '/workbench' : '/' }
  }
  // 已登录供应商访问目录 / 详情首屏（无 meta.role 的公开页）：重定向工作台（供应商不采购）
  if (authStore.isLoggedIn && authStore.isSupplier && (to.path === '/' || to.path === '/register' || to.path === '/register-supplier')) {
    return { path: '/workbench' }
  }
})

// 页面标题随路由切换写入浏览器标签页
router.afterEach((to) => {
  if (to.meta.title) {
    document.title = to.meta.title
  }
})

export default router
