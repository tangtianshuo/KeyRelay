import type { Readable } from 'node:stream'

export const MARKETPLACE_STORAGE_SERVICE = 'marketplace:storage-service'

export interface MarketplaceStorageService {
  put(storageKey: string, content: Buffer): Promise<void>
  getStream(storageKey: string): Readable
  delete(storageKey: string): Promise<void>
  exists(storageKey: string): Promise<boolean>
}
