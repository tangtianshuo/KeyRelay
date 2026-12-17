import { BadRequestException, NotFoundException } from '@nestjs/common'
import { strToU8, zipSync } from 'fflate'
import type { Repository } from 'typeorm'

import type { AppEntity } from '../../appcenter/entities/app.entity'
import type { MarketplaceCanvasEntity } from '../entities/marketplace-canvas.entity'
import type { MarketplaceStorageService } from '../storage/marketplace-storage.service'
import type { UploadedFile } from './dto/canvas.dto'
import { MarketplaceCanvasService } from './marketplace-canvas.service'

function validWorkflowZip(): Buffer {
  const payload = {
    app: 'infinite-canvas',
    version: 3,
    exportedAt: '2026-11-27T08:00:00.000Z',
    projects: [
      {
        project: {
          id: 'p1',
          title: '样板流程',
          nodes: [{ id: 'n1', type: 'text', title: '提示词', position: { x: 0, y: 0 }, width: 200, height: 100, metadata: { prompt: '测试提示词' } }],
          connections: [],
        },
        files: [],
      },
    ],
  }
  return Buffer.from(zipSync({ 'projects.json': strToU8(JSON.stringify(payload)) }, { level: 0 }))
}

function createMocks() {
  const repo = {
    create: jest.fn((data: unknown) => data),
    save: jest.fn(async (data: Record<string, unknown>) => ({ id: 'c-1', ...data })),
    findOne: jest.fn(),
    softDelete: jest.fn(),
    increment: jest.fn(),
    createQueryBuilder: jest.fn(),
  } as unknown as Repository<MarketplaceCanvasEntity>
  const appRepo = {
    findOneBy: jest.fn().mockResolvedValue({ id: 'app-nova', appKey: 'nova-key' }),
  } as unknown as Repository<AppEntity>
  const storage: MarketplaceStorageService = {
    put: jest.fn().mockResolvedValue(undefined),
    getStream: jest.fn(),
    delete: jest.fn().mockResolvedValue(undefined),
    exists: jest.fn().mockResolvedValue(true),
  }
  return { repo, appRepo, storage }
}

describe('MarketplaceCanvasService', () => {
  beforeEach(() => {
    process.env.NOVA_APP_KEY = 'nova-key'
  })

  it('sanitizes and stores canvas ZIP on create, extracting projectCount and nodeCount', async () => {
    const { repo, appRepo, storage } = createMocks()
    const service = new MarketplaceCanvasService(repo, appRepo, storage)

    const created = await service.create(
      { title: '软装工作流', category: '室内方案', status: 'published' },
      { buffer: validWorkflowZip(), originalname: 'demo.zip', mimetype: 'application/zip' } as UploadedFile,
      undefined,
    )

    expect(storage.put).toHaveBeenCalledTimes(1)
    expect(created.projectCount).toBe(1)
    expect(created.nodeCount).toBe(1)
    expect(created.zipStorageKey).toMatch(/^canvases\/[0-9a-f-]+\.zip$/)
    expect(created.zipSha256).toMatch(/^[0-9a-f]{64}$/)
  })

  it('rejects invalid ZIP on create without touching storage', async () => {
    const { repo, appRepo, storage } = createMocks()
    const service = new MarketplaceCanvasService(repo, appRepo, storage)

    await expect(
      service.create(
        { title: '坏包' },
        { buffer: Buffer.from('not-a-zip'), originalname: 'bad.zip', mimetype: 'application/zip' } as UploadedFile,
        undefined,
      ),
    ).rejects.toThrow(BadRequestException)
    expect(storage.put).not.toHaveBeenCalled()
  })

  it('keeps old zip intact when replacement ZIP fails validation, and deletes old zip only after replacement succeeds', async () => {
    const { repo, appRepo, storage } = createMocks()
    const existing = {
      id: 'c-1',
      appId: 'app-nova',
      title: '旧流程',
      zipStorageKey: 'canvases/11111111-1111-4111-8111-111111111111.zip',
      zipFileName: 'old.zip',
      zipFileSize: '100',
      zipSha256: 'a'.repeat(64),
      coverStorageKey: null,
      projectCount: 1,
      nodeCount: 1,
      status: 'published',
    } as unknown as MarketplaceCanvasEntity
    ;(repo.findOne as jest.Mock).mockResolvedValue(existing)

    const service = new MarketplaceCanvasService(repo, appRepo, storage)

    // Invalid replacement -> old file untouched
    await expect(
      service.update(
        'c-1',
        { title: '新标题' },
        { buffer: Buffer.from('corrupt'), originalname: 'bad.zip', mimetype: 'application/zip' } as UploadedFile,
        undefined,
      ),
    ).rejects.toThrow(BadRequestException)
    expect(storage.put).not.toHaveBeenCalled()
    expect(storage.delete).not.toHaveBeenCalled()

    // Valid replacement -> new file written, old file deleted after save
    await service.update(
      'c-1',
      { title: '新流程' },
      { buffer: validWorkflowZip(), originalname: 'new.zip', mimetype: 'application/zip' } as UploadedFile,
      undefined,
    )
    expect(storage.put).toHaveBeenCalledTimes(1)
    expect(storage.delete).toHaveBeenCalledWith('canvases/11111111-1111-4111-8111-111111111111.zip')
  })

  it('rejects downloading non-published canvas with NotFoundException', async () => {
    const { repo, appRepo, storage } = createMocks()
    ;(repo.findOne as jest.Mock).mockResolvedValue(null)
    const service = new MarketplaceCanvasService(repo, appRepo, storage)

    await expect(service.downloadPublishedZip('app-nova', 'c-draft')).rejects.toThrow(NotFoundException)
    expect(repo.increment).not.toHaveBeenCalled()
  })

  it('rejects spoofed cover MIME without valid image magic bytes', async () => {
    const { repo, appRepo, storage } = createMocks()
    const service = new MarketplaceCanvasService(repo, appRepo, storage)

    await expect(
      service.create(
        { title: '假封面' },
        { buffer: validWorkflowZip(), originalname: 'demo.zip', mimetype: 'application/zip' } as UploadedFile,
        { buffer: Buffer.from('<script>alert(1)</script>'), originalname: 'fake.png', mimetype: 'image/png' } as UploadedFile,
      ),
    ).rejects.toThrow(BadRequestException)
    expect(storage.put).not.toHaveBeenCalled()
  })

  it('does not delete newly committed zip if deleting old zip fails after DB save', async () => {
    const { repo, appRepo, storage } = createMocks()
    const existing = {
      id: 'c-1',
      appId: 'app-nova',
      title: '旧流程',
      zipStorageKey: 'canvases/11111111-1111-4111-8111-111111111111.zip',
      zipFileName: 'old.zip',
      zipFileSize: '100',
      zipSha256: 'a'.repeat(64),
      coverStorageKey: null,
      projectCount: 1,
      nodeCount: 1,
      status: 'published',
    } as unknown as MarketplaceCanvasEntity
    ;(repo.findOne as jest.Mock).mockResolvedValue(existing)
    ;(storage.delete as jest.Mock).mockRejectedValueOnce(new Error('EACCES'))

    const service = new MarketplaceCanvasService(repo, appRepo, storage)
    const saved = await service.update(
      'c-1',
      { title: '新流程' },
      { buffer: validWorkflowZip(), originalname: 'new.zip', mimetype: 'application/zip' } as UploadedFile,
      undefined,
    )

    expect(saved.zipStorageKey).not.toBe('canvases/11111111-1111-4111-8111-111111111111.zip')
    expect(storage.delete).toHaveBeenCalledTimes(1)
    expect(storage.delete).toHaveBeenCalledWith('canvases/11111111-1111-4111-8111-111111111111.zip')
  })
})
