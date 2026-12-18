import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { saveStoredAuth } from '@/utils/auth-storage'

import router from './index'

describe('门户路由', () => {
  beforeEach(() => {
    // 受限页守卫消费 auth store：测试需挂载 Pinia 并隔离本地会话
    setActivePinia(createPinia())
    localStorage.clear()
  })

  it('注册基础页与商城购买链路全部路由，name 一律 PascalCase（路由 name ↔ 页面 defineOptions name 契约）', () => {
    const routePaths = router.getRoutes().map((route) => route.path)
    expect(routePaths).toEqual(expect.arrayContaining([
      '/',
      '/login',
      '/register',
      '/workbench',
      '/product/:id',
      '/checkout/:id',
      '/pay/:orderNo',
      '/my/orders',
      '/my/cases',
    ]))

    const routeNames = router.getRoutes().map((route) => route.name)
    expect(routeNames).toEqual(expect.arrayContaining([
      'Home',
      'Login',
      'Register',
      'Workbench',
      'ProductDetail',
      'OrderCheckout',
      'PayResult',
      'MyOrders',
      'MyCases',
    ]))
  })

  it('商品详情页公开可看（不挂 requiresAuth），结算 / 支付结果 / 我的订单 / 工单受限', () => {
    const byName = new Map(router.getRoutes().map((route) => [route.name, route]))
    expect(byName.get('ProductDetail')?.meta.requiresAuth).toBeUndefined()
    expect(byName.get('OrderCheckout')?.meta.requiresAuth).toBe(true)
    expect(byName.get('PayResult')?.meta.requiresAuth).toBe(true)
    expect(byName.get('MyOrders')?.meta.requiresAuth).toBe(true)
    expect(byName.get('MyCases')?.meta.requiresAuth).toBe(true)
  })

  it('路由切换后按 meta.title 更新浏览器标签页标题', async () => {
    await router.push('/login')
    await router.isReady()

    expect(document.title).toBe('KeyRelay - 会员登录')
  })

  it('未登录访问受限页跳转登录页并携回跳地址', async () => {
    await router.push('/workbench')

    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.redirect).toBe('/workbench')

    await router.push('/my/orders')

    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.redirect).toBe('/my/orders')
  })

  it('已登录采购人访问受限采购页正常放行，但访问工作台应弹回首页（角色互斥）', async () => {
    saveStoredAuth({ accessToken: 'access-token', refreshToken: 'refresh-token', expiresIn: 900, role: 'buyer', nickname: 'tester' })

    await router.push('/my/orders')

    expect(router.currentRoute.value.path).toBe('/my/orders')

    await router.push('/workbench')

    expect(router.currentRoute.value.path).toBe('/')
  })

  it('已登录供应商访问工作台放行，访问采购区（我的订单）应弹回工作台（角色互斥）', async () => {
    saveStoredAuth({ accessToken: 'access-token', refreshToken: 'refresh-token', expiresIn: 900, role: 'supplier', nickname: 'supplier' })

    await router.push('/workbench')

    expect(router.currentRoute.value.path).toBe('/workbench')

    await router.push('/my/orders')

    expect(router.currentRoute.value.path).toBe('/workbench')

    // 供应商访问目录首页也应重定向工作台（供应商不采购——角色拆分设计 §5.2）
    await router.push('/')

    expect(router.currentRoute.value.path).toBe('/workbench')
  })
})
