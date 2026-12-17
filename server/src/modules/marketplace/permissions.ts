import type { PermissionPoint } from '../system/permissions'

export const MARKETPLACE_MODULE_NAME = 'marketplace'

export const MARKETPLACE_PERMISSION_CODES = {
  PROMPT_QUERY: 'marketplace:prompt:query',
  PROMPT_CREATE: 'marketplace:prompt:create',
  PROMPT_UPDATE: 'marketplace:prompt:update',
  PROMPT_DELETE: 'marketplace:prompt:delete',
  CANVAS_QUERY: 'marketplace:canvas:query',
  CANVAS_CREATE: 'marketplace:canvas:create',
  CANVAS_UPDATE: 'marketplace:canvas:update',
  CANVAS_DELETE: 'marketplace:canvas:delete',
} as const

export const MARKETPLACE_PERMISSIONS: readonly PermissionPoint[] = [
  { code: MARKETPLACE_PERMISSION_CODES.PROMPT_QUERY, label: '提示词商城查询' },
  { code: MARKETPLACE_PERMISSION_CODES.PROMPT_CREATE, label: '提示词商城新增' },
  { code: MARKETPLACE_PERMISSION_CODES.PROMPT_UPDATE, label: '提示词商城修改' },
  { code: MARKETPLACE_PERMISSION_CODES.PROMPT_DELETE, label: '提示词商城删除' },
  { code: MARKETPLACE_PERMISSION_CODES.CANVAS_QUERY, label: '画布商城查询' },
  { code: MARKETPLACE_PERMISSION_CODES.CANVAS_CREATE, label: '画布商城新增' },
  { code: MARKETPLACE_PERMISSION_CODES.CANVAS_UPDATE, label: '画布商城修改' },
  { code: MARKETPLACE_PERMISSION_CODES.CANVAS_DELETE, label: '画布商城删除' },
]
