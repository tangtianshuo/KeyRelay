import { R2StorageService } from './r2-storage.service'

describe('R2StorageService', () => {
  const service = new R2StorageService({
    accountId: 'acc123456',
    bucket: 'nova-releases',
    accessKeyId: 'AKIAEXAMPLE',
    secretAccessKey: 'SECRETEXAMPLEKEY',
  })

  it('reports configured and issues presigned PUT URLs for package + blockmap and icons', async () => {
    expect(service.isConfigured()).toBe(true)

    const pkgCred = await service.issueUploadCredential({
      objectKey: 'packages/nova/stable/0.4.1/NOVA Canvas-0.4.1.zip',
      blockmapObjectKey: 'packages/nova/stable/0.4.1/NOVA Canvas-0.4.1.zip.blockmap',
    })
    expect(pkgCred.provider).toBe('r2')
    expect(pkgCred.region).toBe('auto')
    expect(pkgCred.bucket).toBe('nova-releases')
    expect(pkgCred.uploadUrl).toContain('https://acc123456.r2.cloudflarestorage.com/nova-releases/packages/nova/stable/0.4.1/NOVA%20Canvas-0.4.1.zip?')
    expect(pkgCred.uploadUrl).toContain('X-Amz-Algorithm=AWS4-HMAC-SHA256')
    expect(pkgCred.uploadUrl).toContain('X-Amz-Signature=')
    expect(pkgCred.blockmapUploadUrl).toContain('NOVA%20Canvas-0.4.1.zip.blockmap?')

    const iconCred = await service.issueIconUploadCredential('icons/20261128/app.png')
    expect(iconCred.provider).toBe('r2')
    expect(iconCred.uploadUrl).toContain('/nova-releases/icons/20261128/app.png?')
  })

  it('signs synchronous GET URL with optional RFC 5987 Content-Disposition', () => {
    const plain = service.signGetUrl('packages/nova/stable/0.4.1/app.zip')
    expect(plain).toContain('https://acc123456.r2.cloudflarestorage.com/nova-releases/packages/nova/stable/0.4.1/app.zip?')
    expect(plain).toContain('X-Amz-Signature=')
    expect(plain).not.toContain('response-content-disposition')

    const withName = service.signGetUrl('packages/nova/stable/0.4.1/app.zip', 7200, 'NOVA 画布-0.4.1.zip')
    expect(withName).toContain('response-content-disposition=')
    expect(new URL(withName).searchParams.get('response-content-disposition')).toContain(encodeURIComponent('NOVA 画布-0.4.1.zip'))
  })

  it('uses publicBaseUrl when configured for downloads without filename override', () => {
    const pubService = new R2StorageService({
      accountId: 'acc123456',
      bucket: 'nova-releases',
      accessKeyId: 'AKIAEXAMPLE',
      secretAccessKey: 'SECRETEXAMPLEKEY',
      publicBaseUrl: 'https://dl.novaintelligent.cn/',
    })
    expect(pubService.signGetUrl('packages/nova/stable/0.4.1/NOVA Canvas.zip'))
      .toBe('https://dl.novaintelligent.cn/packages/nova/stable/0.4.1/NOVA%20Canvas.zip')
  })

  it('headObject returns contentLength on 200 and null on 404, deleteObject is idempotent on 404', async () => {
    const origFetch = global.fetch
    const mockFetch = jest.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, headers: new Headers({ 'content-length': '1234567' }) })
      .mockResolvedValueOnce({ ok: false, status: 404, headers: new Headers() })
      .mockResolvedValueOnce({ ok: false, status: 404, headers: new Headers() })
    global.fetch = mockFetch as unknown as typeof fetch

    try {
      expect(await service.headObject('packages/a.zip')).toEqual({ contentLength: 1234567 })
      expect(await service.headObject('packages/missing.zip')).toBeNull()
      await expect(service.deleteObject('packages/missing.zip')).resolves.toBeUndefined()
      expect(mockFetch).toHaveBeenCalledTimes(3)
    } finally {
      global.fetch = origFetch
    }
  })
})
