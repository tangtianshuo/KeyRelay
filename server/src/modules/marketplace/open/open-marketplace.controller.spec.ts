import { Readable } from 'node:stream'

import { OpenMarketplaceController } from './open-marketplace.controller'

describe('OpenMarketplaceController shared asset endpoints', () => {
  const prevAppKey = process.env.NOVA_APP_KEY
  const appId = '11111111-1111-4111-8111-111111111111'
  const member = { id: 'abcdef12-2222-4222-8222-222222222222', appKey: 'nova-test-key', refreshTokenHash: 'hash-1' }

  beforeAll(() => {
    process.env.NOVA_APP_KEY = 'nova-test-key'
  })

  afterAll(() => {
    process.env.NOVA_APP_KEY = prevAppKey
  })

  function buildController() {
    const appRepo = { findOneBy: jest.fn(async () => ({ id: appId, appKey: 'nova-test-key', status: 'enabled' })) }
    const tokens = { findActiveByHash: jest.fn(async () => ({ memberId: member.id, appId })) }
    const subscriptions = { getIntrospectSegment: jest.fn(async () => ({ subscribed: true })) }
    const promptService = {}
    const canvasService = {}
    const sharedAssetService = {
      listPublished: jest.fn(async () => ({ items: [{ id: 'a1', isOwner: true }], total: 1, categories: ['客厅'] })),
      publish: jest.fn(async () => ({ id: 'a2', kind: 'image', title: '客厅图', isOwner: true })),
      getCoverStream: jest.fn(async () => ({ stream: Readable.from(Buffer.from('png')), mimeType: 'image/png' })),
      downloadPayloadStream: jest.fn(async () => ({ stream: Readable.from(Buffer.from('png')), mimeType: 'image/png', fileName: '客厅图.png' })),
      removeByAuthor: jest.fn(async () => undefined),
    }
    const controller = new OpenMarketplaceController(
      appRepo as any,
      tokens as any,
      subscriptions as any,
      promptService as any,
      canvasService as any,
      sharedAssetService as any,
    )
    return { controller, sharedAssetService }
  }

  it('forwards GET /assets with verified appId and viewer memberId', async () => {
    const { controller, sharedAssetService } = buildController()
    const res = await (controller as any).listAssets('nova-test-key', member, { kind: 'room3d', keyword: '卧室' })
    expect(res.total).toBe(1)
    expect(sharedAssetService.listPublished).toHaveBeenCalledWith(appId, member.id, { kind: 'room3d', keyword: '卧室' })
  })

  it('forwards POST /assets with payload, cover and masked authorName', async () => {
    const { controller, sharedAssetService } = buildController()
    const payloadFile = { originalname: 'a.png', mimetype: 'image/png', size: 12, buffer: Buffer.from('x') }
    const coverFile = { originalname: 'c.png', mimetype: 'image/png', size: 8, buffer: Buffer.from('y') }
    const res = await (controller as any).publishAsset(
      'nova-test-key',
      member,
      { kind: 'image', title: '客厅图' },
      { payload: [payloadFile], cover: [coverFile] },
    )
    expect(res.id).toBe('a2')
    expect(sharedAssetService.publish).toHaveBeenCalledWith(
      appId,
      { id: member.id, name: '用户abcdef' },
      { kind: 'image', title: '客厅图' },
      payloadFile,
      coverFile,
    )
  })

  it('forwards DELETE /assets/:id with memberId and returns { ok: true }', async () => {
    const { controller, sharedAssetService } = buildController()
    const res = await (controller as any).deleteAsset('nova-test-key', member, 'asset-id-1')
    expect(res).toEqual({ ok: true })
    expect(sharedAssetService.removeByAuthor).toHaveBeenCalledWith(appId, 'asset-id-1', member.id)
  })
})
