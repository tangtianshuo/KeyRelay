import { access, writeFile } from 'node:fs/promises'
import path from 'node:path'

import { NovaDwgService } from './nova-dwg.service'

describe('NovaDwgService', () => {
  it('converts DWG buffer to DXF via dwg2dxf, collects warnings, and cleans temp dir', async () => {
    let seenWorkDir = ''
    const service = new NovaDwgService({
      resolveBinary: async (name) => `/usr/local/bin/${name}`,
      runTool: async (bin, args) => {
        expect(bin).toBe('/usr/local/bin/dwg2dxf')
        const outIdx = args.indexOf('-o')
        const outPath = args[outIdx + 1]
        seenWorkDir = path.dirname(outPath)
        await writeFile(outPath, '0\nSECTION\n2\nENTITIES\n0\nENDSEC\n0\nEOF\n', 'utf8')
        return {
          stdout: 'Warning: minor handle mismatch\nWarning: minor handle mismatch\n',
          stderr: 'Warning: unsupported proxy entity\n',
        }
      },
    })

    const res = await service.importDwg(Buffer.from('AC1032-fake-dwg'))
    expect(res.ok).toBe(true)
    expect(Buffer.from(res.dxfBase64!, 'base64').toString('utf8')).toContain('ENTITIES')
    expect(res.warnings).toEqual([
      'Warning: minor handle mismatch',
      'Warning: unsupported proxy entity',
    ])
    await expect(access(seenWorkDir)).rejects.toThrow()
  })

  it('rejects empty DWG buffer without invoking converter', async () => {
    const runTool = jest.fn()
    const service = new NovaDwgService({
      resolveBinary: async () => '/usr/local/bin/dwg2dxf',
      runTool,
    })
    const res = await service.importDwg(Buffer.alloc(0))
    expect(res.ok).toBe(false)
    expect(res.message).toContain('为空')
    expect(runTool).not.toHaveBeenCalled()
  })

  it('exports DXF to DWG and verifies entity counts via dwgread', async () => {
    const dxf = '0\nSECTION\n2\nENTITIES\n0\nDIMENSION\n0\nENDSEC\n0\nEOF\n'
    const service = new NovaDwgService({
      resolveBinary: async (name) => `/usr/local/bin/${name}`,
      runTool: async (bin, args) => {
        const outPath = args[args.indexOf('-o') + 1]
        if (bin.endsWith('dwgwrite')) {
          await writeFile(outPath, Buffer.from('AC1032-dwg-bytes'))
        }
        else if (bin.endsWith('dwgread')) {
          await writeFile(outPath, dxf, 'utf8')
        }
        return { stdout: '', stderr: '' }
      },
    })

    const res = await service.exportDwg(dxf)
    expect(res.ok).toBe(true)
    expect(Buffer.from(res.base64!, 'base64').toString('utf8')).toBe('AC1032-dwg-bytes')
  })

  it('cancels DWG export when dwgread detects lost DIMENSION entities', async () => {
    const dxf = '0\nSECTION\n2\nENTITIES\n0\nDIMENSION\n0\nDIMENSION\n0\nENDSEC\n0\nEOF\n'
    const service = new NovaDwgService({
      resolveBinary: async (name) => `/usr/local/bin/${name}`,
      runTool: async (bin, args) => {
        const outPath = args[args.indexOf('-o') + 1]
        if (bin.endsWith('dwgwrite')) {
          await writeFile(outPath, Buffer.from('AC1032-dwg-bytes'))
        }
        else if (bin.endsWith('dwgread')) {
          await writeFile(outPath, '0\nSECTION\n2\nENTITIES\n0\nDIMENSION\n0\nENDSEC\n0\nEOF\n', 'utf8')
        }
        return { stdout: '', stderr: '' }
      },
    })

    const res = await service.exportDwg(dxf)
    expect(res.ok).toBe(false)
    expect(res.message).toContain('DIMENSION 2→1')
  })

  it('enforces max concurrency limit and cleans up temp dir on tool failure', async () => {
    let seenWorkDir = ''
    let releaseFirst!: () => void
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve
    })

    const service = new NovaDwgService({
      maxConcurrency: 1,
      resolveBinary: async (name) => `/usr/local/bin/${name}`,
      runTool: async (_bin, args) => {
        seenWorkDir = path.dirname(args[args.indexOf('-o') + 1])
        await firstGate
        throw new Error('corrupt dwg')
      },
    })

    const first = service.importDwg(Buffer.from('AC1032-1'))
    await new Promise((r) => setTimeout(r, 15))
    const second = await service.importDwg(Buffer.from('AC1032-2'))
    expect(second.ok).toBe(false)
    expect(second.busy).toBe(true)

    releaseFirst()
    const firstRes = await first
    expect(firstRes.ok).toBe(false)
    expect(firstRes.message).toContain('corrupt dwg')
    await expect(access(seenWorkDir)).rejects.toThrow()
  })

  it('rejects partial/truncated output when dwg2dxf is killed by timeout or signal', async () => {
    const service = new NovaDwgService({
      resolveBinary: async (name) => `/usr/local/bin/${name}`,
      runTool: async (_bin, args) => {
        const outPath = args[args.indexOf('-o') + 1]
        await writeFile(outPath, '0\nSECTION\n2\nENTITIES\n0\nLINE\n', 'utf8') // truncated, no EOF
        const err = new Error('Command timed out') as Error & { killed?: boolean, signal?: string }
        err.killed = true
        err.signal = 'SIGTERM'
        throw err
      },
    })

    const res = await service.importDwg(Buffer.from('AC1032-huge'))
    expect(res.ok).toBe(false)
    expect(res.dxfBase64).toBeUndefined()
    expect(res.message).toContain('timed out')
  })
})
