/*
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 模型库服务：管理员维护模型字典（报价只读引用；下架后存量报价保留展示、新增被拒）
 */
import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import type { Repository } from 'typeorm'

import type { ModelAdminVo, ModelCreateDto, ModelUpdateDto } from './model.dto'
import { businessError } from '../../../common/exceptions/business-error'
import type { PageResult } from '../../../common/interfaces/page-result.interface'
import { ModelEntity } from '../entities/model.entity'
import { ShopErrorCode } from '../error-codes'

@Injectable()
export class ModelService {
  constructor(
    @InjectRepository(ModelEntity)
    private readonly modelRepository: Repository<ModelEntity>,
  ) {}

  /** 分页（关键字匹配厂商 / 标识 / 展示名） */
  async getAdminPage(keyword: string | undefined, pageNo: number, pageSize: number): Promise<PageResult<ModelAdminVo>> {
    const qb = this.modelRepository.createQueryBuilder('m')
    if (keyword?.trim()) {
      qb.where('m.vendor ILIKE :kw OR m.name ILIKE :kw OR m.displayName ILIKE :kw').setParameter('kw', `%${keyword.trim()}%`)
    }
    qb.orderBy('m.createTime', 'DESC')
    qb.skip((pageNo - 1) * pageSize)
    qb.take(pageSize)
    const [list, total] = await qb.getManyAndCount()
    return {
      list: list.map(m => ({ id: m.id, vendor: m.vendor, name: m.name, displayName: m.displayName, status: m.status, createTime: m.createTime })),
      total,
    }
  }

  /** 新增模型：同厂商同标识唯一（23505 冲突转业务码） */
  async create(dto: ModelCreateDto): Promise<ModelAdminVo> {
    const entity = this.modelRepository.create({
      vendor: dto.vendor.trim(),
      name: dto.name.trim(),
      displayName: dto.displayName.trim(),
    })
    try {
      const saved = await this.modelRepository.save(entity)
      return { id: saved.id, vendor: saved.vendor, name: saved.name, displayName: saved.displayName, status: saved.status, createTime: saved.createTime }
    }
    catch (err) {
      if ((err as { code?: string }).code === '23505') {
        throw businessError(ShopErrorCode.MODEL_DUPLICATED.message, { code: ShopErrorCode.MODEL_DUPLICATED })
      }
      throw err
    }
  }

  /** 更新（展示名 / 状态）；下架不影响存量报价展示，仅新报价不可引用 */
  async update(id: string, dto: ModelUpdateDto): Promise<void> {
    const model = await this.modelRepository.findOne({ where: { id } })
    if (!model) {
      throw businessError(ShopErrorCode.MODEL_NOT_EXISTS.message, { code: ShopErrorCode.MODEL_NOT_EXISTS })
    }
    if (dto.displayName !== undefined) model.displayName = dto.displayName.trim()
    if (dto.status !== undefined) model.status = dto.status
    await this.modelRepository.save(model)
  }
}
