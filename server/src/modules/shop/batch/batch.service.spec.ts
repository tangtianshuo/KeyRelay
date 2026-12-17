import { beforeEach, describe, expect, it, jest } from '@jest/globals'

import { BatchService } from './batch.service'
import { ShopProductEntity } from '../entities/product.entity'
import { KeyCipherService } from '../key-cipher.service'

/** 内存桩：镜像 batch / key 仓储与事务管理器语义 */
function makeStubs(options: { existingFingerprints?: string[] } = {}) {
  const savedBatches: Record<string, unknown>[] = []
  const insertedKeys: Record<string, unknown>[] = []
  const batchRepository = {
    findOne: jest.fn((): Promise<unknown> => Promise.resolve(null)),
    manager: {
      transaction: jest.fn(async (cb: (m: unknown) => Promise<unknown>) =>
        cb({
          save: (_cls: unknown, entity: Record<string, unknown>) => {
            savedBatches.push(entity)
            return { ...entity, id: 'batch-1' }
          },
          insert: (_cls: unknown, rows: Record<string, unknown>[]) => {
            insertedKeys.push(...rows)
            return Promise.resolve()
          },
          update: () => Promise.resolve(),
        })),
    },
    find: jest.fn(() => Promise.resolve([])),
  }
  const keyRepository = {
    find: jest.fn(() =>
      Promise.resolve((options.existingFingerprints ?? []).map(fp => ({ fingerprint: fp }))),
    ),
  }
  const productRepository = {
    findOne: jest.fn((): Promise<ShopProductEntity | null> =>
      Promise.resolve({ id: 'p1', redemptionFamily: 'family-a', status: 'draft' } as ShopProductEntity),
    ),
  }
  const cipher = new KeyCipherService({
    get: (path: string) =>
      ({
        'keyVault.encKey': 'MDEyMzQ1Njc4OTAxMjM0NTY3ODkwMTIzNDU2Nzg5MDE=',
        'keyVault.fingerprintKey': 'OTg3NjU0MzIxMDk4NzY1NDMyMTA5ODc2NTQzMjEwOTg=',
      })[path],
  } as never)
  const service = new BatchService(
    batchRepository as never,
    keyRepository as never,
    productRepository as never,
    cipher,
  )
  return { service, batchRepository, keyRepository, productRepository, savedBatches, insertedKeys }
}

function makeDto(keys: string[], requestNo = 'req-001') {
  return { keys, supplyPrice: 500, requestNo, expiresAt: undefined }
}

describe('BatchService 导入（卡密入库安全与去重契约）', () => {
  let stubs: ReturnType<typeof makeStubs>

  beforeEach(() => {
    stubs = makeStubs()
  })

  it('成功导入应加密落库并返回统计（不回显原文）', async () => {
    const result = await stubs.service.import('s1', 'p1', 'm1', makeDto(['AAAA-1111', 'BBBB-2222']))
    expect(result.success).toBe(2)
    expect(result.total).toBe(2)
    expect(stubs.insertedKeys).toHaveLength(2)
    const first = stubs.insertedKeys[0] as { cipher: string, fingerprint: string }
    expect(first.cipher).not.toContain('AAAA-1111')
    expect(first.cipher).toMatch(/^v1:/)
    // 序列化后仍不得出现原文（日志 / 出参口径）
    expect(JSON.stringify(result)).not.toContain('AAAA-1111')
  })

  it('格式非法行应逐行定位且不入库（空行 / 越长 / 含空白）', async () => {
    const result = await stubs.service.import('s1', 'p1', 'm1', makeDto([
      'GOOD-KEY-0001',
      '',
      'ab',
      'HAS SPACE-0001',
    ]))
    expect(result.success).toBe(1)
    expect(result.invalid).toBe(3)
    expect(result.failedLines.map(f => f.line).sort((a, b) => a - b)).toEqual([2, 3, 4])
    expect(stubs.insertedKeys).toHaveLength(1)
  })

  it('批次内重复行只入库一枚，其余按重复计', async () => {
    const result = await stubs.service.import('s1', 'p1', 'm1', makeDto([
      'SAME-KEY-0001',
      'SAME-KEY-0001',
      'OTHER-KEY-0002',
    ]))
    expect(result.success).toBe(2)
    expect(result.duplicate).toBe(1)
    expect(stubs.insertedKeys).toHaveLength(2)
  })

  it('库内同体系指纹应按跨商品重复拒绝并定位行号', async () => {
    // 用同一 cipher 实例计算既有库指纹（模拟同体系内已入库的码）
    const fp = stubs.service.cipher.fingerprint('EXISTS-KEY-0001')
    stubs.keyRepository.find.mockResolvedValue([{ fingerprint: fp }])
    const result = await stubs.service.import('s1', 'p1', 'm1', makeDto([
      'EXISTS-KEY-0001',
      'FRESH-KEY-0002',
    ]))
    expect(result.success).toBe(1)
    expect(result.duplicate).toBe(1)
    expect(result.failedLines).toEqual([{ line: 1, reason: '与已有库存重复（跨商品）' }])
  })

  it('同请求号重复提交应返回原批次结果（幂等）', async () => {
    const existed = { id: 'batch-0', requestNo: 'req-001', total: 3, success: 3, duplicate: 0, invalid: 0, failedLines: [], createTime: new Date() }
    stubs.batchRepository.findOne.mockResolvedValue(existed)
    const result = await stubs.service.import('s1', 'p1', 'm1', makeDto(['ANY-KEY-0001']))
    expect(result.id).toBe('batch-0')
    expect(stubs.savedBatches).toHaveLength(0)
    expect(stubs.insertedKeys).toHaveLength(0)
  })

  it('商品与供应商不匹配应拒绝（越权文案统一「商品不存在」）', async () => {
    stubs.productRepository.findOne.mockResolvedValue(null)
    await expect(stubs.service.import('s1', 'other', 'm1', makeDto(['KEY-0000-0000']))).rejects.toMatchObject({
      code: 700200002,
    })
  })
})
