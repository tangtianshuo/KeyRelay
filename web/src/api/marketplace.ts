import { http } from '@/api/http'

export type MarketplaceStatus = 'draft' | 'published' | 'archived'
export type PromptTarget = 'agent' | 'canvas' | 'both'

export interface MarketplacePromptVO {
  id: string
  appId: string
  title: string
  summary: string
  category: string
  tags: string[]
  content: string
  recommendedTarget: PromptTarget
  status: MarketplaceStatus
  sortOrder: number
  useCount: number
  createTime: string | number
  updateTime: string | number
}

export interface MarketplaceCanvasVO {
  id: string
  appId: string
  title: string
  summary: string
  category: string
  tags: string[]
  zipFileName: string
  zipFileSize: string | number
  zipSha256: string
  coverStorageKey: string | null
  projectCount: number
  nodeCount: number
  status: MarketplaceStatus
  sortOrder: number
  useCount: number
  createTime: string | number
  updateTime: string | number
}

export interface MarketplacePageResult<T> {
  list: T[]
  total: number
  page: number
  pageSize: number
}

export interface MarketplaceListParams {
  keyword?: string
  category?: string
  status?: MarketplaceStatus | ''
  page?: number
  pageSize?: number
}

export async function getPromptPage(params: MarketplaceListParams): Promise<MarketplacePageResult<MarketplacePromptVO>> {
  const cleanParams = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v !== undefined))
  const { data } = await http.get<MarketplacePageResult<MarketplacePromptVO>>('/marketplace/prompts', { params: cleanParams })
  return data!
}

export async function createPrompt(payload: {
  title: string
  summary?: string
  category?: string
  tags?: string[]
  content: string
  recommendedTarget?: PromptTarget
  status?: MarketplaceStatus
  sortOrder?: number
}): Promise<MarketplacePromptVO> {
  const { data } = await http.post<MarketplacePromptVO>('/marketplace/prompts', payload)
  return data!
}

export async function updatePrompt(id: string, payload: Partial<{
  title: string
  summary: string
  category: string
  tags: string[]
  content: string
  recommendedTarget: PromptTarget
  status: MarketplaceStatus
  sortOrder: number
}>): Promise<MarketplacePromptVO> {
  const { data } = await http.put<MarketplacePromptVO>(`/marketplace/prompts/${id}`, payload)
  return data!
}

export async function deletePrompt(id: string): Promise<void> {
  await http.delete(`/marketplace/prompts/${id}`)
}

export async function getCanvasPage(params: MarketplaceListParams): Promise<MarketplacePageResult<MarketplaceCanvasVO>> {
  const cleanParams = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v !== undefined))
  const { data } = await http.get<MarketplacePageResult<MarketplaceCanvasVO>>('/marketplace/canvases', { params: cleanParams })
  return data!
}

export async function createCanvas(formData: FormData): Promise<MarketplaceCanvasVO> {
  const { data } = await http.post<MarketplaceCanvasVO>('/marketplace/canvases', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return data!
}

export async function updateCanvas(id: string, formData: FormData): Promise<MarketplaceCanvasVO> {
  const { data } = await http.put<MarketplaceCanvasVO>(`/marketplace/canvases/${id}`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return data!
}

export async function deleteCanvas(id: string): Promise<void> {
  await http.delete(`/marketplace/canvases/${id}`)
}
