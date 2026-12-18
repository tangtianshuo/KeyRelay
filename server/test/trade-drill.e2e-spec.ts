/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: M2 交易演练（真实 PostgreSQL，规划文档「M2 必过的交易演练」七场景自动化）：
 * 无真实库连接时整组跳过（按 .env / DB_* 探测），有库时全量执行——并发抢码、迟到回调、流水占用等
 * 事务与唯一约束行为只能靠真实数据库验证。
 */
import { afterAll, beforeAll, describe, expect, it } from '@jest/globals'
import { ConfigService } from '@nestjs/config'
import { ModuleRef } from '@nestjs/core'
import { randomUUID } from 'node:crypto'
import { DataSource } from 'typeorm'
import 'dotenv/config'

import { SnakeNamingStrategy } from '../src/common/orm/snake-naming.strategy'
import configuration from '../src/config/configuration'
import { MockPaymentProvider } from '../src/modules/payment/mock.provider'
import { PaymentProviderRegistry } from '../src/modules/payment/payment-provider'
import { PaymentService } from '../src/modules/payment/payment.service'
import { BatchService } from '../src/modules/shop/batch/batch.service'
import { CaseService } from '../src/modules/shop/case/case.service'
import { ShopCaseEntity } from '../src/modules/shop/entities/case.entity'
import { ShopEventEntity } from '../src/modules/shop/entities/event.entity'
import { ShopImportBatchEntity } from '../src/modules/shop/entities/import-batch.entity'
import { ShopKeyEntity } from '../src/modules/shop/entities/key.entity'
import { ShopOrderEntity } from '../src/modules/shop/entities/order.entity'
import { ShopPaymentEntity } from '../src/modules/shop/entities/payment.entity'
import { ShopProductEntity } from '../src/modules/shop/entities/product.entity'
import { ShopSupplierEntity } from '../src/modules/shop/entities/supplier.entity'
import { KeyCipherService } from '../src/modules/shop/key-cipher.service'
import { OrderService } from '../src/modules/shop/order/order.service'

// 库连通探测放 beforeAll（CJS 目标不支持 top-level await）；无库时各用例经 skip 包装器跳过
const config = configuration()
const dataSource = new DataSource({
  type: 'postgres',
  host: config.database.host,
  port: config.database.port,
  username: config.database.username,
  password: config.database.password,
  database: config.database.database,
  namingStrategy: new SnakeNamingStrategy(),
  entities: [
    ShopSupplierEntity,
    ShopProductEntity,
    ShopImportBatchEntity,
    ShopKeyEntity,
    ShopOrderEntity,
    ShopPaymentEntity,
    ShopEventEntity,
    ShopCaseEntity,
  ],
  extra: { max: 25 },
})
let dbAvailable = false

/** 条件用例包装器：库不可达时逐用例 skip（报告中可见跳过原因口径） */
const t = (name: string, fn: () => Promise<void>): void => {
  it(name, async function (this: { skip: () => void }) {
    if (!dbAvailable) {
      return this.skip()
    }
    await fn()
  })
}

describe('M2 交易演练（真实 PostgreSQL）', () => {
  const registry = new PaymentProviderRegistry()
  const mockProvider = new MockPaymentProvider()
  registry.register(mockProvider)

  const cipher = new KeyCipherService({
    get: (path: string) =>
      ({
        'keyVault.encKey': 'MDEyMzQ1Njc4OTAxMjM0NTY3ODkwMTIzNDU2Nzg5MDE=',
        'keyVault.fingerprintKey': 'OTg3NjU0MzIxMDk4NzY1NDMyMTA5ODc2NTQzMjEwOTg=',
      })[path],
  } as unknown as ConfigService)

  let batchService: BatchService
  let orderService: OrderService
  let paymentService: PaymentService
  let caseService: CaseService
  let supplierA: ShopSupplierEntity
  let productA: ShopProductEntity
  let productB: ShopProductEntity
  let buyerJia: string
  let buyerYi: string

  const randomSuffix = (): string => randomUUID().replaceAll('-', '').slice(0, 12)

  /** 独立演练商品：每场景独立兑换体系互不串扰；导入初始卡密（独立体系内无既有指纹，全部入库） */
  async function setupDrillProduct(title: string, keys: string[]): Promise<ShopProductEntity> {
    const product = await dataSource.getRepository(ShopProductEntity).save(
      dataSource.getRepository(ShopProductEntity).create({
        supplierId: supplierA.id,
        title,
        category: '演练',
        redemptionFamily: `drill-${randomSuffix()}`,
        spec: '100 元',
        usageNote: '演练兑换说明',
        retailPrice: 1000,
        status: 'on_sale',
      }),
    )
    if (keys.length > 0) {
      await batchService.import(supplierA.id, product.id, buyerJia, {
        keys,
        supplyPrice: 500,
        requestNo: `setup-${randomSuffix()}`,
      })
    }
    return product
  }

  beforeAll(async () => {
    dbAvailable = await dataSource.initialize().then(() => true).catch(() => false)
    if (!dbAvailable) {
      return
    }
    const repos = {
      batch: dataSource.getRepository(ShopImportBatchEntity),
      key: dataSource.getRepository(ShopKeyEntity),
      order: dataSource.getRepository(ShopOrderEntity),
      payment: dataSource.getRepository(ShopPaymentEntity),
      product: dataSource.getRepository(ShopProductEntity),
      supplier: dataSource.getRepository(ShopSupplierEntity),
      event: dataSource.getRepository(ShopEventEntity),
      case: dataSource.getRepository(ShopCaseEntity),
    }
    batchService = new BatchService(repos.batch, repos.key, repos.product, cipher)
    orderService = new OrderService(
      repos.order, repos.key, repos.event, repos.payment, repos.product, repos.supplier, cipher,
      { get: () => registry } as unknown as ModuleRef,
      { get: () => '' } as unknown as ConfigService,
    )
    paymentService = new PaymentService(
      { get: () => 'development' } as unknown as ConfigService,
      registry,
      orderService,
      repos.payment,
      repos.event,
    )
    caseService = new CaseService(repos.case, repos.order, repos.key, repos.event)

    // 演练数据：供应商主体 + 同兑换体系两个商品（演练 1/3/4/5/7 复用）
    supplierA = await repos.supplier.save(repos.supplier.create({
      memberId: randomUUID(),
      code: `S-D${randomSuffix().slice(0, 3).toUpperCase()}`,
      shortName: '演练供应商',
      status: 'active',
    }))
    buyerJia = randomUUID()
    buyerYi = randomUUID()
    const family = `drill-${randomSuffix()}`
    productA = await repos.product.save(repos.product.create({
      supplierId: supplierA.id,
      title: '演练商品 A',
      category: '演练',
      redemptionFamily: family,
      spec: '100 元',
      usageNote: '演练兑换说明',
      retailPrice: 1000,
      status: 'on_sale',
    }))
    productB = await repos.product.save(repos.product.create({
      supplierId: supplierA.id,
      title: '演练商品 B',
      category: '演练',
      redemptionFamily: family,
      spec: '100 元 B',
      usageNote: '演练兑换说明',
      retailPrice: 1000,
      status: 'on_sale',
    }))
  })

  afterAll(async () => {
    if (!dbAvailable) {
      return
    }
    // 清理演练数据（按演练前缀清理，不影响其他数据）
    await dataSource.query(`DELETE FROM shop_event WHERE biz_id IN (SELECT id FROM shop_order WHERE member_id IN ($1, $2))`, [buyerJia, buyerYi])
    await dataSource.query(`DELETE FROM shop_payment WHERE order_id IN (SELECT id FROM shop_order WHERE member_id IN ($1, $2))`, [buyerJia, buyerYi])
    await dataSource.query(`DELETE FROM shop_case WHERE order_id IN (SELECT id FROM shop_order WHERE member_id IN ($1, $2))`, [buyerJia, buyerYi])
    await dataSource.query(`DELETE FROM shop_key WHERE product_id IN (SELECT id FROM shop_product WHERE supplier_id = $1)`, [supplierA.id])
    await dataSource.query(`DELETE FROM shop_import_batch WHERE supplier_id = $1`, [supplierA.id])
    await dataSource.query(`DELETE FROM shop_order WHERE member_id IN ($1, $2)`, [buyerJia, buyerYi])
    await dataSource.query(`DELETE FROM shop_product WHERE supplier_id = $1`, [supplierA.id])
    await dataSource.query(`DELETE FROM shop_supplier WHERE id = $1`, [supplierA.id])
    await dataSource.destroy()
  })

  t('演练 1：导入 A、A、B 首批只入库两枚，同批重复定位行号；另一同体系商品导入 A 被跨商品拒', async () => {
    const first = await batchService.import(supplierA.id, productA.id, buyerJia, {
      keys: ['KEY-A', 'KEY-A', 'KEY-B'],
      supplyPrice: 500,
      requestNo: `b1-${randomSuffix()}`,
    })
    expect(first.success).toBe(2)
    expect(first.duplicate).toBe(1)
    expect(first.failedLines).toEqual([{ line: 2, reason: '与同批其他行重复' }])

    const second = await batchService.import(supplierA.id, productB.id, buyerJia, {
      keys: ['KEY-A'],
      supplyPrice: 500,
      requestNo: `b2-${randomSuffix()}`,
    })
    expect(second.success).toBe(0)
    expect(second.duplicate).toBe(1)
    expect(second.failedLines).toEqual([{ line: 1, reason: '与已有库存重复（跨商品）' }])

    // 商品 A 库存恰为两枚
    const stock = await dataSource.getRepository(ShopKeyEntity).count({
      where: { productId: productA.id, status: 'available' },
    })
    expect(stock).toBe(2)
  })

  t('演练 2：重复下单幂等返回原单，重复回调只交付一次，重复取码得到同一原码', async () => {
    const product = await setupDrillProduct('演练商品 2', ['KEY-2A', 'KEY-2B'])
    const requestNo = `req-2-${randomSuffix()}`
    const first = await orderService.create(buyerJia, {
      productId: product.id, expectedPrice: 1000, channel: 'mock', requestNo,
    })
    // 重复点击下单（同请求标识同商品）：幂等返回原订单号
    const again = await orderService.create(buyerJia, {
      productId: product.id, expectedPrice: 1000, channel: 'mock', requestNo,
    })
    expect(again.orderNo).toBe(first.orderNo)

    // 模拟支付成功 + 渠道回调重复到达两次（第二次应幂等返回原结果）
    await paymentService.mockSettle(first.orderNo)
    const raw = JSON.stringify({ orderNo: first.orderNo })
    const cb1 = await paymentService.handleCallback('mock', raw, {})
    const cb2 = await paymentService.handleCallback('mock', raw, {})
    expect(cb1.success).toBe(true)
    expect(cb2.success).toBe(true)

    // 仅一次交付：卡密 delivered 且订单 paid
    const order = await dataSource.getRepository(ShopOrderEntity).findOneByOrFail({ orderNo: first.orderNo })
    expect(order.status).toBe('paid')
    const key = await dataSource.getRepository(ShopKeyEntity).findOneByOrFail({ id: order.keyId })
    expect(key.status).toBe('delivered')

    // 重复取码返回同一原码（两枚初始码之一）
    const r1 = await orderService.reveal(buyerJia, first.orderNo)
    const r2 = await orderService.reveal(buyerJia, first.orderNo)
    expect(r1.key).toBe(r2.key)
    expect(['KEY-2A', 'KEY-2B']).toContain(r1.key)

    // 商品剩余一枚
    const stock = await dataSource.getRepository(ShopKeyEntity).count({
      where: { productId: product.id, status: 'available' },
    })
    expect(stock).toBe(1)
  })

  t('演练 3：20 个并发请求争抢最后一枚，最多一个预留成功', async () => {
    const product = await setupDrillProduct('演练商品 3', ['KEY-LAST'])
    const attempts = Array.from({ length: 20 }, (_, i) =>
      orderService.create(buyerJia, {
        productId: product.id, expectedPrice: 1000, channel: 'mock',
        requestNo: `req3-${i}-${randomSuffix()}`,
      }).then(r => ({ ok: true as const, orderNo: r.orderNo })))
    const results = await Promise.allSettled(attempts)
    const succeeded = results.filter(r => r.status === 'fulfilled')
    expect(succeeded).toHaveLength(1)
    const failed = results.filter(r => r.status === 'rejected')
    // 全部失败原因均为售罄（并发跳锁后选不到码），无其他异常
    for (const f of failed) {
      expect(String((f.reason as { message?: string }).message)).toContain('售罄')
    }
    // 成功单的卡密为 reserved，其余卡密关系未变
    const reservedCount = await dataSource.getRepository(ShopKeyEntity).count({
      where: { productId: product.id, status: 'reserved' },
    })
    expect(reservedCount).toBe(1)
  })

  t('演练 4：倒计时结束先查单超时（库存不释放），确认关单后恢复一枚且重复关单不多释放', async () => {
    const product = await setupDrillProduct('演练商品 4', ['KEY-4'])
    const order = await orderService.create(buyerJia, {
      productId: product.id, expectedPrice: 1000, channel: 'mock',
      requestNo: `req4-${randomSuffix()}`,
    })
    // 强制过期（演练只关心关单链路，不等真实 15 分钟）
    await dataSource.getRepository(ShopOrderEntity).update(
      { orderNo: order.orderNo },
      { payDeadline: new Date(Date.now() - 1000) },
    )
    // 渠道置为结果不明 → 关单链路不得释放
    paymentService.mockMarkUnknown(order.orderNo)
    await orderService.closeExpiredOrders()
    let stock = await dataSource.getRepository(ShopKeyEntity).count({
      where: { productId: product.id, status: 'reserved' },
    })
    expect(stock).toBe(1)

    // 渠道确认已关闭未支付 → 关单释放
    paymentService.mockMarkClosed(order.orderNo)
    const closed = await orderService.closeExpiredOrders()
    expect(closed).toContain(order.orderNo)
    stock = await dataSource.getRepository(ShopKeyEntity).count({
      where: { productId: product.id, status: 'available' },
    })
    expect(stock).toBe(1)

    // 重复执行关单：订单已 closed，不多释放
    const closedAgain = await orderService.closeExpiredOrders()
    expect(closedAgain).not.toContain(order.orderNo)
  })

  t('演练 5：释放后新单预留同一枚，旧单迟到成功回调进异常列表且新单预留关系不变', async () => {
    const product = await setupDrillProduct('演练商品 5', ['KEY-5'])
    // 旧单：下单 → 过期 → 渠道关闭 → 释放
    const old = await orderService.create(buyerJia, {
      productId: product.id, expectedPrice: 1000, channel: 'mock',
      requestNo: `req5-old-${randomSuffix()}`,
    })
    await dataSource.getRepository(ShopOrderEntity).update(
      { orderNo: old.orderNo }, { payDeadline: new Date(Date.now() - 1000) },
    )
    paymentService.mockMarkClosed(old.orderNo)
    await orderService.closeExpiredOrders()

    // 新单预留同一枚
    const fresh = await orderService.create(buyerJia, {
      productId: product.id, expectedPrice: 1000, channel: 'mock',
      requestNo: `req5-new-${randomSuffix()}`,
    })
    const freshOrder = await dataSource.getRepository(ShopOrderEntity).findOneByOrFail({ orderNo: fresh.orderNo })
    const oldOrder = await dataSource.getRepository(ShopOrderEntity).findOneByOrFail({ orderNo: old.orderNo })
    expect(freshOrder.keyId).toBe(oldOrder.keyId) // 同一枚码被新单重新预留

    // 旧单收到迟到的成功回调：转人工（late_payment 事件），不重取原码、不动新单预留
    await paymentService.mockLateSettle(old.orderNo)
    const events = await dataSource.getRepository(ShopEventEntity).find({
      where: { bizType: 'order', bizId: oldOrder.id, action: 'late_payment' },
    })
    expect(events).toHaveLength(1)
    const keyAfter = await dataSource.getRepository(ShopKeyEntity).findOneByOrFail({ id: freshOrder.keyId })
    expect(keyAfter.status).toBe('reserved')
    expect(keyAfter.orderId).toBe(freshOrder.id)
  })

  t('演练 6：回调丢失可主动补查交付；实收金额不符与流水被占用均不发码并留痕', async () => {
    // 6a 回调丢失（settle 成功但无回调）：轮询 checkPayment 补查 → 交付
    const productA6 = await setupDrillProduct('演练商品 6A', ['KEY-6A'])
    const orderA = await orderService.create(buyerJia, {
      productId: productA6.id, expectedPrice: 1000, channel: 'mock',
      requestNo: `req6a-${randomSuffix()}`,
    })
    await paymentService.mockSettle(orderA.orderNo)
    await paymentService.checkPayment(orderA.orderNo)
    const orderARow = await dataSource.getRepository(ShopOrderEntity).findOneByOrFail({ orderNo: orderA.orderNo })
    expect(orderARow.status).toBe('paid')

    // 6b 实收金额不符：渠道侧实收被篡改为 900 → mismatch，不发码
    const productB6 = await setupDrillProduct('演练商品 6B', ['KEY-6B'])
    const orderB = await orderService.create(buyerJia, {
      productId: productB6.id, expectedPrice: 1000, channel: 'mock',
      requestNo: `req6b-${randomSuffix()}`,
    })
    // 直接篡改 mock 渠道内存交易的应收金额（演练注入）
    const trade = mockProvider.exposeTrade(orderB.orderNo)
    if (trade) {
      trade.payable = 900
    }
    await paymentService.mockSettle(orderB.orderNo)
    const orderBRow = await dataSource.getRepository(ShopOrderEntity).findOneByOrFail({ orderNo: orderB.orderNo })
    expect(orderBRow.status).toBe('pending_pay') // 不发码
    const paymentB = await dataSource.getRepository(ShopPaymentEntity).findOneByOrFail({ orderId: orderBRow.id })
    expect(paymentB.verifyStatus).toBe('mismatch')
    const keyB = await dataSource.getRepository(ShopKeyEntity).findOneByOrFail({ id: orderBRow.keyId })
    expect(keyB.status).toBe('reserved') // 预留保留

    // 6c 渠道流水被另一订单使用：唯一索引拒绝 → 不发码并留痕
    const productC6 = await setupDrillProduct('演练商品 6C', ['KEY-6C'])
    const orderC = await orderService.create(buyerJia, {
      productId: productC6.id, expectedPrice: 1000, channel: 'mock',
      requestNo: `req6c-${randomSuffix()}`,
    })
    const orderCRow = await dataSource.getRepository(ShopOrderEntity).findOneByOrFail({ orderNo: orderC.orderNo })
    const paymentC = await dataSource.getRepository(ShopPaymentEntity).findOneByOrFail({ orderId: orderCRow.id })
    // 模拟渠道查单返回「已被订单 A 占用的流水号」（伪造成功通知）
    const tradeNoOfA = (await dataSource.getRepository(ShopPaymentEntity).findOneByOrFail({ orderId: orderARow.id })).channelTradeNo
    await orderService.verifyAndDeliver(orderCRow, paymentC, {
      paid: true,
      tradeNo: tradeNoOfA ?? undefined,
      channelOrderNo: paymentC.channelOrderNo ?? undefined,
      received: 1000,
    })
    // 唯一索引拒绝 → 不发码，转 mismatch 留可追查记录
    const orderCAfter = await dataSource.getRepository(ShopOrderEntity).findOneByOrFail({ orderNo: orderC.orderNo })
    expect(orderCAfter.status).toBe('pending_pay')
    const paymentCAfter = await dataSource.getRepository(ShopPaymentEntity).findOneByOrFail({ orderId: orderCRow.id })
    expect(paymentCAfter.verifyStatus).toBe('mismatch')
    expect(paymentCAfter.verifyNote ?? '').toContain('占用')
  })

  t('演练 7：他人无法取得甲的码；退款确认后原码不回库且甲不再能取码', async () => {
    const product = await setupDrillProduct('演练商品 7', ['KEY-7'])
    const order = await orderService.create(buyerJia, {
      productId: product.id, expectedPrice: 1000, channel: 'mock',
      requestNo: `req7-${randomSuffix()}`,
    })
    await paymentService.mockSettle(order.orderNo)
    await paymentService.checkPayment(order.orderNo)

    // 买家乙尝试取甲的码：拒绝且不返回明文
    await expect(orderService.reveal(buyerYi, order.orderNo)).rejects.toMatchObject({ code: 700500002 })
    // 乙无法通过「我的订单」看到该单
    const yiPage = await orderService.getMemberPage(buyerYi, 1, 10)
    expect(yiPage.list.some(o => o.orderNo === order.orderNo)).toBe(false)

    // 甲开售后工单，运营登记退款（凭据登记）→ 订单 refunded、卡密 disabled 不回库、甲不可再取码
    const wk = await caseService.open(buyerJia, order.orderNo, {
      issueType: 'invalid', description: '演练：码无效',
    })
    await caseService.confirmRefund(wk.id, buyerJia, `refund-${randomSuffix()}`, '演练退款')
    const orderRow = await dataSource.getRepository(ShopOrderEntity).findOneByOrFail({ orderNo: order.orderNo })
    expect(orderRow.status).toBe('refunded')
    const keyRow = await dataSource.getRepository(ShopKeyEntity).findOneByOrFail({ id: orderRow.keyId })
    expect(keyRow.status).toBe('disabled')
    await expect(orderService.reveal(buyerJia, order.orderNo)).rejects.toMatchObject({ code: 700500008 })
  })
})
