/*
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 模型库运营接口封装：分页 / 新增 / 更新（报价引用的模型字典；不存官方价目——供应商端重新设计 §4.3）
 */
import type { PageParam, PageResult } from '@/api/http'
import { http } from '@/api/http'

/** 模型行（厂商 / 标识 / 展示名；同厂商同标识唯一） */
export interface ModelVO {
  id: string
  vendor: string
  name: string
  displayName: string
  status: string
  createTime: string
}

export interface ModelPageParam extends Partial<PageParam> {
  keyword?: string
}

export interface ModelCreateData {
  vendor: string
  name: string
  displayName: string
}

export interface ModelUpdateData {
  displayName?: string
  status?: string
}

/** 模型分页（入驻时间倒序；关键字匹配厂商 / 标识 / 展示名） */
export async function getModelPage(params: ModelPageParam): Promise<PageResult<ModelVO>> {
  const { data } = await http.get<PageResult<ModelVO>>('/shop/models', { params })
  return data
}

/** 新增模型（23505 冲突由服务端转业务码） */
export async function createModel(payload: ModelCreateData): Promise<ModelVO> {
  const { data } = await http.post<ModelVO>('/shop/models', payload)
  return data
}

/** 更新模型（展示名 / 状态；下架后新报价不可引用，存量报价保留展示） */
export async function updateModel(id: string, payload: ModelUpdateData): Promise<void> {
  await http.put<null>(`/shop/models/${id}`, payload)
}
