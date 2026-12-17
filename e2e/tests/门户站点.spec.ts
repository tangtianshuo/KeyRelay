// 门户站点冒烟用例：portal 商城门户为纯前端占位骨架（M0），不依赖后端——
// 验证门户首页与会员登录页可达、品牌与占位文案就位、登录表单交互不跳转（真实登录链路 M1 接入后补全链路用例）
import { expect, test } from '@playwright/test'

/** portal 独立端口（与运营站 web 的 5180 并存，见 portal/vite.config.ts） */
const PORTAL_BASE = 'http://localhost:5181/portal/'

test.describe('门户站点（portal）', () => {
  test('首页应渲染品牌条、slogan 与商品目录占位', async ({ page }) => {
    await page.goto(PORTAL_BASE)
    await expect(page).toHaveTitle(/KeyRelay/)
    await expect(page.getByRole('link', { name: 'KeyRelay' })).toBeVisible()
    await expect(page.getByRole('heading', { name: '虚拟密钥安全交付平台' })).toBeVisible()
    await expect(page.getByText('商品目录建设中')).toBeVisible()
    await expect(page.getByText('在售商品审核上架后将在此陈列')).toBeVisible()
  })

  test('登录页应渲染表单且占位提交不跳转（登录接口 M1 接入）', async ({ page }) => {
    await page.goto(`${PORTAL_BASE}login`)
    await expect(page).toHaveTitle(/KeyRelay/)
    await expect(page.getByRole('heading', { name: '会员登录' })).toBeVisible()
    const account = page.getByPlaceholder('手机号 / 邮箱 / 用户名')
    const password = page.getByPlaceholder('请输入密码')
    await expect(account).toBeVisible()
    await expect(password).toBeVisible()
    const submit = page.getByRole('button', { name: '登录' })
    await expect(submit).toBeVisible()

    // 占位提交：填表点击后不发生路由跳转（仍停留登录页，提示走 console 警告）
    await account.fill('demo-user')
    await password.fill('demo-pass-123')
    const consoleWarn = page.waitForEvent('console', message => message.type() === 'warning')
    await submit.click()
    await expect(consoleWarn).resolves.toBeTruthy()
    expect(page.url()).toContain('/login')
  })

  test('首页与登录页应经导航互达', async ({ page }) => {
    await page.goto(PORTAL_BASE)
    await page.getByRole('link', { name: '会员登录' }).click()
    await expect(page).toHaveURL(/\/login$/)
    await page.getByRole('link', { name: 'KeyRelay' }).first().click()
    await expect(page.getByText('商品目录建设中')).toBeVisible()
  })
})
