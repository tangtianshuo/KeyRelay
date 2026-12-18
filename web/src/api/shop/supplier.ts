/*
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 商城供应商运营接口封装（v2 报价分发模式）：台账分页与状态管控
 * （入驻审核已取消，闸门后移为暂停 / 拉黑——供应商端重新设计 §7）
 */
import type { PageParam, PageResult } from '@/api/http'
import { http } from '@/api/http'

/** 状态管控动作：suspend 暂停 / resume 恢复 / blacklist 拉黑（联动会员禁用与会话吊销）/ unblacklist 解除 */
export type SupplierStatusAction = 'suspend' | 'resume' | 'blacklist' | 'unblacklist'

/** 供应商台账行（运营视角：含联系方式与管理员备注；时间为 ISO 字符串） */
export interface SupplierVO {
  id: string
  memberId: string
  memberNickname: string | null
  /** 公开编号（S-001 起，大厅脱敏展示标识） */
  code: string
  /** 公开简称（大厅展示名） */
  shortName: string
  subjectType: string
  corpName: string
  contactWx: string
  contactPhone: string
  contactEmail: string
  contactTg: string
  status: string
  adminNote: string
  createTime: string
}

/** 分页查询条件：关键字匹配编号 / 简称 / 企业名 / 会员昵称 */
export interface SupplierPageParam extends Partial<PageParam> {
  keyword?: string
}

/** 状态管控请求体 */
export interface SupplierSetStatusData {
  action: SupplierStatusAction
  /** 原因（写入管理员备注留痕） */
  reason?: string
}

/** 供应商台账分页（入驻时间倒序） */
export async function getSupplierPage(params: SupplierPageParam): Promise<PageResult<SupplierVO>> {
  const { data } = await http.get<PageResult<SupplierVO>>('/shop/suppliers', { params })
  return data
}

/** 状态管控（同状态幂等返回） */
export async function setSupplierStatus(id: string, payload: SupplierSetStatusData): Promise<void> {
  await http.put<null>(`/shop/suppliers/${id}/status`, payload)
}
