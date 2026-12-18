// 全链路购买验收（真实后端 + 真实库）：API 准备「供应商注册即开通 → 商品上架 → 卡密导入」数据
// （角色拆分后供应商与买家是两个账号；自营商品链路沿用审核定价），
// 浏览器验收买家「目录 → 详情 → 下单 → 模拟支付 → 取码」与运营「订单可见」两条链路——
// 规划 M2 验收要求「另跑 Playwright 的采购、供货和运营流程」。无库环境（后端不可达）自动跳过。
import type { APIRequestContext, Page } from '@playwright/test'
import { expect, test } from '@playwright/test'

const PORTAL = 'http://localhost:5181/portal/'
const WEB = 'http://localhost:5180/'
const API = 'http://localhost:3000/api'

/** 后端可达探测（无库环境跳过整组） */
async function backendReady(request: APIRequestContext): Promise<boolean> {
  try {
    await request.get(`${API}/health`, { timeout: 3000 })
    return true
  }
  catch {
    return false
  }
}

async function apiLoginAdmin(request: APIRequestContext): Promise<string> {
  const res = await request.post(`${API}/system/auth/login`, { data: { username: 'admin', password: 'admin123' } })
  expect(res.ok()).toBeTruthy()
  const { data } = await await res.json() as never as { data: { token: string } }
  return data.token
}

async function apiJson(request: APIRequestContext, token: string, method: string, path: string, data?: unknown): Promise<Record<string, unknown>> {
  const res = await request.fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    data: data === undefined ? undefined : JSON.stringify(data),
  })
  const body = await res.json() as { code: number, message: string, data: unknown }
  return { ...body, __status: res.status() }
}

/** 会员注册并登录（password 凭证；已存在则直接登录） */
async function apiRegisterMember(request: APIRequestContext, identifier: string, password: string): Promise<string> {
  const reg = await apiJson(request, '', 'POST', '/member/auth/register', {
    type: 'password', identifier, credential: password, nickname: `买家${identifier.slice(-4)}`,
  })
  if (reg.code === 0) {
    return (reg.data as { accessToken: string }).accessToken
  }
  const login = await apiJson(request, '', 'POST', '/member/auth/login', { type: 'password', identifier, credential: password })
  expect(login.code, `会员登录应成功：${login.message}`).toBe(0)
  return (login.data as { accessToken: string }).accessToken
}

test.describe('全链路购买（真实后端）', () => {
  let ready = false
  let adminToken: string
  let buyerToken: string
  let supplierToken: string
  let productId = ''
  let retailPrice = 1200
  const buyerId = `e2ebuyer${Math.random().toString(36).slice(2, 8)}`.slice(0, 24)
  const buyerPassword = 'Buyer1234xx'
  const supplierId = `e2esupp${Math.random().toString(36).slice(2, 8)}`.slice(0, 24)
  let cardPlain = ''

  /** 供应商注册即开通（无审核）：register-supplier 单事务建会员与主体 */
  async function apiRegisterSupplier(request: APIRequestContext, identifier: string, password: string): Promise<string> {
    const reg = await apiJson(request, '', 'POST', '/member/auth/register-supplier', {
      type: 'password', identifier, credential: password, contactPhone: '13800000000', nickname: '演练供应商',
    })
    expect(reg.code, `供应商注册应成功：${reg.message}`).toBe(0)
    return (reg.data as { accessToken: string }).accessToken
  }

  test.beforeAll(async ({ request }) => {
    ready = await backendReady(request)
    if (!ready)
      return
    adminToken = await apiLoginAdmin(request)
    buyerToken = await apiRegisterMember(request, buyerId, buyerPassword)
    supplierToken = await apiRegisterSupplier(request, supplierId, 'Supplier1234xx')

    // 平台先录模型字典（报价引用前置，自营商品链路不依赖；此处建一条保证模型库非空供后续用例复用）
    await apiJson(request, adminToken, 'POST', '/shop/models', {
      vendor: 'E2E厂商', name: `e2e-model-${Date.now() % 100000}`, displayName: 'e2e 演练模型',
    })

    // 供应商创建商品 → 提交审核 → 运营定价（通过审核）→ 上架 → 导入两枚卡密（注册即开通，无入驻审核环节）
    const created = await apiJson(request, supplierToken, 'POST', '/supply/products', {
      title: `e2e 演练商品 ${Date.now() % 100000}`,
      category: '演练',
      redemptionFamily: `e2e-${Date.now()}`,
      spec: 'e2e 规格',
      usageNote: 'e2e 兑换说明',
      afterSaleNote: 'e2e 售后条件',
    })
    expect(created.code).toBe(0)
    productId = (created.data as { id: string }).id
    await apiJson(request, supplierToken, 'POST', `/supply/products/${productId}/submit`)
    const priced = await apiJson(request, adminToken, 'PUT', `/shop/products/${productId}/review`, { decision: 'approved', retailPrice })
    expect(priced.code).toBe(0)
    await apiJson(request, supplierToken, 'POST', `/supply/products/${productId}/on-sale`)
    cardPlain = `E2E-CARD-${Math.random().toString(36).slice(2, 10).toUpperCase()}`
    const batch = await apiJson(request, supplierToken, 'POST', `/supply/products/${productId}/batches`, {
      keys: [cardPlain, `E2E-CARD-${Math.random().toString(36).slice(2, 10).toUpperCase()}`],
      supplyPrice: 600,
      requestNo: `e2e-batch-${Date.now()}`,
    })
    expect(batch.code).toBe(0)
    expect((batch.data as { success: number }).success).toBe(2)
  })

  const skipIfNoBackend = (testFn: (args: { page: Page }) => Promise<void>) =>
    async ({ page }: { page: Page }) => {
      test.skip(!ready, '后端不可达（无库环境），全链路用例跳过')
      await testFn({ page })
    }

  test('门展应展示刚上架的演练商品', skipIfNoBackend(async ({ page }) => {
    await page.goto(PORTAL)
    await page.getByPlaceholder(/搜索/).fill('e2e 演练商品')
    await expect(page.getByText('e2e 演练商品').first()).toBeVisible({ timeout: 10_000 })
  }))

  test('买家 UI 全链路：详情 → 下单 → 模拟支付 → 取码得原卡密', skipIfNoBackend(async ({ page }) => {
    // UI 登录买家
    await page.goto(`${PORTAL}login`)
    await page.getByPlaceholder('4-32 位字母、数字或下划线').fill(buyerId)
    await page.getByPlaceholder('8-64 位，须包含字母与数字').fill(buyerPassword)
    await page.getByRole('button', { name: '登录' }).click()
    await expect(page).toHaveURL(/workbench|\/$/)

    // 目录 → 详情
    await page.goto(PORTAL)
    await page.getByPlaceholder(/搜索/).fill('e2e 演练商品')
    await page.getByText('e2e 演练商品').first().click()
    await expect(page).toHaveURL(/\/product\//)

    // 下单确认弹层 →「去支付」进结算页 → 提交订单 → 支付结果页
    await page.getByRole('button', { name: '立即购买' }).click()
    await page.getByRole('button', { name: '去支付' }).click()
    await expect(page).toHaveURL(/\/checkout\//, { timeout: 15_000 })
    await page.getByRole('button', { name: /提交订单并支付/ }).click()
    await expect(page).toHaveURL(/\/pay\//, { timeout: 15_000 })

    // 模拟支付（演练渠道）→ 轮询至已支付
    await page.getByRole('button', { name: /模拟支付/ }).click()
    await expect(page.getByText(/支付成功|已完成/).first()).toBeVisible({ timeout: 15_000 })

    // 取码：明文与导入卡密一致（API 对账核验，UI 断言弹层出现明文区）
    await page.getByRole('button', { name: /查看卡密|取码/ }).click()
    // 取码弹层内断言明文（页面上订单号同为等宽字体，须限定弹层容器）
    const dialog = page.locator('.portal-dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText(cardPlain)
    // 明文不落浏览器持久存储
    const storage = await page.evaluate(() => JSON.stringify({ l: localStorage, s: sessionStorage }))
    expect(storage).not.toContain(cardPlain)
  }))

  test('运营站应可见该订单（API 断言 + UI 列表）', skipIfNoBackend(async ({ page }) => {
    // API 断言订单存在且已支付
    const pageData = await apiJson(page.request as unknown as APIRequestContext, adminToken, 'GET', '/shop/orders?pageNo=1&pageSize=10')
    const orders = (pageData.data as { list: { status: string, productTitle: string }[] }).list
    const target = orders.find(o => o.productTitle.includes('e2e 演练商品'))
    expect(target, '订单应存在').toBeTruthy()
    expect(target!.status).toBe('paid')

    // UI：运营站订单页可见
    await page.goto(`${WEB}login`)
    await page.getByPlaceholder('请输入登录账号').fill('admin')
    await page.getByPlaceholder('请输入登录密码').fill('admin123')
    await page.getByRole('button', { name: '登 录' }).click()
    await expect(page).toHaveURL(/home/)
    await page.goto(`${WEB}shop/order`)
    await expect(page.getByText('e2e 演练商品').first()).toBeVisible({ timeout: 10_000 })
  }))
})
