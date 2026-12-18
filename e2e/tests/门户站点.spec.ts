// 门户站点冒烟用例：portal 商城门户（M2 起首页为真实在售目录，空库时展示空态）——
// 验证门户首页与会员登录页可达、品牌与目录区就位、登录表单交互不跳转（占位逻辑已被真实登录替换，此处验证表单交互）
import { expect, test } from '@playwright/test'

/** portal 独立端口（与运营站 web 的 5180 并存，见 portal/vite.config.ts） */
const PORTAL_BASE = 'http://localhost:5181/portal/'

test.describe('门户站点（portal）', () => {
  test('首页应渲染品牌条与商品目录区（空库展示空态，有库展示商品卡）', async ({ page }) => {
    await page.goto(PORTAL_BASE)
    await expect(page).toHaveTitle(/KeyRelay/)
    await expect(page.getByRole('link', { name: 'KeyRelay' })).toBeVisible()
    await expect(page.getByRole('heading', { name: '官 key 分发平台' })).toBeVisible()
    await expect(page.getByRole('heading', { name: '自营商品' })).toBeVisible()
  })

  test('登录页应渲染真实表单且可交互（会员会话 M1 已接入）', async ({ page }) => {
    await page.goto(`${PORTAL_BASE}login`)
    await expect(page).toHaveTitle(/KeyRelay/)
    await expect(page.getByRole('heading', { name: '会员登录' })).toBeVisible()
    const account = page.getByPlaceholder('4-32 位字母、数字或下划线')
    const password = page.getByPlaceholder('8-64 位，须包含字母与数字')
    await expect(account).toBeVisible()
    await expect(password).toBeVisible()
    const submit = page.getByRole('button', { name: '登录' })
    await expect(submit).toBeVisible()

    // 真实表单交互：填错凭据提交会被服务端拒绝并展示错误（不再是占位 console.warn）
    await account.fill('nosuchuser0001')
    await password.fill('wrongpass999')
    await submit.click()
    await expect(page.getByText(/账号或密码错误|登录失败/).first()).toBeVisible({ timeout: 10_000 })
    expect(page.url()).toContain('/login')
  })

  test('首页与登录页应经导航互达', async ({ page }) => {
    await page.goto(PORTAL_BASE)
    await page.getByRole('link', { name: '会员登录' }).click()
    await expect(page).toHaveURL(/\/login$/)
    await page.getByRole('link', { name: 'KeyRelay' }).first().click()
    await expect(page.getByRole('heading', { name: '自营商品' })).toBeVisible()
  })
})
