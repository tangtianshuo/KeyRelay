import { BadRequestException, Injectable } from '@nestjs/common'
import { createReadStream } from 'node:fs'
import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import type { Readable } from 'node:stream'

import type { MarketplaceStorageService } from './marketplace-storage.service'

const ALLOWED_STORAGE_KEY_RE = /^(canvases\/[0-9a-f-]+\.zip|covers\/[0-9a-f-]+\.(png|jpg|jpeg|webp))$/i

@Injectable()
export class LocalMarketplaceStorageService implements MarketplaceStorageService {
  private readonly rootDir: string

  constructor(rootDir?: string) {
    this.rootDir = path.resolve(rootDir || process.env.MARKETPLACE_STORAGE_DIR || path.join(process.cwd(), 'data', 'marketplace'))
  }

  private resolveSafePath(storageKey: string): string {
    if (!storageKey || !ALLOWED_STORAGE_KEY_RE.test(storageKey)) {
      throw new BadRequestException('非法的存储路径标识')
    }
    const target = path.resolve(this.rootDir, storageKey)
    if (!target.startsWith(this.rootDir + path.sep)) {
      throw new BadRequestException('非法的存储路径')
    }
    return target
  }

  async put(storageKey: string, content: Buffer): Promise<void> {
    const target = this.resolveSafePath(storageKey)
    await fs.mkdir(path.dirname(target), { recursive: true })
    await fs.writeFile(target, content)
  }

  getStream(storageKey: string): Readable {
    const target = this.resolveSafePath(storageKey)
    return createReadStream(target)
  }

  async delete(storageKey: string): Promise<void> {
    const target = this.resolveSafePath(storageKey)
    try {
      await fs.unlink(target)
    } catch (error: unknown) {
      if ((error as NodeJS.ErrnoException)?.code !== 'ENOENT') throw error
    }
  }

  async exists(storageKey: string): Promise<boolean> {
    const target = this.resolveSafePath(storageKey)
    try {
      await fs.access(target)
      return true
    } catch {
      return false
    }
  }
}
