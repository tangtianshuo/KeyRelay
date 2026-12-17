import { BadRequestException } from '@nestjs/common'
import * as fs from 'node:fs/promises'
import * as os from 'node:os'
import * as path from 'node:path'

import { LocalMarketplaceStorageService } from './local-marketplace-storage.service'

describe('LocalMarketplaceStorageService', () => {
  let tmpDir: string
  let storage: LocalMarketplaceStorageService

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'apphub-mkt-'))
    storage = new LocalMarketplaceStorageService(tmpDir)
  })

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true })
  })

  it('put / exists / getStream / delete roundtrip works', async () => {
    const key = 'canvases/123e4567-e89b-12d3-a456-426614174000.zip'
    const payload = Buffer.from('workflow-zip-bytes')

    expect(await storage.exists(key)).toBe(false)
    await storage.put(key, payload)
    expect(await storage.exists(key)).toBe(true)

    const chunks: Buffer[] = []
    for await (const chunk of storage.getStream(key)) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
    }
    expect(Buffer.concat(chunks).toString('utf8')).toBe('workflow-zip-bytes')

    await storage.delete(key)
    expect(await storage.exists(key)).toBe(false)
    // idempotent delete
    await expect(storage.delete(key)).resolves.toBeUndefined()
  })

  it('rejects path traversal and disallowed storage keys', async () => {
    await expect(storage.put('../escape.zip', Buffer.from('x'))).rejects.toThrow(BadRequestException)
    await expect(storage.put('/etc/passwd', Buffer.from('x'))).rejects.toThrow(BadRequestException)
    await expect(storage.put('canvases/../../evil.zip', Buffer.from('x'))).rejects.toThrow(BadRequestException)
    await expect(storage.put('other/file.zip', Buffer.from('x'))).rejects.toThrow(BadRequestException)
    expect(() => storage.getStream('../escape.zip')).toThrow(BadRequestException)
  })
})
