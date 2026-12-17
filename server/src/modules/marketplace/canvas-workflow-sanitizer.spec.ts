import { BadRequestException } from '@nestjs/common'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'

import { sanitizeCanvasWorkflowZip } from './canvas-workflow-sanitizer'

function makeZip(entries: Record<string, Uint8Array | string>): Buffer {
  const input: Record<string, Uint8Array> = {}
  for (const [name, value] of Object.entries(entries)) {
    input[name] = typeof value === 'string' ? strToU8(value) : value
  }
  return Buffer.from(zipSync(input, { level: 0 }))
}

describe('sanitizeCanvasWorkflowZip', () => {
  it('strips binary files, cad assets, generated images, data URLs and chatSessions while preserving nodes, connections and prompts', () => {
    const rawExport = {
      app: 'infinite-canvas',
      version: 3,
      exportedAt: '2026-11-27T08:00:00.000Z',
      projects: [
        {
          project: {
            id: 'proj-1',
            title: '现代原木风全案流程',
            createdAt: '2026-11-27T07:00:00.000Z',
            updatedAt: '2026-11-27T08:00:00.000Z',
            backgroundMode: 'lines',
            showImageInfo: false,
            viewport: { x: 10, y: 20, k: 1 },
            activeChatId: 'chat-1',
            chatSessions: [
              { id: 'chat-1', title: '私密对话', messages: [{ id: 'm1', role: 'user', text: 'secret' }] },
            ],
            nodes: [
              {
                id: 'n-text',
                type: 'text',
                title: '设计说明提示词',
                position: { x: 0, y: 0 },
                width: 300,
                height: 200,
                metadata: {
                  prompt: '生成现代原木风客厅设计说明',
                  composerContent: '现代原木风客厅',
                  content: '这是一个保留的文本节点提示词正文',
                  model: 'MiniMax-M3.1-Flash',
                  status: 'success',
                  errorDetails: 'old error',
                },
              },
              {
                id: 'n-img',
                type: 'image',
                title: '客厅效果图节点',
                position: { x: 400, y: 0 },
                width: 360,
                height: 280,
                metadata: {
                  prompt: '北欧现代原木风客厅，自然采光，写实渲染',
                  model: 'MiniMax-H3-Image',
                  size: '1024x1024',
                  quality: 'high',
                  generationMode: 'image',
                  generationType: 'edit',
                  status: 'success',
                  storageKey: 'image:abc123',
                  content: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==',
                  mimeType: 'image/png',
                  bytes: 123456,
                  naturalWidth: 1024,
                  naturalHeight: 1024,
                  primaryImageId: 'img-1',
                  images: [
                    { id: 'img-1', status: 'success', content: 'data:image/png;base64,AAAA', storageKey: 'image:abc123', naturalWidth: 1024, naturalHeight: 1024, bytes: 123456, mimeType: 'image/png' },
                  ],
                  references: ['data:image/jpeg;base64,BBBB', 'ref-keep-id'],
                },
              },
              {
                id: 'n-cad',
                type: 'cad:document',
                title: 'CAD 软装改造节点',
                position: { x: 800, y: 0 },
                width: 400,
                height: 300,
                metadata: {
                  prompt: '在客厅区域布置 L 型布艺沙发与原木茶几',
                  model: 'MiniMax-M3.1-Flash',
                  status: 'success',
                  storageKey: 'media:dxf-1',
                  lastOutput: { ok: true },
                  lastRun: { startedAt: 123 },
                  cad: {
                    storageKey: 'media:dxf-1',
                    revision: 'rev-1',
                    units: 4,
                    entityCount: 673,
                    preview: { storageKey: 'image:cad-preview' },
                    sourceFile: { storageKey: 'media:src-dxf', fileName: 'floor.dxf' },
                  },
                },
              },
            ],
            connections: [
              { id: 'c-1', fromNodeId: 'n-text', toNodeId: 'n-img' },
              { id: 'c-2', fromNodeId: 'n-img', toNodeId: 'n-cad' },
            ],
          },
          files: [
            { storageKey: 'image:abc123', path: 'projects/proj-1/files/image_abc123.png', mimeType: 'image/png', bytes: 10 },
            { storageKey: 'media:dxf-1', path: 'projects/proj-1/files/media_dxf-1.dxf', mimeType: 'application/dxf', bytes: 20 },
          ],
        },
      ],
    }

    const inputZip = makeZip({
      'projects.json': JSON.stringify(rawExport),
      'projects/proj-1/files/image_abc123.png': new Uint8Array([1, 2, 3, 4]),
      'projects/proj-1/files/media_dxf-1.dxf': '0\nSECTION\n2\nHEADER\n0\nEOF',
    })

    const result = sanitizeCanvasWorkflowZip(inputZip)

    expect(result.projectCount).toBe(1)
    expect(result.nodeCount).toBe(3)
    expect(result.fileSize).toBe(result.zipBuffer.length)
    expect(result.sha256).toMatch(/^[0-9a-f]{64}$/)

    const outEntries = unzipSync(new Uint8Array(result.zipBuffer))
    expect(Object.keys(outEntries)).toEqual(['projects.json'])

    const parsed = JSON.parse(strFromU8(outEntries['projects.json']))
    expect(parsed.projects).toHaveLength(1)
    expect(parsed.projects[0].files).toEqual([])

    const project = parsed.projects[0].project
    expect(project.chatSessions).toEqual([])
    expect(project.activeChatId).toBeNull()
    expect(project.connections).toHaveLength(2)

    const [textNode, imgNode, cadNode] = project.nodes
    expect(textNode.metadata.prompt).toBe('生成现代原木风客厅设计说明')
    expect(textNode.metadata.content).toBe('这是一个保留的文本节点提示词正文')
    expect(textNode.metadata.status).toBe('idle')
    expect(textNode.metadata.errorDetails).toBeUndefined()

    expect(imgNode.metadata.prompt).toBe('北欧现代原木风客厅，自然采光，写实渲染')
    expect(imgNode.metadata.model).toBe('MiniMax-H3-Image')
    expect(imgNode.metadata.size).toBe('1024x1024')
    expect(imgNode.metadata.status).toBe('idle')
    expect(imgNode.metadata.storageKey).toBeUndefined()
    expect(imgNode.metadata.content).toBeUndefined()
    expect(imgNode.metadata.images).toBeUndefined()
    expect(imgNode.metadata.primaryImageId).toBeUndefined()
    expect(imgNode.metadata.references).toEqual(['ref-keep-id'])

    expect(cadNode.metadata.prompt).toBe('在客厅区域布置 L 型布艺沙发与原木茶几')
    expect(cadNode.metadata.model).toBe('MiniMax-M3.1-Flash')
    expect(cadNode.metadata.status).toBe('idle')
    expect(cadNode.metadata.cad).toBeUndefined()
    expect(cadNode.metadata.storageKey).toBeUndefined()
    expect(cadNode.metadata.lastOutput).toBeUndefined()
    expect(cadNode.metadata.lastRun).toBeUndefined()
  })

  it('scrubs image:/media: references, nested storageKey/data URLs, and unknown project fields', () => {
    const rawExport = {
      app: 'infinite-canvas',
      version: 3,
      projects: [
        {
          project: {
            id: 'p2',
            title: '嵌套清洗测试',
            secretPrivateField: 'should-not-survive',
            nodes: [
              {
                id: 'n1',
                type: 'image',
                title: '图生图',
                position: { x: 0, y: 0 },
                width: 300,
                height: 200,
                metadata: {
                  prompt: '保留提示词',
                  references: ['image:abc', 'media:xyz', 'data:image/png;base64,AAA', 'node-ref-1'],
                  nestedPlugin: {
                    label: 'keep-me',
                    storageKey: 'media:nested',
                    previewDataUrl: 'data:image/jpeg;base64,BBB',
                  },
                },
              },
            ],
            connections: [],
          },
          files: [],
        },
      ],
    }

    const result = sanitizeCanvasWorkflowZip(makeZip({ 'projects.json': JSON.stringify(rawExport) }))
    const outEntries = unzipSync(new Uint8Array(result.zipBuffer))
    const parsed = JSON.parse(strFromU8(outEntries['projects.json']))
    const proj = parsed.projects[0].project
    expect(proj.secretPrivateField).toBeUndefined()
    const meta = proj.nodes[0].metadata
    expect(meta.references).toEqual(['node-ref-1'])
    expect(meta.nestedPlugin).toEqual({ label: 'keep-me' })
  })

  it('rejects invalid zip, missing projects.json, malformed JSON, and empty projects array', () => {
    expect(() => sanitizeCanvasWorkflowZip(Buffer.from('not-a-zip'))).toThrow(BadRequestException)
    expect(() => sanitizeCanvasWorkflowZip(makeZip({ 'readme.txt': 'hello' }))).toThrow(BadRequestException)
    expect(() => sanitizeCanvasWorkflowZip(makeZip({ 'projects.json': '{bad json' }))).toThrow(BadRequestException)
    expect(() => sanitizeCanvasWorkflowZip(makeZip({ 'projects.json': JSON.stringify({ app: 'infinite-canvas', version: 3, projects: [] }) }))).toThrow(BadRequestException)
  })
})
