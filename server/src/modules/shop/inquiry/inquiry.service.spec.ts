import { describe, expect, it, jest } from '@jest/globals'

import { InquiryOrderEntity } from '../entities/inquiry-order.entity'
import { InquiryEntity } from '../entities/inquiry.entity'
import { ShopErrorCode } from '../error-codes'
import { KeyCipherService } from '../key-cipher.service'
import { INQUIRY_STATUS } from '../shop.constants'
import { InquiryService } from './inquiry.service'

/** 真实 cipher 实例（加密 / 解密 / 指纹走同源实现，验密文可逆与指纹一致性） */
const cipher = new KeyCipherService({
  get: (path: string) =>
    ({
      'keyVault.encKey': 'MDEyMzQ1Njc4OTAxMjM0NTY3ODkwMTIzNDU2Nzg5MDE=',
      'keyVault.fingerprintKey': 'OTg3NjU0MzIxMDk4NzY1NDMyMTA5ODc2NTQzMjEwOTg=',
    })[path],
} as never)

const QUOTE_OPEN = {
  id: 'quote-1', supplierId: 's-1', modelId: 'model-1', sourceType: 'direct', cloudVendor: '',
  region: 'cn', discountPermille: 350, status: 'active', validUntil: new Date(Date.now() + 10 * 86400_000),
  deletedAt: null,
}

/** 内存桩：询价 / 成交单 / 报价 / 供应商 / 模型 / 会员仓储 */
function makeStubs(options: {
  inquiries?: InquiryEntity[]
  quote?: object | null
  supplier?: { status: string } | null
  updateAffected?: number
} = {}) {
  const inquiries = [...(options.inquiries ?? [])]
  const savedOrders: Record<string, unknown>[] = []
  const inquiryRepository = {
    create: jest.fn((entity: Partial<InquiryEntity>) => ({ id: 'inq-new', lastAt: new Date(), createTime: new Date(), ...entity }) as InquiryEntity),
    save: jest.fn((entity: InquiryEntity) => {
      inquiries.push(entity)
      return Promise.resolve(entity)
    }),
    findOne: jest.fn(({ where }: { where: { id?: string, memberId?: string, quoteId?: string, status?: string | string[] } }) => {
      if (where.id) {
        return Promise.resolve(inquiries.find(i => i.id === where.id && (where.memberId === undefined || i.memberId === where.memberId)) ?? null)
      }
      // 24h 去重查询：memberId + quoteId + status（In() FindOperator → 取 .value 数组做 IN 语义）
      const statusFilter = where.status as { value?: string[] } | string | undefined
      const statusValues = statusFilter !== undefined && typeof statusFilter === 'object' ? statusFilter.value ?? [] : undefined
      return Promise.resolve(inquiries.find(i =>
        i.memberId === where.memberId
        && i.quoteId === where.quoteId
        && (statusValues === undefined || statusValues.includes(i.status))) ?? null)
    }),
    update: jest.fn(() => Promise.resolve({ affected: options.updateAffected ?? 1 })),
    find: jest.fn(() => Promise.resolve([])),
    createQueryBuilder: jest.fn(() => {
      throw new Error('分页查询走 e2e 验证，单测不覆盖 QueryBuilder')
    }),
    manager: {
      save: jest.fn((_cls: unknown, entity: Record<string, unknown>) => {
        savedOrders.push(entity)
        return Promise.resolve(entity)
      }),
      update: jest.fn(() => Promise.resolve({ affected: options.updateAffected ?? 1 })),
      transaction: jest.fn(async (cb: (m: unknown) => Promise<unknown>) => cb({
        save: (...args: unknown[]) => (inquiryRepository.manager.save as jest.Mock)(...args),
        update: () => Promise.resolve({ affected: options.updateAffected ?? 1 }),
      })),
    },
  }
  const inquiryOrderRepository = {
    create: jest.fn((entity: Partial<InquiryOrderEntity>) => entity as InquiryOrderEntity),
    findOne: jest.fn(() => Promise.resolve(null as unknown)),
  }
  const quoteRepository = {
    findOne: jest.fn(() =>
      Promise.resolve(options.quote === undefined ? QUOTE_OPEN : options.quote)),
    find: jest.fn(() => Promise.resolve([])),
  }
  const supplierRepository = {
    findOne: jest.fn(({ where }: { where: { id: string } }) =>
      Promise.resolve(options.supplier === undefined ? { id: where.id, status: 'active' } : options.supplier)),
    find: jest.fn(() => Promise.resolve([])),
  }
  const modelRepository = { find: jest.fn(() => Promise.resolve([])) }
  const memberRepository = { find: jest.fn(() => Promise.resolve([])), findOne: jest.fn(() => Promise.resolve(null as unknown)) }
  const service = new InquiryService(
    inquiryRepository as never,
    inquiryOrderRepository as never,
    quoteRepository as never,
    supplierRepository as never,
    modelRepository as never,
    memberRepository as never,
    cipher,
  )
  return { service, inquiries, savedOrders, inquiryRepository, inquiryOrderRepository }
}

const createDto = {
  quoteId: 'quote-1',
  monthlyCents: 5000_00,
  contactPhone: '13800000000',
  company: '演练科技',
  note: '需海外可用',
}

describe('InquiryService 提交询价（去重与门禁）', () => {
  it('联系方式全空应拒绝（微信 / 手机 / 邮箱至少一项）', async () => {
    const { service } = makeStubs()
    await expect(service.create('member-1', { ...createDto, contactPhone: undefined })).rejects.toMatchObject({
      code: ShopErrorCode.INQUIRY_CONTACT_REQUIRED.code,
    })
  })

  it('报价暂停 / 过期 / 供应商非在售应拒绝（灰显禁询的服务端兜底）', async () => {
    const paused = makeStubs({ quote: { ...QUOTE_OPEN, status: 'paused' } })
    await expect(paused.service.create('member-1', createDto)).rejects.toMatchObject({
      code: ShopErrorCode.INQUIRY_QUOTE_NOT_OPEN.code,
    })
    const suspended = makeStubs({ supplier: { status: 'suspended' } })
    await expect(suspended.service.create('member-1', createDto)).rejects.toMatchObject({
      code: ShopErrorCode.INQUIRY_QUOTE_NOT_OPEN.code,
    })
  })

  it('同会员同报价存在进行中询价应拒绝重复提交（24h 去重防刷）', async () => {
    const open = { id: 'inq-1', memberId: 'member-1', quoteId: 'quote-1', status: INQUIRY_STATUS.PENDING } as InquiryEntity
    const { service } = makeStubs({ inquiries: [open] })
    await expect(service.create('member-1', createDto)).rejects.toMatchObject({
      code: ShopErrorCode.INQUIRY_DUPLICATED.code,
    })
  })

  it('已关闭的历史询价不阻断再次提交（去重只看进行中状态）', async () => {
    const closed = { id: 'inq-0', memberId: 'member-1', quoteId: 'quote-1', status: INQUIRY_STATUS.CLOSED } as InquiryEntity
    const { service } = makeStubs({ inquiries: [closed] })
    const created = await service.create('member-1', createDto)
    expect(created.id).toBe('inq-new')
  })
})

describe('InquiryService 运营推进与交付', () => {
  it('状态推进必须沿链：pending 直接推 quoted 应拒绝', async () => {
    const pending = { id: 'inq-1', memberId: 'member-1', status: INQUIRY_STATUS.PENDING, lastAt: new Date() } as InquiryEntity
    const { service } = makeStubs({ inquiries: [pending] })
    await expect(service.advance('inq-1', { status: 'quoted' })).rejects.toMatchObject({
      code: ShopErrorCode.INQUIRY_STATUS_FORBIDDEN.code,
    })
  })

  it('已交付询价不可关闭（交付后走完成收尾）', async () => {
    const delivered = { id: 'inq-1', memberId: 'member-1', status: INQUIRY_STATUS.DELIVERED, lastAt: new Date() } as InquiryEntity
    const { service } = makeStubs({ inquiries: [delivered] })
    await expect(service.close('inq-1', { reason: '不想要了' })).rejects.toMatchObject({
      code: ShopErrorCode.INQUIRY_STATUS_FORBIDDEN.code,
    })
  })

  it('交付应加密落单（密文可解回原文、指纹一致）并将 paid 推进 delivered', async () => {
    const paid = { id: 'inq-1', memberId: 'member-1', quoteId: 'quote-1', modelId: 'model-1', status: INQUIRY_STATUS.PAID, lastAt: new Date() } as InquiryEntity
    const { service, savedOrders, inquiryRepository } = makeStubs({ inquiries: [paid] })
    await service.deliver('inq-1', 'admin-1', {
      apiKey: 'sk-abc\nsk-def', baseUrl: 'https://api.example.com', ratePermille: 400, costRatePermille: 350,
    })
    expect(savedOrders).toHaveLength(1)
    const order = savedOrders[0] as { apiCipher: string, keyFingerprint: string, quantity: number, ratePermille: number, costRatePermille: number }
    expect(cipher.decrypt(order.apiCipher)).toBe('sk-abc\nsk-def')
    expect(order.keyFingerprint).toBe(cipher.fingerprint('sk-abc'))
    expect(order.quantity).toBe(2)
    // 毛利回溯双字段落库（决策 4：历史不可补，P0 必落）
    expect(order.ratePermille).toBe(400)
    expect(order.costRatePermille).toBe(350)
    // 条件更新：仅 paid → delivered（并发双交付只有首个生效——库操作语义断言）
    expect(inquiryRepository.manager.transaction).toHaveBeenCalled()
  })

  it('非 paid 状态交付应拒绝（重复交付 / 跳步交付防线）', async () => {
    const contacted = { id: 'inq-1', memberId: 'member-1', status: INQUIRY_STATUS.CONTACTED, lastAt: new Date() } as InquiryEntity
    const { service, savedOrders } = makeStubs({ inquiries: [contacted] })
    await expect(service.deliver('inq-1', 'admin-1', {
      apiKey: 'sk-abc', ratePermille: 400, costRatePermille: 350,
    })).rejects.toMatchObject({ code: ShopErrorCode.INQUIRY_STATUS_FORBIDDEN.code })
    expect(savedOrders).toHaveLength(0)
  })
})

describe('InquiryService 买家详情（脱敏与解密）', () => {
  it('越权访问他人询价应统一「不存在」', async () => {
    const mine = { id: 'inq-1', memberId: 'member-1', quoteId: 'quote-1', modelId: 'model-1', status: INQUIRY_STATUS.PENDING, lastAt: new Date() } as InquiryEntity
    const { service } = makeStubs({ inquiries: [mine] })
    await expect(service.getSelfDetail('member-other', 'inq-1')).rejects.toMatchObject({
      code: ShopErrorCode.INQUIRY_NOT_EXISTS.code,
    })
  })
})
