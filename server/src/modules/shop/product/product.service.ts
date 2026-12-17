/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 商品服务：供应商侧状态机（创建 / 修改 / 提交 / 上下架 / 暂停）+ 运营审核定价与强管控 + 门展目录与库存提示（商城核心设计 §2.2 / §3.1 / §3.3 / §3.4）
 */
import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Brackets, In } from 'typeorm'
import type { Repository } from 'typeorm'

import type {
  KeyCountVo,
  ManageProductVo,
  ProductPageParam,
  ProductReviewDto,
  ProductSaveDto,
  StoreProductVo,
} from './product.dto'
import { GlobalErrorCode } from '../../../common/errors/error-code'
import { businessError } from '../../../common/exceptions/business-error'
import type { PageResult } from '../../../common/interfaces/page-result.interface'
import { ShopKeyEntity } from '../entities/key.entity'
import { ShopProductEntity } from '../entities/product.entity'
import { ShopSupplierEntity } from '../entities/supplier.entity'
import { ShopErrorCode } from '../error-codes'
import { KEY_STATUS } from '../shop.constants'
import { EDITABLE_REDEMPTION_STATUS, PRODUCT_STATUS } from '../shop.constants'

@Injectable()
export class ProductService {
  constructor(
    @InjectRepository(ShopProductEntity)
    private readonly productRepository: Repository<ShopProductEntity>,
    @InjectRepository(ShopSupplierEntity)
    private readonly supplierRepository: Repository<ShopSupplierEntity>,
    @InjectRepository(ShopKeyEntity)
    private readonly keyRepository: Repository<ShopKeyEntity>,
  ) {}

  // ===== 供应商侧 =====

  /** 创建商品（草稿）：绑定供应商主体 */
  async create(supplierId: string, dto: ProductSaveDto): Promise<string> {
    const entity = this.productRepository.create(this.mapSave(dto, { supplierId, status: PRODUCT_STATUS.DRAFT }))
    const saved = await this.productRepository.save(entity)
    return saved.id
  }

  /** 修改商品：兑换体系 / 规格 / 兑换说明仅草稿与驳回态可改（其余状态改了也不生效——设计 §2.2 锁定语义） */
  async update(supplierId: string, productId: string, dto: ProductSaveDto): Promise<void> {
    const product = await this.getOwnedProduct(supplierId, productId)
    const redemptionLocked = !EDITABLE_REDEMPTION_STATUS.includes(product.status)
    this.productRepository.merge(product, this.mapSave(dto, {}, { skipRedemption: redemptionLocked }))
    // 非兑换字段在在售 / 暂停态修改：展示信息变更须重新审核（置回待审，保留原价）
    if (!EDITABLE_REDEMPTION_STATUS.includes(product.status)) {
      product.status = PRODUCT_STATUS.PENDING
      product.rejectReason = null
    }
    await this.productRepository.save(product)
  }

  /** 提交审核：草稿 / 驳回态可提交 */
  async submit(supplierId: string, productId: string): Promise<void> {
    const product = await this.getOwnedProduct(supplierId, productId)
    if (![PRODUCT_STATUS.DRAFT, PRODUCT_STATUS.REJECTED].includes(product.status as never)) {
      throw businessError(ShopErrorCode.PRODUCT_STATUS_FORBIDDEN.message, {
        code: ShopErrorCode.PRODUCT_STATUS_FORBIDDEN,
      })
    }
    product.status = PRODUCT_STATUS.PENDING
    product.rejectReason = null
    await this.productRepository.save(product)
  }

  /** 上架：已过审（approved）才可；在售 / 暂停恢复走对应入口 */
  async putOnSale(supplierId: string, productId: string): Promise<void> {
    const product = await this.getOwnedProduct(supplierId, productId)
    if (product.status === PRODUCT_STATUS.PAUSED) {
      product.status = PRODUCT_STATUS.ON_SALE
    }
    else if (product.status === PRODUCT_STATUS.APPROVED) {
      if (product.retailPrice === null) {
        throw businessError(ShopErrorCode.PRODUCT_NOT_APPROVED.message, {
          code: ShopErrorCode.PRODUCT_NOT_APPROVED,
        })
      }
      product.status = PRODUCT_STATUS.ON_SALE
    }
    else {
      throw businessError(ShopErrorCode.PRODUCT_STATUS_FORBIDDEN.message, {
        code: ShopErrorCode.PRODUCT_STATUS_FORBIDDEN,
      })
    }
    await this.productRepository.save(product)
  }

  /** 暂停供货（供应商侧）：阻止新单，已预留订单继续按快照核对支付 */
  async pause(supplierId: string, productId: string): Promise<void> {
    const product = await this.getOwnedProduct(supplierId, productId)
    if (product.status !== PRODUCT_STATUS.ON_SALE) {
      throw businessError(ShopErrorCode.PRODUCT_STATUS_FORBIDDEN.message, {
        code: ShopErrorCode.PRODUCT_STATUS_FORBIDDEN,
      })
    }
    product.status = PRODUCT_STATUS.PAUSED
    await this.productRepository.save(product)
  }

  /** 下架：阻止新单且门展不可见（历史订单仍可查） */
  async takeDown(supplierId: string, productId: string): Promise<void> {
    const product = await this.getOwnedProduct(supplierId, productId)
    if (![PRODUCT_STATUS.ON_SALE, PRODUCT_STATUS.PAUSED].includes(product.status as never)) {
      throw businessError(ShopErrorCode.PRODUCT_STATUS_FORBIDDEN.message, {
        code: ShopErrorCode.PRODUCT_STATUS_FORBIDDEN,
      })
    }
    product.status = PRODUCT_STATUS.OFF_SALE
    await this.productRepository.save(product)
  }

  /** 供应商商品分页（含各状态卡密计数） */
  async getSupplierPage(supplierId: string, param: ProductPageParam): Promise<PageResult<ManageProductVo>> {
    const qb = this.productRepository.createQueryBuilder('p')
      .where('p.supplierId = :supplierId', { supplierId })
    if (param.keyword?.trim()) {
      qb.andWhere('p.title ILIKE :kw', { kw: `%${param.keyword.trim()}%` })
    }
    qb.orderBy('p.createTime', 'DESC')
    qb.skip(((param.pageNo ?? 1) - 1) * (param.pageSize ?? 10))
    qb.take(param.pageSize ?? 10)
    const [list, total] = await qb.getManyAndCount()
    const counts = await this.loadKeyCounts(list.map(p => p.id))
    const supplier = await this.supplierRepository.findOne({ where: { id: supplierId } })
    return {
      list: list.map(p => this.toManageVo(p, counts.get(p.id) ?? null, supplier?.displayName ?? null)),
      total,
    }
  }

  /** 供应商商品详情 */
  async getSupplierOne(supplierId: string, productId: string): Promise<ManageProductVo> {
    const product = await this.getOwnedProduct(supplierId, productId)
    const counts = await this.loadKeyCounts([productId])
    const supplier = await this.supplierRepository.findOne({ where: { id: supplierId } })
    return this.toManageVo(product, counts.get(productId) ?? null, supplier?.displayName ?? null)
  }

  // ===== 运营侧 =====

  /** 运营分页（全状态；关键字 + 状态 + 供应商筛选） */
  async getAdminPage(param: ProductPageParam & { status?: string, supplierId?: string }): Promise<PageResult<ManageProductVo>> {
    const qb = this.productRepository.createQueryBuilder('p')
    if (param.keyword?.trim()) {
      qb.andWhere('p.title ILIKE :kw', { kw: `%${param.keyword.trim()}%` })
    }
    if (param.status) {
      qb.andWhere('p.status = :status', { status: param.status })
    }
    if (param.supplierId) {
      qb.andWhere('p.supplierId = :supplierId', { supplierId: param.supplierId })
    }
    qb.orderBy('p.createTime', 'DESC')
    qb.skip(((param.pageNo ?? 1) - 1) * (param.pageSize ?? 10))
    qb.take(param.pageSize ?? 10)
    const [list, total] = await qb.getManyAndCount()
    const counts = await this.loadKeyCounts(list.map(p => p.id))
    const suppliers = list.length > 0
      ? await this.supplierRepository.find({ where: { id: In([...new Set(list.map(p => p.supplierId))]) } })
      : []
    const nameMap = new Map(suppliers.map(s => [s.id, s.displayName]))
    return {
      list: list.map(p => this.toManageVo(p, counts.get(p.id) ?? null, nameMap.get(p.supplierId) ?? null)),
      total,
    }
  }

  /** 运营审核：approved 必须带正整数零售价（定价动作）；驳回必填原因 */
  async review(productId: string, operatorId: string, dto: ProductReviewDto): Promise<void> {
    const product = await this.getExistsProduct(productId)
    if (product.status !== PRODUCT_STATUS.PENDING) {
      throw businessError(ShopErrorCode.PRODUCT_STATUS_FORBIDDEN.message, {
        code: ShopErrorCode.PRODUCT_STATUS_FORBIDDEN,
      })
    }
    if (dto.decision === 'approved') {
      if (dto.retailPrice === undefined) {
        throw businessError(ShopErrorCode.PRODUCT_PRICE_INVALID.message, {
          code: ShopErrorCode.PRODUCT_PRICE_INVALID,
        })
      }
      product.retailPrice = dto.retailPrice
      product.rejectReason = null
    }
    else {
      const reason = dto.reason?.trim()
      if (!reason) {
        throw businessError('驳回必须填写原因', { code: GlobalErrorCode.BUSINESS_ERROR })
      }
      product.rejectReason = reason
    }
    product.status = dto.decision
    product.reviewedBy = operatorId
    product.reviewedAt = new Date()
    await this.productRepository.save(product)
  }

  /** 运营强管控：暂停 / 下架（不做状态来源限制——管控优先于供应商侧状态机细节，仅拒绝终态） */
  async adminControl(productId: string, targetStatus: 'paused' | 'off_sale'): Promise<void> {
    const product = await this.getExistsProduct(productId)
    if (![PRODUCT_STATUS.ON_SALE, PRODUCT_STATUS.PAUSED].includes(product.status as never)) {
      throw businessError(ShopErrorCode.PRODUCT_STATUS_FORBIDDEN.message, {
        code: ShopErrorCode.PRODUCT_STATUS_FORBIDDEN,
      })
    }
    product.status = targetStatus
    await this.productRepository.save(product)
  }

  // ===== 门展侧 =====

  /** 在售目录分页（公开）：只回展示字段，库存提示为布尔不暴露精确数量 */
  async getStorePage(keyword: string | undefined, category: string | undefined, pageNo: number, pageSize: number): Promise<PageResult<StoreProductVo>> {
    const qb = this.productRepository.createQueryBuilder('p')
      .where('p.status = :status', { status: PRODUCT_STATUS.ON_SALE })
    if (keyword?.trim()) {
      qb.andWhere(new Brackets(qb2 => qb2
        .where('p.title ILIKE :kw')
        .orWhere('p.spec ILIKE :kw')))
      qb.setParameter('kw', `%${keyword.trim()}%`)
    }
    if (category?.trim()) {
      qb.andWhere('p.category = :category', { category: category.trim() })
    }
    qb.orderBy('p.createTime', 'DESC')
    qb.skip((pageNo - 1) * pageSize)
    qb.take(pageSize)
    const [list, total] = await qb.getManyAndCount()
    const stockIds = await this.loadInStockIds(list.map(p => p.id))
    const suppliers = list.length > 0
      ? await this.supplierRepository.find({ where: { id: In([...new Set(list.map(p => p.supplierId))]) } })
      : []
    const nameMap = new Map(suppliers.map(s => [s.id, s.displayName]))
    return {
      list: list.map(p => this.toStoreVo(p, nameMap.get(p.supplierId) ?? '', stockIds.has(p.id))),
      total,
    }
  }

  /** 在售详情（公开）：非在售按不存在处理（游客不可见下架与暂停商品语义） */
  async getStoreOne(productId: string): Promise<StoreProductVo> {
    const product = await this.productRepository.findOne({ where: { id: productId } })
    if (product?.status !== PRODUCT_STATUS.ON_SALE) {
      throw businessError(ShopErrorCode.PRODUCT_NOT_EXISTS.message, {
        code: ShopErrorCode.PRODUCT_NOT_EXISTS,
      })
    }
    const stockIds = await this.loadInStockIds([productId])
    const supplier = await this.supplierRepository.findOne({ where: { id: product.supplierId } })
    return this.toStoreVo(product, supplier?.displayName ?? '', stockIds.has(productId))
  }

  /** 买家下单前置校验：在售且零售价就绪，返回商品（M2 下单事务复用） */
  async getOrderableProduct(productId: string): Promise<ShopProductEntity> {
    const product = await this.productRepository.findOne({ where: { id: productId } })
    if (!product || !ORDERABLE(product) || product.retailPrice === null) {
      throw businessError(ShopErrorCode.ORDER_PRODUCT_NOT_ORDERABLE.message, {
        code: ShopErrorCode.ORDER_PRODUCT_NOT_ORDERABLE,
      })
    }
    return product
  }

  // ===== 私有 =====

  private mapSave(dto: ProductSaveDto, base: Partial<ShopProductEntity>, opts: { skipRedemption?: boolean } = {}): Partial<ShopProductEntity> {
    return {
      ...base,
      title: dto.title,
      summary: dto.summary ?? null,
      category: dto.category,
      ...(opts.skipRedemption ? {} : { redemptionFamily: dto.redemptionFamily, spec: dto.spec, usageNote: dto.usageNote }),
      region: dto.region ?? null,
      afterSaleNote: dto.afterSaleNote ?? null,
    }
  }

  private async getExistsProduct(productId: string): Promise<ShopProductEntity> {
    const product = await this.productRepository.findOne({ where: { id: productId } })
    if (!product) {
      throw businessError(ShopErrorCode.PRODUCT_NOT_EXISTS.message, {
        code: ShopErrorCode.PRODUCT_NOT_EXISTS,
      })
    }
    return product
  }

  /** 取本人商品（供应商维度越权统一「商品不存在」文案，不泄露存在性） */
  private async getOwnedProduct(supplierId: string, productId: string): Promise<ShopProductEntity> {
    const product = await this.productRepository.findOne({ where: { id: productId, supplierId } })
    if (!product) {
      throw businessError(ShopErrorCode.PRODUCT_NOT_OWNED.message, {
        code: ShopErrorCode.PRODUCT_NOT_OWNED,
      })
    }
    return product
  }

  /** 各商品卡密状态计数（一次分组查询，避免逐商品 N+1） */
  private async loadKeyCounts(productIds: string[]): Promise<Map<string, KeyCountVo>> {
    const map = new Map<string, KeyCountVo>()
    if (productIds.length === 0)
      return map
    const rows = await this.keyRepository
      .createQueryBuilder('k')
      .select('k.productId', 'productId')
      .addSelect('k.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('k.productId IN (:...ids)', { ids: productIds })
      .groupBy('k.productId')
      .addGroupBy('k.status')
      .getRawMany<{ productId: string, status: string, count: string }>()
    for (const id of productIds) {
      map.set(id, { available: 0, reserved: 0, delivered: 0, disabled: 0 })
    }
    for (const row of rows) {
      const entry = map.get(row.productId)
      if (entry && row.status in entry) {
        entry[row.status as keyof KeyCountVo] = Number(row.count)
      }
    }
    return map
  }

  /** 在售且有可用未过期库存的商品 id 集合（库存提示一次批量判定） */
  private async loadInStockIds(productIds: string[]): Promise<Set<string>> {
    if (productIds.length === 0)
      return new Set()
    const now = new Date()
    const rows = await this.keyRepository
      .createQueryBuilder('k')
      .select('DISTINCT k.productId', 'productId')
      .where('k.productId IN (:...ids)', { ids: productIds })
      .andWhere('k.status = :status', { status: KEY_STATUS.AVAILABLE })
      .andWhere('(k.expiresAt IS NULL OR k.expiresAt > :now)', { now })
      .getRawMany<{ productId: string }>()
    return new Set(rows.map(r => r.productId))
  }

  private toStoreVo(p: ShopProductEntity, supplierName: string, inStock: boolean): StoreProductVo {
    return {
      id: p.id,
      title: p.title,
      summary: p.summary,
      category: p.category,
      spec: p.spec,
      region: p.region,
      usageNote: p.usageNote,
      afterSaleNote: p.afterSaleNote,
      retailPrice: p.retailPrice ?? 0,
      supplierName,
      inStock,
    }
  }

  private toManageVo(p: ShopProductEntity, keyCount: KeyCountVo | null, supplierName: string | null): ManageProductVo {
    return {
      id: p.id,
      supplierId: p.supplierId,
      supplierName,
      title: p.title,
      summary: p.summary,
      category: p.category,
      redemptionFamily: p.redemptionFamily,
      spec: p.spec,
      region: p.region,
      usageNote: p.usageNote,
      afterSaleNote: p.afterSaleNote,
      retailPrice: p.retailPrice,
      supplyPrice: p.supplyPrice,
      status: p.status,
      rejectReason: p.rejectReason,
      reviewedAt: p.reviewedAt,
      keyCount,
      createTime: p.createTime,
    }
  }
}

/** 在售判定（可下单）：on_sale 且零售价就绪 */
function ORDERABLE(p: ShopProductEntity): boolean {
  return p.status === PRODUCT_STATUS.ON_SALE && p.retailPrice !== null
}
