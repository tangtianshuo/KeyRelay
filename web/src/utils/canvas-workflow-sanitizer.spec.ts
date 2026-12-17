import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'

import { sanitizeCanvasZipFile } from './canvas-workflow-sanitizer'

describe('sanitizeCanvasZipFile', () => {
  it('strips DXF and image binary entries and entity metadata while keeping workflow nodes and prompts', async () => {
    const rawExport = {
      app: 'infinite-canvas',
      version: 3,
      exportedAt: '2026-11-27T08:00:00.000Z',
      projects: [
        {
          project: {
            id: 'p1',
            title: '方案流程',
            chatSessions: [{ id: 'c1', messages: [] }],
            activeChatId: 'c1',
            nodes: [
              {
                id: 'n1',
                type: 'text',
                title: '需求提示词',
                position: { x: 0, y: 0 },
                width: 240,
                height: 160,
                metadata: { prompt: '现代简约', content: '保留文本节点正文', status: 'success' },
              },
              {
                id: 'n2',
                type: 'image',
                title: '效果图',
                position: { x: 300, y: 0 },
                width: 300,
                height: 240,
                metadata: {
                  prompt: '北欧客厅写实效果图',
                  model: 'MiniMax-H3-Image',
                  storageKey: 'image:1',
                  content: 'data:image/png;base64,AAA',
                  images: [{ id: 'i1', content: 'data:image/png;base64,AAA', storageKey: 'image:1' }],
                  status: 'success',
                },
              },
              {
                id: 'n3',
                type: 'cad:document',
                title: '平面图',
                position: { x: 600, y: 0 },
                width: 320,
                height: 240,
                metadata: {
                  prompt: '优化客厅软装布局',
                  cad: { storageKey: 'media:dxf1', preview: { storageKey: 'image:p1' } },
                  status: 'success',
                },
              },
            ],
            connections: [{ id: 'e1', fromNodeId: 'n1', toNodeId: 'n2' }],
          },
          files: [
            { storageKey: 'image:1', path: 'projects/p1/files/img.png', mimeType: 'image/png', bytes: 4 },
            { storageKey: 'media:dxf1', path: 'projects/p1/files/plan.dxf', mimeType: 'application/dxf', bytes: 10 },
          ],
        },
      ],
    }

    const zipBytes = zipSync({
      'projects.json': strToU8(JSON.stringify(rawExport)),
      'projects/p1/files/img.png': new Uint8Array([1, 2, 3, 4]),
      'projects/p1/files/plan.dxf': strToU8('0\nEOF'),
    }, { level: 0 })

    const inputFile = new File([zipBytes], 'full-export.zip', { type: 'application/zip' })
    const result = await sanitizeCanvasZipFile(inputFile)

    expect(result.projectCount).toBe(1)
    expect(result.nodeCount).toBe(3)
    expect(result.strippedFileCount).toBe(2)

    const outEntries = unzipSync(new Uint8Array(await result.file.arrayBuffer()))
    expect(Object.keys(outEntries)).toEqual(['projects.json'])
    const parsed = JSON.parse(strFromU8(outEntries['projects.json']))
    expect(parsed.projects[0].files).toEqual([])
    expect(parsed.projects[0].project.chatSessions).toEqual([])
    expect(parsed.projects[0].project.nodes[0].metadata.content).toBe('保留文本节点正文')
    expect(parsed.projects[0].project.nodes[1].metadata.prompt).toBe('北欧客厅写实效果图')
    expect(parsed.projects[0].project.nodes[1].metadata.storageKey).toBeUndefined()
    expect(parsed.projects[0].project.nodes[1].metadata.content).toBeUndefined()
    expect(parsed.projects[0].project.nodes[2].metadata.prompt).toBe('优化客厅软装布局')
    expect(parsed.projects[0].project.nodes[2].metadata.cad).toBeUndefined()
  })
})
