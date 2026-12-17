/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 订单服务：下单事务（FOR UPDATE SKIP LOCKED 选码预留）/ 取码（归属鉴权）/ 超时关单（确认未付才释放）/ 交付与退款状态迁移（商城核心设计 §4）
 */
import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { ModuleRef } from '@nestjs/core'
import { InjectRepository } from '@nestjs/typeorm'
import { In, LessThan } from 'typeorm'
import type { EntityManager, Repository } from 'typeorm'

import { businessError } from '../../../common/exceptions/business-error'
import type { PageResult } from '../../../common/interfaces/page-result.interface'
import { PaymentErrorCode } from '../../payment/error-codes'
import {
  PAYMENT_PROVIDER_REGISTRY,
  type PaymentProviderRegistry,
} from '../../payment/payment-provider'
import { ShopEventEntity } from '../entities/event.entity'
import { ShopKeyEntity } from '../entities/key.entity'
import { ShopOrderEntity } from '../entities/order.entity'
import { ShopPaymentEntity } from '../entities/payment.entity'
import { ShopProductEntity } from '../entities/product.entity'
import { ShopSupplierEntity } from '../entities/supplier.entity'
import { ShopErrorCode } from '../error-codes'
import { KeyCipherService } from '../key-cipher.service'
import { KEY_STATUS, ORDER_PENDING_PAY_LIMIT, ORDER_PAY_DEADLINE_MS, ORDER_STATUS, PRODUCT_STATUS } from '../shop.constants'
import type { AdminOrderVo, CreateOrderDto, CreateOrderVo, EventVo, MemberOrderVo, RevealVo } from './order.dto'

/** 渠道注册表懒解析缓存（ModuleRef strict:false 全应用查找，PaymentModule 装配） */
let registryCache: PaymentProviderRegistry | null = null

@Injectable()
export class OrderService {
  constructor(
    @InjectRepository(ShopOrderEntity)
    private readonly orderRepository: Repository<ShopOrderEntity>,
    @InjectRepository(ShopKeyEntity)
    private readonly keyRepository: Repository<ShopKeyEntity>,
    @InjectRepository(ShopEventEntity)
    private readonly eventRepository: Repository<ShopEventEntity>,
    @InjectRepository(ShopPaymentEntity)
    private readonly paymentRepository: Repository<ShopPaymentEntity>,
    @InjectRepository(ShopProductEntity)
    private readonly productRepository: Repository<ShopProductEntity>,
    @InjectRepository(ShopSupplierEntity)
    private readonly supplierRepository: Repository<ShopSupplierEntity>,
    private readonly cipher: KeyCipherService,
    private readonly moduleRef: ModuleRef,
    private readonly configService: ConfigService,
  ) {}

  /** 渠道注册表懒解析：避免 shop 与 payment 模块的装配期循环依赖（注册表由 PaymentModule 提供） */
  private get providerRegistry(): PaymentProviderRegistry {
    registryCache ??= this.moduleRef.get(PAYMENT_PROVIDER_REGISTRY, { strict: false })
    return registryCache!
  }

  /**
   * 下单（商城核心设计 §4 全流程）：幂等（同标识同商品返回原单）→ 资格与价格重查 → 在付上限 →
   * 渠道前置校验 → 事务内 FOR UPDATE SKIP LOCKED 选码预留 + 订单落库 → 事务提交后渠道下单。
   * 渠道下单失败不回滚预留——订单停在待付，由查单兜底与超时关单回收。
   */
  async create(memberId: string, dto: CreateOrderDto): Promise<CreateOrderVo> {
    // 幂等：同 (member, requestNo) 已有订单——同商品幂等返回原单（不含支付参数，端上以轮询接口续付），不同商品拒绝
    const existed = await this.orderRepository.findOne({ where: { memberId, requestNo: dto.requestNo } })
    if (existed) {
      if (existed.productId !== dto.productId) {
        throw businessError(ShopErrorCode.ORDER_REQUEST_NO_CONFLICT.message, {
          code: ShopErrorCode.ORDER_REQUEST_NO_CONFLICT,
        })
      }
      return {
        orderNo: existed.orderNo,
        unitPrice: existed.unitPrice,
        payDeadline: existed.payDeadline,
        channel: dto.channel,
        payUrl: '',
      }
    }

    // 资格与价格重查（服务端权威，防前端 stale 价格）
    const product = await this.productRepository.findOne({ where: { id: dto.productId } })
    if (product?.status !== PRODUCT_STATUS.ON_SALE || product.retailPrice === null) {
      throw businessError(ShopErrorCode.ORDER_PRODUCT_NOT_ORDERABLE.message, {
        code: ShopErrorCode.ORDER_PRODUCT_NOT_ORDERABLE,
      })
    }
    if (product.retailPrice !== dto.expectedPrice) {
      throw businessError(ShopErrorCode.ORDER_PRICE_CHANGED.message, {
        code: ShopErrorCode.ORDER_PRICE_CHANGED,
      })
    }

    // 单人在付上限（防占满库存）
    const pendingCount = await this.orderRepository.count({
      where: { memberId, status: ORDER_STATUS.PENDING_PAY },
    })
    if (pendingCount >= ORDER_PENDING_PAY_LIMIT) {
      throw businessError(ShopErrorCode.ORDER_PENDING_LIMIT.message, {
        code: ShopErrorCode.ORDER_PENDING_LIMIT,
      })
    }

    // 渠道前置校验（未注册渠道直接拒绝，不留无渠道的预留订单）
    const provider = this.providerRegistry.resolve(dto.channel)
    if (!provider) {
      throw businessError(PaymentErrorCode.PAY_CHANNEL_UNAVAILABLE.message, {
        code: PaymentErrorCode.PAY_CHANNEL_UNAVAILABLE,
      })
    }

    const orderNo = this.generateOrderNo()
    const payDeadline = new Date(Date.now() + ORDER_PAY_DEADLINE_MS)

    // 事务：FOR UPDATE SKIP LOCKED 选码 + 条件更新预留 + 订单落库 + 事件留痕
    const reserved = await this.orderRepository.manager.transaction(async (manager) => {
      // 并发争抢最后一枚时最多一个事务锁定成功，其余事务跳过该行（SKIP LOCKED）后选不到码
      const keyRows: { id: string, supply_price: number }[] = await manager.query(
        `SELECT id, supply_price FROM shop_key
         WHERE product_id = $1 AND status = $2 AND deleted_at IS NULL
           AND (expires_at IS NULL OR expires_at > now())
         ORDER BY create_time ASC LIMIT 1 FOR UPDATE SKIP LOCKED`,
        [dto.productId, KEY_STATUS.AVAILABLE],
      )
      if (keyRows.length === 0) {
        throw businessError(ShopErrorCode.KEY_NO_AVAILABLE.message, {
          code: ShopErrorCode.KEY_NO_AVAILABLE,
        })
      }
      const key = keyRows[0]
      // 条件更新防并发双重预留：仅仍 available 的行可被预留（双重防线）
      const reservedKey = await manager.update(
        ShopKeyEntity,
        { id: key.id, status: KEY_STATUS.AVAILABLE },
        { status: KEY_STATUS.RESERVED },
      )
      if ((reservedKey.affected ?? 0) === 0) {
        throw businessError(ShopErrorCode.KEY_NO_AVAILABLE.message, {
          code: ShopErrorCode.KEY_NO_AVAILABLE,
        })
      }
      const order = await manager.save(ShopOrderEntity, {
        orderNo,
        memberId,
        requestNo: dto.requestNo,
        supplierId: product.supplierId,
        productId: product.id,
        productTitle: product.title,
        spec: product.spec,
        usageNote: product.usageNote,
        redemptionFamily: product.redemptionFamily,
        unitPrice: product.retailPrice,
        supplyPrice: Number(key.supply_price),
        status: ORDER_STATUS.PENDING_PAY,
        payDeadline,
        keyId: key.id,
      } as Partial<ShopOrderEntity>)
      await manager.update(ShopKeyEntity, key.id, { orderId: order.id })
      await this.recordEvent(manager, 'order', order.id, 'member', memberId, 'create', {
        orderNo,
        productId: dto.productId,
        unitPrice: product.retailPrice,
        supplyPrice: Number(key.supply_price),
      })
      return { order, keyId: key.id }
    })

    // 事务提交后渠道下单
    let payUrl = ''
    let channelOrderNo: string | null = null
    try {
      const publicBaseUrl = this.configService.get<string>('pay.publicBaseUrl') ?? ''
      const created = await provider.createOrder({
        orderNo,
        payable: reserved.order.unitPrice,
        // 回调公网地址（可选）：配置则显式传 notify_url，未配置回落渠道控制台默认
        ...(publicBaseUrl ? { notifyUrl: `${publicBaseUrl}/api/pay/callback/${dto.channel}` } : {}),
      })
      payUrl = created.payUrl
      channelOrderNo = created.channelOrderNo ?? orderNo
    }
    catch (err) {
      await this.recordEvent(null, 'order', reserved.order.id, 'system', null, 'channel_create_failed', {
        orderNo,
        note: (err as Error)?.message ?? String(err),
      })
      throw err
    }
    await this.paymentRepository.save(this.paymentRepository.create({
      orderId: reserved.order.id,
      channel: dto.channel,
      merchantNo: '',
      payable: reserved.order.unitPrice,
      channelOrderNo,
      verifyStatus: 'pending',
    } as Partial<ShopPaymentEntity>))

    return {
      orderNo: reserved.order.orderNo,
      unitPrice: reserved.order.unitPrice,
      payDeadline: reserved.order.payDeadline,
      channel: dto.channel,
      payUrl,
    }
  }

  /** 买家订单分页 */
  async getMemberPage(memberId: string, pageNo: number, pageSize: number): Promise<PageResult<MemberOrderVo>> {
    const [list, total] = await this.orderRepository.findAndCount({
      where: { memberId },
      order: { createTime: 'DESC' },
      skip: (pageNo - 1) * pageSize,
      take: pageSize,
    })
    return { list: list.map(o => this.toMemberVo(o)), total }
  }

  /** 买家订单详情（本人；越权统一「订单不存在」不泄露存在性） */
  async getMemberOne(memberId: string, orderNo: string): Promise<MemberOrderVo> {
    const order = await this.getOwnedOrder(memberId, orderNo)
    return this.toMemberVo(order)
  }

  /** 取码：本人 + 已交付才可；明文仅在响应体返回（no-store 由 controller 设置）；重复查看得到同一码 */
  async reveal(memberId: string, orderNo: string): Promise<RevealVo> {
    const order = await this.getOwnedOrder(memberId, orderNo)
    if (order.status !== ORDER_STATUS.PAID) {
      throw businessError(ShopErrorCode.ORDER_REVEAL_FORBIDDEN.message, {
        code: ShopErrorCode.ORDER_REVEAL_FORBIDDEN,
      })
    }
    const key = await this.keyRepository.findOne({ where: { id: order.keyId } })
    if (key?.status !== KEY_STATUS.DELIVERED) {
      // 已支付但卡密状态异常（理论不可达）：拒绝取码并留痕供追查
      await this.recordEvent(null, 'order', order.id, 'system', null, 'reveal_inconsistent', {
        orderNo,
        keyStatus: key?.status ?? 'missing',
      })
      throw businessError(ShopErrorCode.ORDER_REVEAL_FORBIDDEN.message, {
        code: ShopErrorCode.ORDER_REVEAL_FORBIDDEN,
      })
    }
    await this.recordEvent(null, 'order', order.id, 'member', memberId, 'reveal', { orderNo })
    return {
      orderNo: order.orderNo,
      key: this.cipher.decrypt(key.cipher),
      usageNote: order.usageNote,
      afterSaleNote: null,
    }
  }

  /** 买家视角支付状态（轮询端点数据源；渠道侧推进由 payment 服务的回调与补查机制驱动） */
  async getPayState(memberId: string, orderNo: string): Promise<{ status: string, payDeadline: Date, paid: boolean }> {
    const order = await this.getOwnedOrder(memberId, orderNo)
    return { status: order.status, payDeadline: order.payDeadline, paid: order.status === ORDER_STATUS.PAID }
  }

  /**
   * 超时关单（页面倒计时触发与 sweep 兜底共用同一函数）：逐单渠道查单——
   * 仅「确定已关闭且未付」才关单释放；paid 走核对交付；unknown 一律保留预留（§4.4）。
   * 返回本次实际关闭的订单号列表。
   */
  async closeExpiredOrders(limit = 50): Promise<string[]> {
    const expired = await this.orderRepository.find({
      where: { status: ORDER_STATUS.PENDING_PAY, payDeadline: LessThan(new Date()) },
      order: { payDeadline: 'ASC' },
      take: limit,
    })
    const closed: string[] = []
    for (const order of expired) {
      const payment = await this.paymentRepository.findOne({ where: { orderId: order.id } })
      const provider = payment ? this.providerRegistry.resolve(payment.channel) : null
      if (!provider || !payment) {
        // 无支付单（渠道下单即失败的历史残留）：未进渠道不存在收款，直接关单释放
        if (await this.closeOrderTx(order)) {
          closed.push(order.orderNo)
        }
        continue
      }
      const result = await provider.queryOrder({ channelOrderNo: payment.channelOrderNo, payable: payment.payable, expired: true })
      if (result.paid) {
        // 渠道侧已付（超时后迟付）：走核对交付，不关单
        await this.verifyAndDeliver(order, payment, result)
        continue
      }
      if (result.closedUnpaid) {
        await provider.closeOrder({ channelOrderNo: payment.channelOrderNo })
        if (await this.closeOrderTx(order)) {
          closed.push(order.orderNo)
        }
        continue
      }
      // unknown：保留预留并留痕（下次轮询 / sweep 再查）
      await this.recordEvent(null, 'order', order.id, 'system', null, 'close_check_unknown', {
        orderNo: order.orderNo,
        note: result.note ?? '渠道结果不明，保留预留',
      })
    }
    return closed
  }

  /** 支付核对与交付（回调 / 查单共用入口）：核对全部匹配 → 同事务「支付 matched + 订单 paid + 卡密 delivered」（§4.3） */
  async verifyAndDeliver(
    order: ShopOrderEntity,
    payment: ShopPaymentEntity,
    result: { paid: boolean, tradeNo?: string, channelOrderNo?: string, received?: number, paidAt?: Date, note?: string },
  ): Promise<void> {
    if (!result.paid) {
      return
    }
    // 核对：渠道商户订单号回显 + 实收金额（分）+ 唯一流水号，三项全匹配才交付
    const merchantOk = result.channelOrderNo === payment.channelOrderNo
    const amountOk = result.received === payment.payable
    const tradeOk = Boolean(result.tradeNo)
    if (!merchantOk || !amountOk || !tradeOk) {
      await this.paymentRepository.update(
        { id: payment.id, verifyStatus: In(['pending', 'unknown']) },
        {
          verifyStatus: 'mismatch',
          verifyNote: `订单匹配=${merchantOk} 金额匹配=${amountOk} 流水缺失=${!tradeOk}（实收 ${result.received ?? '?'} / 应收 ${payment.payable}）`,
          received: result.received ?? null,
          channelTradeNo: result.tradeNo ?? null,
        },
      )
      await this.recordEvent(null, 'payment', payment.id, 'channel', null, 'pay_mismatch', {
        orderNo: order.orderNo,
        merchantOk,
        amountOk,
        tradeNo: result.tradeNo ?? null,
      })
      return
    }

    // 同事务交付；条件更新保证并发双回调只交付一次（重复通知返回原结果语义）
    try {
      await this.deliverTx(order, payment, result)
    }
    catch (err) {
      // 渠道流水唯一索引冲突 = 流水已被另一订单使用（演练场景 6c）：不发码，转 mismatch 留可追查记录
      if ((err as { code?: string })?.code === '23505') {
        await this.paymentRepository.update(
          { id: payment.id, verifyStatus: In(['pending', 'unknown']) },
          { verifyStatus: 'mismatch', verifyNote: `渠道流水已被其他订单占用：${result.tradeNo}`, channelTradeNo: null },
        )
        await this.recordEvent(null, 'payment', payment.id, 'channel', null, 'pay_mismatch', {
          orderNo: order.orderNo,
          note: 'trade_no_conflict',
          tradeNo: result.tradeNo ?? null,
        })
        return
      }
      throw err
    }
  }

  private async deliverTx(
    order: ShopOrderEntity,
    payment: ShopPaymentEntity,
    result: { tradeNo?: string, channelOrderNo?: string, received?: number, paidAt?: Date },
  ): Promise<void> {
    await this.paymentRepository.manager.transaction(async (manager) => {
      const paymentDone = await manager.update(
        ShopPaymentEntity,
        { id: payment.id, verifyStatus: In(['pending', 'unknown']) },
        {
          verifyStatus: 'matched',
          received: result.received ?? payment.payable,
          channelTradeNo: result.tradeNo ?? null,
          paidAt: result.paidAt ?? new Date(),
          verifyNote: null,
          nextCheckAt: null,
        },
      )
      if ((paymentDone.affected ?? 0) === 0) {
        return // 已被并发通知处理，幂等返回
      }
      const orderDone = await manager.update(
        ShopOrderEntity,
        { id: order.id, status: ORDER_STATUS.PENDING_PAY },
        { status: ORDER_STATUS.PAID, paidAt: result.paidAt ?? new Date() },
      )
      if ((orderDone.affected ?? 0) === 0) {
        // 订单已非待付（已关单 / 已退款）却收到成功支付：迟到支付，转人工核对——不重取原码、不动新单预留
        await this.recordEvent(manager, 'order', order.id, 'channel', null, 'late_payment', {
          orderNo: order.orderNo,
          tradeNo: result.tradeNo ?? null,
          note: '订单已非待付状态时收到成功支付，需人工核对',
        })
        return
      }
      await manager.update(
        ShopKeyEntity,
        { id: order.keyId, status: KEY_STATUS.RESERVED },
        { status: KEY_STATUS.DELIVERED },
      )
      await this.recordEvent(manager, 'order', order.id, 'channel', null, 'pay_matched', {
        orderNo: order.orderNo,
        tradeNo: result.tradeNo ?? null,
        received: result.received ?? null,
      })
    })
  }

  /** 查单结果不明：payment 标记 unknown 并安排下次补查时间（查单退避） */
  async markVerifyUnknown(payment: ShopPaymentEntity, note: string): Promise<void> {
    await this.paymentRepository.update(
      { id: payment.id, verifyStatus: 'pending' },
      { verifyStatus: 'unknown', verifyNote: note, nextCheckAt: new Date(Date.now() + 10_000) },
    )
  }

  /** 关单事务（含卡密回库）：条件更新保证并发安全；卡密 orderId 置空供新单预留（已交付码永不回库） */
  async closeOrderTx(order: ShopOrderEntity): Promise<boolean> {
    return this.orderRepository.manager.transaction(async (manager) => {
      const done = await manager.update(
        ShopOrderEntity,
        { id: order.id, status: ORDER_STATUS.PENDING_PAY },
        { status: ORDER_STATUS.CLOSED },
      )
      if ((done.affected ?? 0) === 0) {
        return false
      }
      // 仅仍为 reserved 且归属本单的卡密回库（已交付 / 已置态的不动）
      await manager.update(
        ShopKeyEntity,
        { id: order.keyId, status: KEY_STATUS.RESERVED, orderId: order.id },
        { status: KEY_STATUS.AVAILABLE, orderId: null },
      )
      await this.recordEvent(manager, 'order', order.id, 'system', null, 'close_expired', {
        orderNo: order.orderNo,
        note: '确认渠道未付且不可继续支付，释放预留',
      })
      return true
    })
  }

  /** 按订单查支付单（payment 模块回调 / 查单链路复用） */
  async findOrderByNo(orderNo: string): Promise<ShopOrderEntity | null> {
    return this.orderRepository.findOne({ where: { orderNo } })
  }

  async findPaymentByOrder(orderId: string): Promise<ShopPaymentEntity | null> {
    return this.paymentRepository.findOne({ where: { orderId } })
  }

  /** 按订单 id 查订单（payment 模块回调 / 查单链路复用） */
  async findOrderByNoById(orderId: string): Promise<ShopOrderEntity | null> {
    return this.orderRepository.findOne({ where: { id: orderId } })
  }

  // ===== 运营侧 =====

  /** 运营订单分页（关键字 = 订单号；状态筛选；联支付单出渠道与核对状态） */
  async getAdminPage(keyword: string | undefined, status: string | undefined, pageNo: number, pageSize: number): Promise<PageResult<AdminOrderVo>> {
    const qb = this.orderRepository.createQueryBuilder('o')
    if (keyword?.trim()) {
      qb.andWhere('o.orderNo ILIKE :kw', { kw: `%${keyword.trim()}%` })
    }
    if (status) {
      qb.andWhere('o.status = :status', { status })
    }
    qb.orderBy('o.createTime', 'DESC')
    qb.skip((pageNo - 1) * pageSize)
    qb.take(pageSize)
    const [list, total] = await qb.getManyAndCount()
    return { list: await this.toAdminList(list), total }
  }

  /** 运营订单详情（含事件时间线） */
  async getAdminOne(orderId: string): Promise<{ order: AdminOrderVo, events: EventVo[] }> {
    const order = await this.orderRepository.findOne({ where: { id: orderId } })
    if (!order) {
      throw businessError(ShopErrorCode.ORDER_NOT_EXISTS.message, {
        code: ShopErrorCode.ORDER_NOT_EXISTS,
      })
    }
    const events = await this.eventRepository.find({
      where: { bizType: 'order', bizId: orderId },
      order: { createTime: 'ASC' },
    })
    const [vo] = await this.toAdminList([order])
    return {
      order: vo,
      events: events.map(e => ({ action: e.action, actorType: e.actorType, detail: e.detail, createTime: e.createTime })),
    }
  }

  /**
   * 供货对账导出（CSV；权限 shop:order:export）：订单号 / 商品 / 成交价 / 成本快照 / 状态 / 渠道 / 渠道流水 /
   * 实收 / 支付时间——不含任何卡密字段（规划 §3：后台无明码出口）。BOM 前缀保证 Excel 打开中文不乱码。
   */
  async exportCsv(): Promise<{ filename: string, content: string }> {
    const orders = await this.orderRepository.find({ order: { createTime: 'DESC' }, take: 10000 })
    const payments = orders.length > 0
      ? await this.paymentRepository.find({ where: { orderId: In(orders.map(o => o.id)) } })
      : []
    const paymentMap = new Map(payments.map(p => [p.orderId, p]))
    const header = '订单号,商品,规格,成交价(分),成本(分),订单状态,渠道,渠道流水号,实收(分),核对状态,支付时间,创建时间'
    const esc = (v: string | number | null | undefined): string => {
      const text = v === null || v === undefined ? '' : String(v)
      return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
    }
    const lines = orders.map((o) => {
      const p = paymentMap.get(o.id)
      return [
        o.orderNo, o.productTitle, o.spec, o.unitPrice, o.supplyPrice, o.status,
        p?.channel ?? '', p?.channelTradeNo ?? '', p?.received ?? '', p?.verifyStatus ?? '',
        o.paidAt?.toISOString() ?? '', o.createTime.toISOString(),
      ].map(esc).join(',')
    })
    return {
      filename: `keyrelay-orders-${new Date().toISOString().slice(0, 10)}.csv`,
      content: `\uFEFF${header}\n${lines.join('\n')}`,
    }
  }

  /** 支付异常列表：核对不符 / 结果不明 / 超时 1 小时仍待付的订单 */
  async getAnomalies(pageNo: number, pageSize: number): Promise<PageResult<AdminOrderVo>> {
    const mismatched = await this.orderRepository
      .createQueryBuilder('o')
      .leftJoin(ShopPaymentEntity, 'p', 'p.orderId = o.id')
      .where('p.verifyStatus IN (:...statuses)', { statuses: ['mismatch', 'unknown'] })
      .orderBy('o.createTime', 'DESC')
      .getMany()
    const stuck = await this.orderRepository
      .createQueryBuilder('o')
      .where('o.status = :status', { status: ORDER_STATUS.PENDING_PAY })
      .andWhere('o.pay_deadline < now() - interval \'1 hour\'')
      .orderBy('o.createTime', 'DESC')
      .getMany()
    const seen = new Set(mismatched.map(o => o.id))
    const merged = [...mismatched, ...stuck.filter(o => !seen.has(o.id))]
    const start = (pageNo - 1) * pageSize
    return { list: await this.toAdminList(merged.slice(start, start + pageSize)), total: merged.length }
  }

  // ===== 私有 =====

  private async getOwnedOrder(memberId: string, orderNo: string): Promise<ShopOrderEntity> {
    const order = await this.orderRepository.findOne({ where: { orderNo } })
    if (order?.memberId !== memberId) {
      throw businessError(ShopErrorCode.ORDER_NOT_OWNED.message, {
        code: ShopErrorCode.ORDER_NOT_OWNED,
      })
    }
    return order
  }

  private generateOrderNo(): string {
    const now = new Date()
    const stamp = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}${String(now.getUTCDate()).padStart(2, '0')}`
    const rand = Array.from({ length: 2 }, () => Math.floor(Math.random() * 1679616).toString(36).padStart(4, '0')).join('').toUpperCase().slice(0, 8)
    return `KR${stamp}${rand}`
  }

  private async recordEvent(
    manager: EntityManager | null,
    bizType: string,
    bizId: string | null,
    actorType: string,
    actorId: string | null,
    action: string,
    detail: Record<string, unknown> | null,
  ): Promise<void> {
    if (manager) {
      await manager.insert(ShopEventEntity, { bizType, bizId, actorType, actorId, action, detail } as never)
    }
    else {
      await this.eventRepository.insert({ bizType, bizId, actorType, actorId, action, detail } as never)
    }
  }

  private toMemberVo(o: ShopOrderEntity): MemberOrderVo {
    return {
      orderNo: o.orderNo,
      productId: o.productId,
      productTitle: o.productTitle,
      spec: o.spec,
      unitPrice: o.unitPrice,
      status: o.status,
      payDeadline: o.payDeadline,
      paidAt: o.paidAt,
      canReveal: o.status === ORDER_STATUS.PAID,
      createTime: o.createTime,
    }
  }

  /** 运营行装配：批量联支付单与供应商名（各一次批量查询，避免 N+1） */
  private async toAdminList(list: ShopOrderEntity[]): Promise<AdminOrderVo[]> {
    if (list.length === 0)
      return []
    const payments = list.length > 0
      ? await this.paymentRepository.find({ where: { orderId: In(list.map(o => o.id)) } })
      : []
    const paymentMap = new Map(payments.map(p => [p.orderId, p]))
    const suppliers = await this.supplierRepository.find({
      where: { id: In([...new Set(list.map(o => o.supplierId))]) },
    })
    const nameMap = new Map(suppliers.map(s => [s.id, s.displayName]))
    return list.map((o) => {
      const p = paymentMap.get(o.id)
      return {
        id: o.id,
        orderNo: o.orderNo,
        memberId: o.memberId,
        supplierName: nameMap.get(o.supplierId) ?? null,
        productTitle: o.productTitle,
        spec: o.spec,
        unitPrice: o.unitPrice,
        supplyPrice: o.supplyPrice,
        status: o.status,
        channel: p?.channel ?? null,
        verifyStatus: p?.verifyStatus ?? null,
        verifyNote: p?.verifyNote ?? null,
        payDeadline: o.payDeadline,
        paidAt: o.paidAt,
        createTime: o.createTime,
      }
    })
  }
}
