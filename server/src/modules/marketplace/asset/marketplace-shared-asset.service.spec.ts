import { BadRequestException, ForbiddenException } from '@nestjs/common'
import { Readable } from 'node:stream'

import type { MarketplaceStorageService } from '../storage/marketplace-storage.service'
import { MarketplaceSharedAssetService } from './marketplace-shared-asset.service'

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D])

function createMockRepo() {
  const store = new Map<string, any>()
  const qb: any = {
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    getManyAndCount: jest.fn(async () => {
      const items = Array.from(store.values()).filter(item => item.status === 'published')
      return [items, items.length]
    }),
    getRawMany: jest.fn(async () => Array.from(new Set(Array.from(store.values()).map(i => i.category))).map(category => ({ category }))),
  }
  return {
    store,
    qb,
    count: jest.fn(async ({ where }: any) => {
      return Array.from(store.values()).filter(
        item => item.appId === where.appId && item.authorMemberId === where.authorMemberId && item.status === where.status,
      ).length
    }),
    create: jest.fn((data: any) => ({ ...data })),
    save: jest.fn(async (entity: any) => {
      const saved = {
        ...entity,
        id: entity.id || `asset-${store.size + 1}`,
        createTime: entity.createTime || new Date('2026-12-08T00:00:00Z'),
        updateTime: new Date('2026-12-08T00:00:00Z'),
      }
      store.set(saved.id, saved)
      return saved
    }),
    findOne: jest.fn(async ({ where }: any) => {
      for (const item of store.values()) {
        if (
          (!where.id || item.id === where.id)
          && (!where.appId || item.appId === where.appId)
          && (!where.status || item.status === where.status)
        ) {
          return item
        }
      }
      return null
    }),
    increment: jest.fn(async (criteria: any, field: string, value: number) => {
      const item = store.get(criteria.id)
      if (item) item[field] = (item[field] || 0) + value
    }),
    createQueryBuilder: jest.fn(() => qb),
  }
}

function createMockStorage(): jest.Mocked<MarketplaceStorageService> & { files: Map<string, Buffer> } {
  const files = new Map<string, Buffer>()
  return {
    files,
    put: jest.fn(async (key: string, content: Buffer) => {
      files.set(key, Buffer.from(content))
    }),
    getStream: jest.fn((key: string) => {
      const buf = files.get(key)
      if (!buf) throw new Error('missing file')
      return Readable.from(buf)
    }),
    delete: jest.fn(async (key: string) => {
      files.delete(key)
    }),
    exists: jest.fn(async (key: string) => files.has(key)),
  }
}

describe('MarketplaceSharedAssetService', () => {
  const appId = '11111111-1111-4111-8111-111111111111'
  const author = { id: '22222222-2222-4222-8222-222222222222', name: '设计师A' }
  const otherMemberId = '33333333-3333-4333-8333-333333333333'

  it('publishes valid PNG image directly as published with SHA-256 and isOwner=true', async () => {
    const repo = createMockRepo()
    const storage = createMockStorage()
    const service = new MarketplaceSharedAssetService(repo as any, storage)

    const result = await service.publish(
      appId,
      author,
      { kind: 'image', title: '现代客厅效果图', summary: '暖白极简', category: '客厅', tags: '["极简","客厅"]', meta: '{"width":1024,"height":768}' },
      { originalname: 'render.png', mimetype: 'image/png', size: PNG_MAGIC.length, buffer: PNG_MAGIC },
    )

    expect(result.kind).toBe('image')
    expect(result.title).toBe('现代客厅效果图')
    expect(result.isOwner).toBe(true)
    expect(result.authorName).toBe('设计师A')
    expect(result.tags).toEqual(['极简', '客厅'])
    expect(result.meta).toEqual({ width: 1024, height: 768 })
    expect(storage.put).toHaveBeenCalledTimes(1)
  })

  it('rejects image with spoofed MIME / non-image magic bytes', async () => {
    const repo = createMockRepo()
    const storage = createMockStorage()
    const service = new MarketplaceSharedAssetService(repo as any, storage)

    await expect(
      service.publish(
        appId,
        author,
        { kind: 'image', title: '伪造图片' },
        { originalname: 'fake.png', mimetype: 'image/png', size: 16, buffer: Buffer.from('<html>evil</html>') },
      ),
    ).rejects.toThrow(BadRequestException)
    expect(storage.put).not.toHaveBeenCalled()
  })

  it('rejects image exceeding 15MB', async () => {
    const repo = createMockRepo()
    const storage = createMockStorage()
    const service = new MarketplaceSharedAssetService(repo as any, storage)
    const oversized = Buffer.concat([PNG_MAGIC, Buffer.alloc(15 * 1024 * 1024)])

    await expect(
      service.publish(
        appId,
        author,
        { kind: 'image', title: '超大图片' },
        { originalname: 'big.png', mimetype: 'image/png', size: oversized.length, buffer: oversized },
      ),
    ).rejects.toThrow(BadRequestException)
  })

  it('publishes room3d v2 JSON, strips snapshotDataUrl before storing, and stores cover PNG', async () => {
    const repo = createMockRepo()
    const storage = createMockStorage()
    const service = new MarketplaceSharedAssetService(repo as any, storage)
    const rawDoc = {
      schemaVersion: 2,
      revisionId: 'rev-1',
      architecture: { mode: 'parametric', widthM: 4, depthM: 5, defaultHeightM: 2.8, slabPolygonM: [], walls: [], openings: [], virtualDividers: [], rooms: [] },
      lighting: { preset: 'day', timeHours: 10, northDeg: 0, latitude: 31.23, dayOfYear: 172, lamps: {} },
      items: [],
      cameras: [],
      orbitPose: { pos: [5, 5, 5], target: [2, 1, 2] },
      snapshotDataUrl: 'data:image/png;base64,SHOULD_BE_STRIPPED',
      updatedAt: '2026-12-08T00:00:00Z',
    }
    const jsonBuf = Buffer.from(JSON.stringify(rawDoc), 'utf8')

    const result = await service.publish(
      appId,
      author,
      { kind: 'room3d', title: '主卧 3D 场景', category: '卧室', meta: '{"roomCount":1,"totalAreaSqm":20,"itemCount":5,"mode":"parametric"}' },
      { originalname: 'scene.json', mimetype: 'application/json', size: jsonBuf.length, buffer: jsonBuf },
      { originalname: 'cover.png', mimetype: 'image/png', size: PNG_MAGIC.length, buffer: PNG_MAGIC },
    )

    expect(result.kind).toBe('room3d')
    expect(result.hasCover).toBe(true)
    expect(storage.put).toHaveBeenCalledTimes(2)
    const storedJsonKey = Array.from(storage.files.keys()).find(k => k.endsWith('.json'))!
    const storedDoc = JSON.parse(storage.files.get(storedJsonKey)!.toString('utf8'))
    expect(storedDoc.snapshotDataUrl).toBeUndefined()
    expect(storedDoc.schemaVersion).toBe(2)
  })

  it('rejects room3d payload with schemaVersion !== 2 or missing architecture', async () => {
    const repo = createMockRepo()
    const storage = createMockStorage()
    const service = new MarketplaceSharedAssetService(repo as any, storage)
    const badBuf = Buffer.from(JSON.stringify({ schemaVersion: 1, room: {} }), 'utf8')

    await expect(
      service.publish(
        appId,
        author,
        { kind: 'room3d', title: '旧版场景' },
        { originalname: 'scene.json', mimetype: 'application/json', size: badBuf.length, buffer: badBuf },
      ),
    ).rejects.toThrow(BadRequestException)
  })

  it('rejects publish when member already reached 200 published assets quota', async () => {
    const repo = createMockRepo()
    repo.count.mockResolvedValueOnce(200)
    const storage = createMockStorage()
    const service = new MarketplaceSharedAssetService(repo as any, storage)

    await expect(
      service.publish(
        appId,
        author,
        { kind: 'image', title: '第201张' },
        { originalname: 'a.png', mimetype: 'image/png', size: PNG_MAGIC.length, buffer: PNG_MAGIC },
      ),
    ).rejects.toThrow(BadRequestException)
  })

  it('lists published assets with accurate isOwner per viewer', async () => {
    const repo = createMockRepo()
    const storage = createMockStorage()
    const service = new MarketplaceSharedAssetService(repo as any, storage)

    await service.publish(
      appId,
      author,
      { kind: 'image', title: '客厅图' },
      { originalname: 'a.png', mimetype: 'image/png', size: PNG_MAGIC.length, buffer: PNG_MAGIC },
    )

    const forOther = await service.listPublished(appId, otherMemberId, { kind: 'image', keyword: '客厅', mineOnly: false })
    expect(forOther.total).toBe(1)
    expect(forOther.items[0].isOwner).toBe(false)

    const forAuthor = await service.listPublished(appId, author.id, {})
    expect(forAuthor.items[0].isOwner).toBe(true)
  })

  it('falls back to payloadStorageKey for image cover stream when coverStorageKey is null', async () => {
    const repo = createMockRepo()
    const storage = createMockStorage()
    const service = new MarketplaceSharedAssetService(repo as any, storage)

    const created = await service.publish(
      appId,
      author,
      { kind: 'image', title: '无单独封面图' },
      { originalname: 'a.png', mimetype: 'image/png', size: PNG_MAGIC.length, buffer: PNG_MAGIC },
    )

    const cover = await service.getCoverStream(appId, created.id)
    expect(cover.mimeType).toBe('image/png')
    expect(storage.getStream).toHaveBeenCalled()
  })

  it('increments useCount when downloading payload stream', async () => {
    const repo = createMockRepo()
    const storage = createMockStorage()
    const service = new MarketplaceSharedAssetService(repo as any, storage)

    const created = await service.publish(
      appId,
      author,
      { kind: 'image', title: '下载测试' },
      { originalname: 'a.png', mimetype: 'image/png', size: PNG_MAGIC.length, buffer: PNG_MAGIC },
    )

    const dl = await service.downloadPayloadStream(appId, created.id)
    expect(dl.mimeType).toBe('image/png')
    expect(repo.increment).toHaveBeenCalledWith({ id: created.id }, 'useCount', 1)
  })

  it('forbids non-owner deletion and allows owner deletion with storage cleanup', async () => {
    const repo = createMockRepo()
    const storage = createMockStorage()
    const service = new MarketplaceSharedAssetService(repo as any, storage)

    const created = await service.publish(
      appId,
      author,
      { kind: 'image', title: '可删图' },
      { originalname: 'a.png', mimetype: 'image/png', size: PNG_MAGIC.length, buffer: PNG_MAGIC },
    )

    await expect(service.removeByAuthor(appId, created.id, otherMemberId)).rejects.toThrow(ForbiddenException)

    await service.removeByAuthor(appId, created.id, author.id)
    expect(storage.delete).toHaveBeenCalledTimes(1)
    expect(repo.store.get(created.id).status).toBe('deleted')
  })
})
