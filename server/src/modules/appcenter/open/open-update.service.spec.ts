import { OpenUpdateService } from './open-update.service'

describe('OpenUpdateService.checkVersion blockmap support', () => {
  function buildService(pkgOverrides: Record<string, unknown> = {}) {
    const app = { id: 'app-1', appKey: 'nova-key', status: 'enabled' }
    const pkg = {
      fileName: 'NOVA-Canvas-0.4.9-arm64.zip',
      fileSize: 185000000,
      sha256: 'a'.repeat(64),
      ossObjectKey: 'releases/0.4.9/NOVA-Canvas-0.4.9-arm64.zip',
      blockmapObjectKey: null,
      blockmapSha512: null,
      blockmapFileSize: null,
      ...pkgOverrides,
    }
    const appService = { findByAppKey: jest.fn(async () => app) }
    const versionService = {
      findUpdateCandidate: jest.fn(async () => ({
        version: { version: '0.4.9', title: 'v0.4.9', notes: '差分更新', forceUpdate: false },
        packages: [pkg],
      })),
    }
    const storageService = {
      signGetUrl: jest.fn((key: string) => `https://cdn.example.com/${key}?sig=1`),
    }
    return {
      service: new OpenUpdateService(appService as any, versionService as any, storageService as any),
      storageService,
    }
  }

  it('includes blockmapUrl, blockmapSha512, and blockmapFileSize when blockmapObjectKey is present', async () => {
    const { service, storageService } = buildService({
      blockmapObjectKey: 'releases/0.4.9/NOVA-Canvas-0.4.9-arm64.zip.blockmap',
      blockmapSha512: 'base64sha512==',
      blockmapFileSize: 123456,
    })

    const res = await service.checkVersion('nova-key', {
      platform: 'macos',
      arch: 'arm64',
      currentVersion: '0.4.8',
    })

    expect(res.hasUpdate).toBe(true)
    expect(res.package?.downloadUrl).toBe('https://cdn.example.com/releases/0.4.9/NOVA-Canvas-0.4.9-arm64.zip?sig=1')
    expect((res.package as any)?.blockmapUrl).toBe('https://cdn.example.com/releases/0.4.9/NOVA-Canvas-0.4.9-arm64.zip.blockmap?sig=1')
    expect((res.package as any)?.blockmapSha512).toBe('base64sha512==')
    expect((res.package as any)?.blockmapFileSize).toBe(123456)
    expect(storageService.signGetUrl).toHaveBeenCalledTimes(2)
  })

  it('omits blockmap fields when blockmapObjectKey is null', async () => {
    const { service, storageService } = buildService()

    const res = await service.checkVersion('nova-key', {
      platform: 'macos',
      arch: 'arm64',
      currentVersion: '0.4.8',
    })

    expect(res.hasUpdate).toBe(true)
    expect((res.package as any)?.blockmapUrl).toBeUndefined()
    expect((res.package as any)?.blockmapSha512).toBeUndefined()
    expect((res.package as any)?.blockmapFileSize).toBeUndefined()
    expect(storageService.signGetUrl).toHaveBeenCalledTimes(1)
  })
})
