/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 批次导入服务：单事务批量入库（加密 + 指纹去重）、请求号幂等、失败行定位不回显原文（商城核心设计 §2.3 / §2.4 / §4.1）
 */
import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { In } from 'typeorm'
import type { EntityManager, Repository } from 'typeorm'

import type { BatchImportDto, BatchVo } from './batch.dto'
import { GlobalErrorCode } from '../../../common/errors/error-code'
import { businessError } from '../../../common/exceptions/business-error'
import { ShopImportBatchEntity, type BatchFailedLine } from '../entities/import-batch.entity'
import { ShopKeyEntity } from '../entities/key.entity'
import { ShopProductEntity } from '../entities/product.entity'
import { ShopErrorCode } from '../error-codes'
import { KeyCipherService } from '../key-cipher.service'
import { IMPORT_KEY_MAX_LENGTH, IMPORT_KEY_MIN_LENGTH, KEY_STATUS } from '../shop.constants'

@Injectable()
export class BatchService {
  constructor(
    @InjectRepository(ShopImportBatchEntity)
    private readonly batchRepository: Repository<ShopImportBatchEntity>,
    @InjectRepository(ShopKeyEntity)
    private readonly keyRepository: Repository<ShopKeyEntity>,
    @InjectRepository(ShopProductEntity)
    private readonly productRepository: Repository<ShopProductEntity>,
    private readonly cipher: KeyCipherService,
  ) {}

  /** 批次列表（供应商，按商品） */
  async listByProduct(supplierId: string, productId: string): Promise<BatchVo[]> {
    await this.assertOwnedProduct(supplierId, productId)
    const list = await this.batchRepository.find({
      where: { productId },
      order: { createTime: 'DESC' },
    })
    return list.map(b => this.toVo(b))
  }

  /** 运营批次列表（按商品，跨供应商） */
  async adminListByProduct(productId: string): Promise<BatchVo[]> {
    const list = await this.batchRepository.find({
      where: { productId },
      order: { createTime: 'DESC' },
    })
    return list.map(b => this.toVo(b))
  }

  /**
   * 批量导入（幂等）：同 requestNo 直接返回原批次结果；
   * 否则单事务入库——逐行格式校验 → 指纹预检（批次内去重 + 库内去重）→ 加密落库。
   * 格式 / 重复不中断整批，逐行定位失败原因；全程不回显卡密原文。
   */
  async import(supplierId: string, productId: string, memberId: string, dto: BatchImportDto): Promise<BatchVo> {
    await this.assertOwnedProduct(supplierId, productId)

    // 幂等：同供应商同请求号返回原批次（含已完成的统计，不重复入库）
    const existed = await this.batchRepository.findOne({ where: { supplierId, requestNo: dto.requestNo } })
    if (existed) {
      return this.toVo(existed)
    }

    const product = await this.productRepository.findOne({ where: { id: productId } })
    if (!product) {
      throw businessError(ShopErrorCode.PRODUCT_NOT_EXISTS.message, {
        code: ShopErrorCode.PRODUCT_NOT_EXISTS,
      })
    }
    const expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null
    if (dto.expiresAt && Number.isNaN(expiresAt!.getTime())) {
      throw businessError('批次有效期格式非法', { code: GlobalErrorCode.BUSINESS_ERROR })
    }

    const failedLines: BatchFailedLine[] = []
    const fingerprints = new Set<string>()
    const cipherRows: { cipher: string, fingerprint: string }[] = []
    let duplicate = 0

    for (let i = 0; i < dto.keys.length; i++) {
      const line = i + 1
      const raw = dto.keys[i]
      // 格式校验：空白剔除；长度边界；不含空白字符（卡密为连续 token）
      const trimmed = raw.trim()
      if (
        !trimmed
        || trimmed.length < IMPORT_KEY_MIN_LENGTH
        || trimmed.length > IMPORT_KEY_MAX_LENGTH
        || /\s/.test(trimmed)
      ) {
        failedLines.push({ line, reason: '格式非法（空白或长度越界）' })
        continue
      }
      const fingerprint = this.cipher.fingerprint(trimmed)
      // 批次内去重：同行数枚相同码只入库一枚
      if (fingerprints.has(fingerprint)) {
        duplicate++
        failedLines.push({ line, reason: '与同批其他行重复' })
        continue
      }
      fingerprints.add(fingerprint)
      cipherRows.push({ cipher: this.cipher.encrypt(trimmed), fingerprint })
    }

    // 库内去重预检：同兑换体系内已存在的指纹按重复行拒绝（数据库唯一索引兜底并发）
    let existing = new Set<string>()
    if (cipherRows.length > 0) {
      const rows = await this.keyRepository.find({
        where: { redemptionFamily: product.redemptionFamily, fingerprint: In([...fingerprints]) },
        select: ['fingerprint'],
      })
      existing = new Set(rows.map(r => r.fingerprint))
    }

    const pending = cipherRows.filter(row => !existing.has(row.fingerprint))
    const duplicatedInDb = cipherRows.length - pending.length
    // 重复行定位：按指纹回查行号（不暴露原文）
    const fingerprintToLine = new Map<string, number>()
    dto.keys.forEach((raw, i) => {
      const trimmed = raw.trim()
      if (trimmed && !fingerprintToLine.has(this.cipher.fingerprint(trimmed))) {
        fingerprintToLine.set(this.cipher.fingerprint(trimmed), i + 1)
      }
    })
    const dbFailedLines: BatchFailedLine[] = [...existing]
      .map(fp => ({ line: fingerprintToLine.get(fp) ?? 0, reason: '与已有库存重复（跨商品）' }))
      .filter(item => item.line > 0)

    // 单事务：批次行 + 全部卡密行一起提交（部分失败全部回滚，不留半批）
    const result = await this.batchRepository.manager.transaction(async (manager: EntityManager) => {
      const batch = await manager.save(ShopImportBatchEntity, {
        productId,
        supplierId,
        supplyPrice: dto.supplyPrice,
        expiresAt,
        requestNo: dto.requestNo,
        total: dto.keys.length,
        success: pending.length,
        duplicate: duplicate + duplicatedInDb,
        invalid: failedLines.length,
        failedLines: [...failedLines, ...dbFailedLines].sort((a, b) => a.line - b.line),
        importedBy: memberId,
      } as Partial<ShopImportBatchEntity>)
      if (pending.length > 0) {
        await manager.insert(
          ShopKeyEntity,
          pending.map(row => ({
            batchId: batch.id,
            productId,
            redemptionFamily: product.redemptionFamily,
            cipher: row.cipher,
            fingerprint: row.fingerprint,
            supplyPrice: dto.supplyPrice,
            status: KEY_STATUS.AVAILABLE,
            expiresAt,
          })),
        )
        // 参考供货价冗余更新（展示口径，成本核算仍按批次）
        await manager.update(ShopProductEntity, productId, { supplyPrice: dto.supplyPrice })
      }
      return batch
    })

    return this.toVo(result)
  }

  private async assertOwnedProduct(supplierId: string, productId: string): Promise<void> {
    const product = await this.productRepository.findOne({ where: { id: productId, supplierId } })
    if (!product) {
      throw businessError(ShopErrorCode.PRODUCT_NOT_OWNED.message, {
        code: ShopErrorCode.PRODUCT_NOT_OWNED,
      })
    }
  }

  private toVo(b: ShopImportBatchEntity): BatchVo {
    return {
      id: b.id,
      productId: b.productId,
      supplyPrice: b.supplyPrice,
      expiresAt: b.expiresAt?.toISOString() ?? null,
      requestNo: b.requestNo,
      total: b.total,
      success: b.success,
      duplicate: b.duplicate,
      invalid: b.invalid,
      failedLines: b.failedLines ?? [],
      createTime: b.createTime,
    }
  }
}
