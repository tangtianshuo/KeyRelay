import { describe, expect, it, vi } from 'vitest'

import { putObject } from './useOssUploader'

describe('useOssUploader putObject with R2 presigned URL', () => {
  it('uploads directly via HTTP PUT when uploadUrl / blockmapUploadUrl is provided', async () => {
    const mockFetch = vi.fn().mockResolvedValue({ ok: true, status: 200, statusText: 'OK' })
    vi.stubGlobal('fetch', mockFetch)
    try {
      const file = new File(['hello'], 'app.zip', { type: 'application/zip' })
      await putObject(
        {
          provider: 'r2',
          region: 'auto',
          bucket: 'nova',
          objectKey: 'packages/app.zip',
          blockmapObjectKey: 'packages/app.zip.blockmap',
          uploadUrl: 'https://r2.example.com/packages/app.zip?sig=1',
          blockmapUploadUrl: 'https://r2.example.com/packages/app.zip.blockmap?sig=2',
          accessKeyId: '',
          accessKeySecret: '',
          securityToken: '',
        },
        'packages/app.zip',
        file,
      )
      expect(mockFetch).toHaveBeenCalledWith(
        'https://r2.example.com/packages/app.zip?sig=1',
        expect.objectContaining({ method: 'PUT', body: file }),
      )

      const blockmap = new File(['bm'], 'app.zip.blockmap')
      await putObject(
        {
          provider: 'r2',
          region: 'auto',
          bucket: 'nova',
          objectKey: 'packages/app.zip',
          blockmapObjectKey: 'packages/app.zip.blockmap',
          uploadUrl: 'https://r2.example.com/packages/app.zip?sig=1',
          blockmapUploadUrl: 'https://r2.example.com/packages/app.zip.blockmap?sig=2',
          accessKeyId: '',
          accessKeySecret: '',
          securityToken: '',
        },
        'packages/app.zip.blockmap',
        blockmap,
      )
      expect(mockFetch).toHaveBeenLastCalledWith(
        'https://r2.example.com/packages/app.zip.blockmap?sig=2',
        expect.objectContaining({ method: 'PUT', body: blockmap }),
      )
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
