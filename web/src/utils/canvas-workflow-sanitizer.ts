import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'

export interface SanitizedCanvasFileResult {
  file: File
  projectCount: number
  nodeCount: number
  strippedFileCount: number
}

const MAX_PROJECTS_JSON_UNCOMPRESSED_BYTES = 20 * 1024 * 1024

const ENTITY_METADATA_KEYS = new Set([
  'storageKey',
  'images',
  'primaryImageId',
  'cad',
  'mimeType',
  'bytes',
  'naturalWidth',
  'naturalHeight',
  'durationMs',
  'videoTaskId',
  'videoTaskProvider',
  'lastOutput',
  'lastRun',
  'errorDetails',
])

const STORAGE_REF_PREFIX_RE = /^(?:image|media):/i

function isDataUrl(value: unknown): boolean {
  return typeof value === 'string' && /^data:/i.test(value.trim())
}

function scrubNestedValue(value: unknown): unknown {
  if (isDataUrl(value)) return undefined
  if (Array.isArray(value)) {
    return value.map(scrubNestedValue).filter(item => item !== undefined)
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (ENTITY_METADATA_KEYS.has(k) || k === 'dataUrl' || k === 'previewDataUrl') continue
      if (typeof v === 'string' && (isDataUrl(v) || STORAGE_REF_PREFIX_RE.test(v.trim()))) continue
      const cleaned = scrubNestedValue(v)
      if (cleaned !== undefined) out[k] = cleaned
    }
    return out
  }
  return value
}

function sanitizeNodeMetadata(nodeType: string, rawMetadata: unknown): Record<string, unknown> | undefined {
  if (!rawMetadata || typeof rawMetadata !== 'object' || Array.isArray(rawMetadata)) {
    return undefined
  }
  const next: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(rawMetadata as Record<string, unknown>)) {
    if (ENTITY_METADATA_KEYS.has(key)) continue
    if (key === 'content') {
      if (nodeType === 'text' && typeof value === 'string' && !isDataUrl(value)) {
        next.content = value
      }
      continue
    }
    if (key === 'references' && Array.isArray(value)) {
      const filtered = value.filter(
        item => typeof item === 'string' && !isDataUrl(item) && !STORAGE_REF_PREFIX_RE.test(item.trim()),
      )
      if (filtered.length > 0) next.references = filtered
      continue
    }
    if (key === 'status') {
      next.status = 'idle'
      continue
    }
    if (isDataUrl(value)) continue
    const cleaned = scrubNestedValue(value)
    if (cleaned !== undefined) next[key] = cleaned
  }
  next.status = 'idle'
  return next
}

function sanitizeNode(rawNode: unknown): Record<string, unknown> | null {
  if (!rawNode || typeof rawNode !== 'object' || Array.isArray(rawNode)) return null
  const node = rawNode as Record<string, unknown>
  const type = typeof node.type === 'string' ? node.type : ''
  const sanitized: Record<string, unknown> = { ...node }
  const metadata = sanitizeNodeMetadata(type, node.metadata)
  if (metadata) {
    sanitized.metadata = metadata
  } else {
    delete sanitized.metadata
  }
  return sanitized
}

/**
 * 浏览器端预清洗画布 ZIP：仅解压 projects.json（不把大 DXF/图片解压到内存），
 * 剥离所有实体文件、嵌套 storageKey/data URL 与私人会话，重新打包为纯流程 ZIP 后上传。
 */
export async function sanitizeCanvasZipFile(file: File): Promise<SanitizedCanvasFileResult> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  let entries: Record<string, Uint8Array>
  let strippedFileCount = 0
  let oversizeProjectsJson = false
  try {
    entries = unzipSync(bytes, {
      filter(entry) {
        if (entry.name !== 'projects.json') {
          strippedFileCount += 1
          return false
        }
        if (entry.originalSize > MAX_PROJECTS_JSON_UNCOMPRESSED_BYTES) {
          oversizeProjectsJson = true
          return false
        }
        return true
      },
    })
  } catch {
    throw new Error('无效的 ZIP 压缩包格式')
  }

  if (oversizeProjectsJson) {
    throw new Error('projects.json 解压后超过大小限制')
  }

  const projectsEntry = entries['projects.json']
  if (!projectsEntry) {
    throw new Error('画布 ZIP 缺少 projects.json 文件')
  }

  let parsed: Record<string, unknown>
  try {
    parsed = JSON.parse(strFromU8(projectsEntry)) as Record<string, unknown>
  } catch {
    throw new Error('projects.json 不是合法的 JSON 格式')
  }

  const rawProjects = parsed?.projects
  if (!Array.isArray(rawProjects) || rawProjects.length === 0) {
    throw new Error('projects.json 中未包含有效的画布项目')
  }

  let nodeCount = 0
  const sanitizedProjects = rawProjects.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error('projects.json 中存在格式错误的项目条目')
    }
    const rawProject = (item as Record<string, unknown>).project
    if (!rawProject || typeof rawProject !== 'object' || Array.isArray(rawProject)) {
      throw new Error('projects.json 项目条目缺少 project 对象')
    }
    const project = rawProject as Record<string, unknown>
    const rawNodes = Array.isArray(project.nodes) ? project.nodes : []
    const nodes = rawNodes.map(sanitizeNode).filter((n): n is Record<string, unknown> => n !== null)
    nodeCount += nodes.length

    return {
      project: {
        id: typeof project.id === 'string' ? project.id : '',
        title: typeof project.title === 'string' ? project.title : '',
        createdAt: typeof project.createdAt === 'string' ? project.createdAt : new Date().toISOString(),
        updatedAt: typeof project.updatedAt === 'string' ? project.updatedAt : new Date().toISOString(),
        nodes,
        connections: Array.isArray(project.connections) ? project.connections : [],
        backgroundMode: typeof project.backgroundMode === 'string' ? project.backgroundMode : 'lines',
        showImageInfo: Boolean(project.showImageInfo),
        viewport: project.viewport && typeof project.viewport === 'object' ? project.viewport : { x: 0, y: 0, k: 1 },
        chatSessions: [],
        activeChatId: null,
      },
      files: [],
    }
  })

  const cleanedPayload = {
    app: typeof parsed.app === 'string' ? parsed.app : 'infinite-canvas',
    version: typeof parsed.version === 'number' ? parsed.version : 3,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
    projects: sanitizedProjects,
  }

  const cleanedZip = zipSync({
    'projects.json': strToU8(JSON.stringify(cleanedPayload, null, 2)),
  }, { level: 6 })

  const outFile = new File([cleanedZip.slice().buffer], file.name || 'canvas-workflow.zip', {
    type: 'application/zip',
  })

  return {
    file: outFile,
    projectCount: sanitizedProjects.length,
    nodeCount,
    strippedFileCount,
  }
}
