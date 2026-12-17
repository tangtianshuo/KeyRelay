import { Injectable, Optional } from '@nestjs/common'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

export type DwgBinaryName = 'dwg2dxf' | 'dwgwrite' | 'dwgread'

export interface DwgToolResult {
  stdout: string
  stderr: string
}

export interface DwgImportResult {
  ok: boolean
  dxfBase64?: string
  warnings?: string[]
  message?: string
  busy?: boolean
}

export interface DwgExportResult {
  ok: boolean
  base64?: string
  message?: string
  busy?: boolean
}

export interface NovaDwgServiceOptions {
  maxConcurrency?: number
  timeoutMs?: number
  resolveBinary?: (name: DwgBinaryName) => Promise<string>
  runTool?: (bin: string, args: string[], timeoutMs: number) => Promise<DwgToolResult>
}

function defaultRunTool(command: string, args: string[], timeout: number): Promise<DwgToolResult> {
  return new Promise((resolve, reject) => {
    execFile(command, args, { timeout, maxBuffer: 32 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) {
        const execErr = error as NodeJS.ErrnoException & { killed?: boolean, signal?: NodeJS.Signals | null }
        const err = new Error(String(stderr || stdout || error.message).trim().split('\n').slice(-3).join(' ')) as Error & {
          stdout?: string
          stderr?: string
          killed?: boolean
          signal?: NodeJS.Signals | null
          code?: string | number | null
        }
        err.stdout = String(stdout || '')
        err.stderr = String(stderr || '')
        err.killed = Boolean(execErr.killed)
        err.signal = execErr.signal ?? null
        err.code = execErr.code ?? null
        reject(err)
      }
      else {
        resolve({ stdout: String(stdout || ''), stderr: String(stderr || '') })
      }
    })
  })
}

async function defaultResolveBinary(name: DwgBinaryName): Promise<string> {
  const envKey = name === 'dwg2dxf'
    ? 'NOVA_DWG2DXF'
    : name === 'dwgwrite'
      ? 'NOVA_DWGWRITE'
      : 'NOVA_DWGREAD'
  const candidates = [
    process.env[envKey],
    `/usr/local/bin/${name}`,
    `/usr/bin/${name}`,
    `/opt/homebrew/bin/${name}`,
  ].filter((item): item is string => Boolean(item))

  for (const candidate of candidates) {
    try {
      const info = await stat(candidate)
      if (info.isFile()) return candidate
    }
    catch { /* try next candidate */ }
  }
  return ''
}

function collectWarnings(text: string): string[] {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^Warning:/i.test(line))
  return [...new Set(lines)].slice(0, 20)
}

@Injectable()
export class NovaDwgService {
  private readonly maxConcurrency: number
  private readonly timeoutMs: number
  private readonly resolveBinary: (name: DwgBinaryName) => Promise<string>
  private readonly runTool: (bin: string, args: string[], timeoutMs: number) => Promise<DwgToolResult>
  private activeCount = 0

  constructor(@Optional() options?: NovaDwgServiceOptions) {
    const envMax = Number.parseInt(process.env.NOVA_DWG_MAX_CONCURRENCY ?? '', 10)
    const envTimeout = Number.parseInt(process.env.NOVA_DWG_TIMEOUT_MS ?? '', 10)
    this.maxConcurrency = options?.maxConcurrency ?? (Number.isFinite(envMax) && envMax > 0 ? envMax : 2)
    this.timeoutMs = options?.timeoutMs ?? (Number.isFinite(envTimeout) && envTimeout > 0 ? envTimeout : 120_000)
    this.resolveBinary = options?.resolveBinary ?? defaultResolveBinary
    this.runTool = options?.runTool ?? defaultRunTool
  }

  async importDwg(dwgBytes: Buffer): Promise<DwgImportResult> {
    if (!dwgBytes?.length) {
      return { ok: false, message: 'DWG 文件为空，无法导入。' }
    }
    const bin = await this.resolveBinary('dwg2dxf')
    if (!bin) {
      return { ok: false, message: '服务端未安装 DWG 转换器（dwg2dxf），请联系管理员或先另存为 DXF 后导入。' }
    }
    if (this.activeCount >= this.maxConcurrency) {
      return { ok: false, busy: true, message: '当前 DWG 转换任务繁忙，请稍后重试。' }
    }

    this.activeCount += 1
    let work = ''
    try {
      work = await mkdtemp(path.join(tmpdir(), 'nova-dwg-in-'))
      const input = path.join(work, 'input.dwg')
      const output = path.join(work, 'output.dxf')
      await writeFile(input, dwgBytes)
      let logs = ''
      let runError: (Error & { stdout?: string, stderr?: string, killed?: boolean, signal?: string | null, code?: string | number | null }) | undefined
      try {
        const { stdout, stderr } = await this.runTool(bin, ['-y', '-o', output, input], this.timeoutMs)
        logs = `${stdout}\n${stderr}`
      }
      catch (error) {
        runError = error as Error & { stdout?: string, stderr?: string, killed?: boolean, signal?: string | null, code?: string | number | null }
        logs = `${runError?.stdout || ''}\n${runError?.stderr || ''}`
      }
      // 进程因超时或致命信号被杀时，绝不返回截断的半成品 DXF
      if (runError && (runError.killed || runError.signal || runError.code === 'ETIMEDOUT')) {
        return { ok: false, message: `DWG 转换中断：${runError.message || '转换超时'}` }
      }
      let dxfBytes: Buffer | undefined
      try {
        dxfBytes = await readFile(output)
      }
      catch { /* checked below */ }
      const hasValidEof = dxfBytes ? /(?:^|\r?\n)EOF(?:\r?\n|$)/.test(dxfBytes.subarray(Math.max(0, dxfBytes.length - 128)).toString('latin1')) : false
      if (!dxfBytes || !dxfBytes.length || (runError && !hasValidEof)) {
        const reason = runError instanceof Error ? runError.message : '未生成有效 DXF 输出'
        return { ok: false, message: `DWG 转换失败：${reason}` }
      }
      return {
        ok: true,
        dxfBase64: dxfBytes.toString('base64'),
        warnings: collectWarnings(logs),
      }
    }
    catch (error) {
      return { ok: false, message: `DWG 转换失败：${error instanceof Error ? error.message : String(error)}` }
    }
    finally {
      this.activeCount -= 1
      if (work) await rm(work, { recursive: true, force: true }).catch(() => {})
    }
  }

  async exportDwg(dxf: string): Promise<DwgExportResult> {
    if (!dxf || !dxf.trim()) {
      return { ok: false, message: 'DXF 内容为空，无法导出 DWG。' }
    }
    const [tool, reader] = await Promise.all([
      this.resolveBinary('dwgwrite'),
      this.resolveBinary('dwgread'),
    ])
    if (!tool) {
      return { ok: false, message: '服务端未配置 DWG 转换器（dwgwrite），请使用导出 DXF。' }
    }
    if (!reader) {
      return { ok: false, message: '服务端缺少 dwgread 校验工具，无法确认 DWG 未丢失实体，已取消导出。' }
    }
    if (this.activeCount >= this.maxConcurrency) {
      return { ok: false, busy: true, message: '当前 DWG 转换任务繁忙，请稍后重试。' }
    }

    this.activeCount += 1
    let work = ''
    try {
      work = await mkdtemp(path.join(tmpdir(), 'nova-dwg-out-'))
      const input = path.join(work, 'drawing.dxf')
      const output = path.join(work, 'drawing.dwg')
      const readback = path.join(work, 'readback.dxf')
      await writeFile(input, dxf, 'utf8')
      await this.runTool(tool, ['-y', '--as', 'r2000', '-o', output, input], this.timeoutMs)
      await this.runTool(reader, ['-O', 'DXF', '-o', readback, output], this.timeoutMs)
      const [source, result] = await Promise.all([readFile(input, 'utf8'), readFile(readback, 'utf8')])
      const count = (text: string, type: string) =>
        (text.match(new RegExp(`(^|\\r?\\n)${type}\\r?\\n`, 'g')) || []).length
      const lost = ['DIMENSION', 'ARC_DIMENSION', 'LEADER', 'MULTILEADER']
        .map((type) => [type, count(source, type), count(result, type)] as const)
        .filter(([, before, after]) => after < before)
      if (lost.length) {
        return {
          ok: false,
          message: `DWG 转换会丢失实体：${lost.map(([type, before, after]) => `${type} ${before}→${after}`).join('，')}。已取消导出，请使用 DXF。`,
        }
      }
      return { ok: true, base64: (await readFile(output)).toString('base64') }
    }
    catch (error) {
      return { ok: false, message: `DWG 转换失败：${error instanceof Error ? error.message : String(error)}` }
    }
    finally {
      this.activeCount -= 1
      if (work) await rm(work, { recursive: true, force: true }).catch(() => {})
    }
  }
}
