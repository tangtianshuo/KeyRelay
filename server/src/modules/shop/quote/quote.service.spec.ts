import { describe, expect, it, jest } from '@jest/globals'

import { ModelEntity } from '../entities/model.entity'
import { QuoteEntity } from '../entities/quote.entity'
import { ShopSupplierEntity } from '../entities/supplier.entity'
import { ShopErrorCode } from '../error-codes'
import { QuoteService } from './quote.service'

/** 内存桩：报价 / 模型 / 供应商仓储（镜像唯一索引冲突与查询语义） */
function makeStubs(options: { quotes?: QuoteEntity[], models?: ModelEntity[], suppliers?: ShopSupplierEntity[] } = {}) {
  const quotes = [...(options.quotes ?? [])]
  const insert = jest.fn((entity: QuoteEntity) => {
    // 镜像 uk_quote 五元组唯一：同键已存在（未软删）即抛 23505
    const dup = quotes.some(q => !q.deletedAt
      && q.supplierId === entity.supplierId
      && q.modelId === entity.modelId
      && q.sourceType === entity.sourceType
      && q.cloudVendor === entity.cloudVendor
      && q.region === entity.region)
    if (dup) {
      return Promise.reject(Object.assign(new Error('unique violation'), { code: '23505' }))
    }
    quotes.push(entity)
    return Promise.resolve(entity)
  })
  const quoteRepository = {
    create: jest.fn((entity: Partial<QuoteEntity>) => ({ id: 'q-new', updateTime: new Date(), ...entity }) as QuoteEntity),
    save: jest.fn((entity: QuoteEntity) => {
      const dup = quotes.some(q => q.id !== entity.id && !q.deletedAt
        && q.supplierId === entity.supplierId
        && q.modelId === entity.modelId
        && q.sourceType === entity.sourceType
        && q.cloudVendor === entity.cloudVendor
        && q.region === entity.region)
      if (dup) {
        return Promise.reject(Object.assign(new Error('unique violation'), { code: '23505' }))
      }
      quotes.push(entity)
      return Promise.resolve(entity)
    }),
    insert,
    findOne: jest.fn(({ where }: { where: { id: string, supplierId: string } }) => {
      const hit = quotes.find(q => q.id === where.id && q.supplierId === where.supplierId)
      return Promise.resolve(hit ?? null)
    }),
    manager: {
      query: jest.fn(() => Promise.resolve([])),
    },
    createQueryBuilder: jest.fn(() => {
      throw new Error('公开查询走 e2e 验证，单测不覆盖 QueryBuilder')
    }),
  }
  const modelRepository = {
    findOne: jest.fn(({ where }: { where: { id: string } }) => {
      const hit = (options.models ?? []).find(m => m.id === where.id)
      return Promise.resolve(hit ?? null)
    }),
    find: jest.fn(({ where }: { where?: { id?: unknown } } = {}) => {
      // 镜像 IN 数组 where（batch load）
      if (where?.id && Array.isArray(where.id)) {
        const wanted = (where.id as { value?: string[] }[]).map(entry => entry.value ?? []).flat()
        return Promise.resolve((options.models ?? []).filter(m => wanted.includes(m.id)))
      }
      return Promise.resolve(options.models ?? [])
    }),
    createQueryBuilder: jest.fn(() => {
      throw new Error('公开查询走 e2e 验证，单测不覆盖 QueryBuilder')
    }),
  }
  const supplierRepository = {
    find: jest.fn(() => Promise.resolve(options.suppliers ?? [])),
  }
  const service = new QuoteService(
    quoteRepository as never,
    modelRepository as never,
    supplierRepository as never,
  )
  return { service, quotes, insert, quoteRepository }
}

function makeModel(overrides: Partial<ModelEntity> = {}): ModelEntity {
  return { id: 'model-1', vendor: 'OpenAI', name: 'gpt-4o', displayName: 'GPT-4o', status: 'active', deletedAt: null, ...overrides } as ModelEntity
}

function makeQuote(overrides: Partial<QuoteEntity> = {}): QuoteEntity {
  return {
    id: 'q-1', supplierId: 's-1', modelId: 'model-1', sourceType: 'direct', cloudVendor: '',
    region: 'cn', discountPermille: 350, taxIncluded: false,
    validUntil: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
    publicNote: '', note: '', status: 'active', createdBy: 'member-1', createdByType: 'supplier',
    deletedAt: null, updateTime: new Date(), ...overrides,
  } as QuoteEntity
}

describe('QuoteService 新增报价（字段齐全即上架，无人工审核）', () => {
  it('引用已下架模型应拒绝（模型库是上架前置条件）', async () => {
    const { service } = makeStubs({ models: [makeModel({ status: 'off' })] })
    await expect(service.create('s-1', 'member-1', {
      modelId: 'model-1', sourceType: 'direct', region: 'cn', discountPermille: 350,
    })).rejects.toMatchObject({ code: ShopErrorCode.QUOTE_MODEL_INVALID.code })
  })

  it('云厂商来源未填云厂商名应拒绝', async () => {
    const { service } = makeStubs({ models: [makeModel()] })
    await expect(service.create('s-1', 'member-1', {
      modelId: 'model-1', sourceType: 'cloud', cloudVendor: '  ', region: 'cn', discountPermille: 350,
    })).rejects.toMatchObject({ code: ShopErrorCode.QUOTE_CLOUD_VENDOR_REQUIRED.code })
  })

  it('五元组重复（唯一索引 23505）应转业务码提示改原报价', async () => {
    const { service } = makeStubs({ models: [makeModel()], quotes: [makeQuote()] })
    await expect(service.create('s-1', 'member-1', {
      modelId: 'model-1', sourceType: 'direct', region: 'cn', discountPermille: 500,
    })).rejects.toMatchObject({ code: ShopErrorCode.QUOTE_DUPLICATED.code })
  })

  it('直采来源云厂商落空串占位（PG 唯一索引 NULL 互异教训——占位保证防重真实生效）', async () => {
    const { service, quotes } = makeStubs({ models: [makeModel()] })
    const created = await service.create('s-1', 'member-1', {
      modelId: 'model-1', sourceType: 'direct', region: 'cn', discountPermille: 350,
    })
    expect(created.cloudVendor).toBe('')
    expect(created.status).toBe('active')
    expect(quotes).toHaveLength(1)
  })
})

describe('QuoteService 维护（改价即时生效 / 状态机 / 延期复活）', () => {
  it('过期报价不可修改（须先延期）', async () => {
    const { service } = makeStubs({ quotes: [makeQuote({ status: 'expired', validUntil: new Date(Date.now() - 1000) })] })
    await expect(service.update('s-1', 'q-1', { discountPermille: 500 })).rejects.toMatchObject({
      code: ShopErrorCode.QUOTE_STATUS_FORBIDDEN.code,
    })
  })

  it('改折扣应即时生效并留前后值审计事件', async () => {
    const { service, quoteRepository } = makeStubs({ quotes: [makeQuote({ discountPermille: 350 })] })
    const updated = await service.update('s-1', 'q-1', { discountPermille: 300 })
    expect(updated.discountPermille).toBe(300)
    const [sql, params] = (quoteRepository.manager.query as jest.Mock).mock.calls[0] as [string, unknown[]]
    expect(sql).toContain('shop_event')
    expect(params).toEqual(['quote', 'q-1', 'supplier', 's-1', 'quote_price_changed', '{"before":350,"after":300}'])
  })

  it('重新上架要求有效期未过：过期报价直接 resume 应拒绝', async () => {
    const { service } = makeStubs({ quotes: [makeQuote({ status: 'paused', validUntil: new Date(Date.now() - 1000) })] })
    await expect(service.resume('s-1', 'q-1')).rejects.toMatchObject({
      code: ShopErrorCode.QUOTE_VALID_UNTIL_INVALID.code,
    })
  })

  it('延期应从当前有效期与当前时刻的较晚者起算，过期报价延期即复活在售', async () => {
    const expired = makeQuote({ status: 'expired', validUntil: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000) })
    const { service } = makeStubs({ quotes: [expired] })
    await service.extend('s-1', 'q-1', { days: 30 })
    // 从「当前时刻」起算（过期已久）：新有效期应落在 now + 30d 附近
    expect(expired.validUntil.getTime()).toBeGreaterThan(Date.now() + 29 * 24 * 60 * 60 * 1000)
    expect(expired.status).toBe('active')
  })

  it('越权访问他人报价应统一「不存在」（不泄露存在性）', async () => {
    const { service } = makeStubs({ quotes: [makeQuote({ supplierId: 's-1' })] })
    await expect(service.update('s-other', 'q-1', { discountPermille: 500 })).rejects.toMatchObject({
      code: ShopErrorCode.QUOTE_NOT_EXISTS.code,
    })
  })
})
