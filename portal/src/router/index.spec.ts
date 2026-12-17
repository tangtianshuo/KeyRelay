import { describe, expect, it } from 'vitest'

import router from './index'

describe('门户路由', () => {
  it('注册首页与会员登录两条路由，name 一律 PascalCase（路由 name ↔ 页面 defineOptions name 契约）', () => {
    const routePaths = router.getRoutes().map((route) => route.path)
    expect(routePaths).toContain('/')
    expect(routePaths).toContain('/login')

    const routeNames = router.getRoutes().map((route) => route.name)
    expect(routeNames).toContain('Home')
    expect(routeNames).toContain('Login')
  })

  it('路由切换后按 meta.title 更新浏览器标签页标题', async () => {
    await router.push('/login')
    await router.isReady()

    expect(document.title).toBe('KeyRelay - 会员登录')
  })
})
