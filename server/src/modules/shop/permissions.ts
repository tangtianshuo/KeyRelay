/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: shop 模块权限点注册表（接入方式见 docs/指南/新模块接入指南.md 第 3 步）
 */
import type { PermissionPoint } from '../system/permissions'

/**
 * 权限点常量：注解与业务代码一律引用常量而非裸字符串（与错误码常量同一哲学）。
 * 三段冒号小写「模块:域:操作」，首段必须等于提供模块的注册名。
 */
export const SHOP_PERMISSION_CODES = {
  /** 供应商管理（台账 / 暂停 / 拉黑——入驻审核已取消，闸门后移） */
  SUPPLIER_MANAGE: 'shop:supplier:manage',
  PRODUCT_REVIEW: 'shop:product:review',
  PRODUCT_MANAGE: 'shop:product:manage',
  ORDER_QUERY: 'shop:order:query',
  ORDER_EXPORT: 'shop:order:export',
  CASE_HANDLE: 'shop:case:handle',
  /** 模型库管理（报价引用的模型字典） */
  MODEL_MANAGE: 'shop:model:manage',
  /** 询价跟进（队列 / 状态推进 / 交付填 key） */
  INQUIRY_MANAGE: 'shop:inquiry:manage',
} as const

/** shop 模块的注册名（权限串首段须与之相等，注册表启动期校验） */
export const SHOP_MODULE_NAME = 'shop'

/** 权限点清单：登记处即唯一出处，新增权限点在此加行（全集 8 项） */
export const SHOP_PERMISSIONS: readonly PermissionPoint[] = [
  { code: SHOP_PERMISSION_CODES.SUPPLIER_MANAGE, label: '供应商管理' },
  { code: SHOP_PERMISSION_CODES.PRODUCT_REVIEW, label: '商品审核定价' },
  { code: SHOP_PERMISSION_CODES.PRODUCT_MANAGE, label: '商品强管控' },
  { code: SHOP_PERMISSION_CODES.ORDER_QUERY, label: '订单查询' },
  { code: SHOP_PERMISSION_CODES.ORDER_EXPORT, label: '订单对账导出' },
  { code: SHOP_PERMISSION_CODES.CASE_HANDLE, label: '售后工单处理' },
  { code: SHOP_PERMISSION_CODES.MODEL_MANAGE, label: '模型库管理' },
  { code: SHOP_PERMISSION_CODES.INQUIRY_MANAGE, label: '询价跟进' },
]
