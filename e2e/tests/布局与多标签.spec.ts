// 纯前端链路用例：验证布局门面——骨架渲染、菜单导航、多标签操作（开 / 关 / 批量 / 刷新）、侧栏收起与主题切换（认证态经路由 mock 建立）
// 页签 / 缓存验收载体为用户管理页（keep-alive 开启且带搜索输入；旧业务页（商品 / 应用管理）已随商城化剥离删除）
import { expect, test } from '@playwright/test'

import { mockAuthState } from './support/auth'

/**
 * 用例涉及页面的数据接口 mock（用户管理页）：本组为纯前端链路，避免页面请求带假 token 打到
 * 真实后端被 401 整页接管。注意用函数谓词而非 glob 匹配——分页请求携带 pageNo / pageSize 等 query，
 * glob 不匹配带 query 的 URL，一旦漏 mock 命中真后端，401 会触发 http 层整页跳登录
 * （假 token 又被守卫弹回首页，症状极具迷惑性）
 */
async function mockPageApi(page: import('@playwright/test').Page): Promise<void> {
  // 字典三件套的简单清单（DictSelect / DictTag 渲染依赖）
  await page.route(
    url => url.pathname === '/api/system/dict/list-all-simple',
    route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ code: 0, data: [] }),
    }),
  )
  // 用户管理页（多标签验收载体）：分页列表与部门筛选树数据源
  await page.route(
    url => url.pathname === '/api/system/user/page',
    route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ code: 0, data: { list: [], total: 0 } }),
    }),
  )
  await page.route(
    url => url.pathname === '/api/system/dept/list',
    route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ code: 0, data: [] }),
    }),
  )
}

test.beforeEach(async ({ page }) => {
  await mockAuthState(page)
  await mockPageApi(page)
})

/** 页签元素定位（fullPath 为 data-fullpath 属性） */
function tagOf(page: import('@playwright/test').Page, fullPath: string) {
  return page.locator(`.apphub-tag[data-fullpath="${fullPath}"]`)
}

/** 右键菜单项定位（每个页签都挂有完整下拉 DOM，须过滤到当前可见的那份） */
function contextItem(page: import('@playwright/test').Page, name: string) {
  return page.getByRole('menuitem', { name }).filter({ visible: true })
}

test.describe('布局门面', () => {
  test('骨架渲染：品牌区、侧栏菜单、标签栏与首页固定签', async ({ page }) => {
    await page.goto('/')

    // 顶栏品牌（类选择器精确断言，避免与首页大标题同文案冲突）
    await expect(page.locator('.apphub-logo-title')).toHaveText('KeyRelay 运营站')
    // 品牌图形标为浮卡层叠 SVG（防占位字母回退，规格见 docs/前端/品牌与Logo设计.md）
    await expect(page.locator('svg.apphub-logo-mark')).toBeVisible()
    await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', /favicon\.svg$/)
    // 侧栏菜单（role=menubar 契约）
    await expect(page.getByRole('menuitem', { name: '工作台' })).toBeVisible()
    // 标签栏首页固定签 + 右侧操作
    await expect(tagOf(page, '/home')).toBeVisible()
    await expect(page.locator('.apphub-tags-bar').getByTitle('刷新当前页')).toBeVisible()
  })

  test('侧栏分组默认收起，点击展开后再收起（工作台叶子项不受影响）', async ({ page }) => {
    // 系统管理分组标注 menuDefaultCollapsed（默认收起），展开 / 收起由点击驱动；
    // 工作台首页路由仅需登录不挂权限点，默认权限集（用户管理查询）即可渲染布局
    await page.goto('/')

    const systemGroup = page.getByRole('menuitem', { name: '系统管理' })
    const userItem = page.getByRole('menuitem', { name: '用户管理' })

    // 默认状态：系统管理分组收起（meta.menuDefaultCollapsed），工作台叶子项始终可见
    await expect(page.getByRole('menuitem', { name: '工作台' })).toBeVisible()
    await expect(userItem).toBeHidden()

    // 展开系统管理：子项可见
    await systemGroup.click()
    await expect(userItem).toBeVisible()

    // 再次点击收起：子项隐藏
    await systemGroup.click()
    await expect(userItem).toBeHidden()
  })

  test('菜单导航落签，关闭页签回到相邻签', async ({ page }) => {
    await page.goto('/')

    // 系统管理分组默认收起，先展开再进入用户管理
    await page.getByRole('menuitem', { name: '系统管理' }).click()
    await page.getByRole('menuitem', { name: '用户管理' }).click()
    await expect(page.getByPlaceholder('账号模糊匹配')).toBeVisible()
    await expect(tagOf(page, '/system/user')).toBeVisible()

    // 关闭当前签：回到左邻（首页固定签）
    await tagOf(page, '/system/user').hover()
    await tagOf(page, '/system/user').locator('.apphub-tag-close').click()
    await expect(tagOf(page, '/system/user')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: '运营工作台' })).toBeVisible()
  })
})

test.describe('多标签操作', () => {
  test('query 分立页签与右键批量关闭', async ({ page }) => {
    // 直链带不同 query 依次落地：fullPath 一签，分立三个页签（含无参数原签）。
    // 每次落地即断言落签——整页导航的落签在路由守卫异步完成后发生，连续 goto 会打断上一次落签
    await page.goto('/system/user')
    await expect(tagOf(page, '/system/user')).toBeVisible()
    await page.goto('/system/user?from=a')
    await expect(tagOf(page, '/system/user?from=a')).toBeVisible()
    await page.goto('/system/user?from=b')
    await expect(tagOf(page, '/system/user?from=b')).toBeVisible()

    // 在 from=b 签上右键「关闭其他」：仅剩首页与 from=b
    await tagOf(page, '/system/user?from=b').click({ button: 'right' })
    await contextItem(page, '关闭其他').click()
    await expect(tagOf(page, '/system/user')).toHaveCount(0)
    await expect(tagOf(page, '/system/user?from=a')).toHaveCount(0)
    await expect(tagOf(page, '/system/user?from=b')).toBeVisible()
  })

  test('刷新页签强制重建实例（keep-alive 缓存排除）', async ({ page }) => {
    // 用户管理页承担 keep-alive / 刷新重建的验证载体（keep-alive 开启且带搜索输入）
    await page.goto('/system/user')
    await expect(tagOf(page, '/system/user')).toBeVisible()

    // 搜索关键字即页面状态：切走切回应保留（keep-alive 缓存生效）
    const keyword = page.getByPlaceholder('账号模糊匹配')
    await keyword.fill('admin')
    await tagOf(page, '/home').click()
    await tagOf(page, '/system/user').click()
    await expect(keyword).toHaveValue('admin')

    // 右键「刷新页签」：缓存排除 + 实例重建，关键字清空
    await tagOf(page, '/system/user').click({ button: 'right' })
    await contextItem(page, '刷新页签').click()
    await expect(keyword).toHaveValue('')
  })
})

test.describe('外观状态', () => {
  test('侧栏收起并持久化', async ({ page }) => {
    await page.goto('/')

    await page.getByTitle('收起侧栏').click()
    await expect(page.locator('.apphub-sidebar.collapsed')).toBeVisible()

    // 刷新后保持收起（APPHUB_APP 持久化）
    await page.reload()
    await expect(page.locator('.apphub-sidebar.collapsed')).toBeVisible()
  })

  test('主题切换：深色模式落 html.dark 类', async ({ page }) => {
    await page.goto('/')

    await page.getByTitle('主题设置').click()
    await page.getByText('深色').click()
    await expect(page.locator('html')).toHaveClass(/dark/)

    // 刷新后保持深色
    await page.reload()
    await expect(page.locator('html')).toHaveClass(/dark/)
  })
})
