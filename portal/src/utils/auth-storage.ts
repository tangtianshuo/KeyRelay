/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 门户会话存储：令牌对与会员昵称的 localStorage 读写（键 PORTAL_AUTH），
 * 供 Pinia auth store 与 http 客户端共同消费（http 直读存储，避免与 store 相互循环依赖）
 */

/** 存储键（门户独立前缀，与运营站 APPHUB_TOKEN 互不干扰） */
const STORAGE_KEY = 'PORTAL_AUTH'

/** 会话结构（accessToken/refreshToken/expiresIn 与后端 TokenPairVo 对齐） */
export interface StoredAuth {
  accessToken: string
  refreshToken: string
  /** access token 有效期（秒），客户端据此感知续期节奏 */
  expiresIn: number
  /** 顶栏展示昵称（注册填写；登录无资料回传时以登录标识兜底） */
  nickname: string
  /** 会员角色：buyer / supplier（登录分流与路由守卫消费；鉴权以服务端为准） */
  role: string
}

/** 读取会话：缺字段或解析失败一律视为无会话（存储被清 / 手改容错） */
export function loadStoredAuth(): StoredAuth | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      return null
    }
    const parsed = JSON.parse(raw) as Partial<StoredAuth>
    if (!parsed.accessToken || !parsed.refreshToken) {
      return null
    }
    return {
      accessToken: parsed.accessToken,
      refreshToken: parsed.refreshToken,
      expiresIn: Number(parsed.expiresIn) || 0,
      nickname: parsed.nickname ?? '',
      role: parsed.role ?? 'buyer',
    }
  } catch {
    return null
  }
}

/** 写入会话：存储不可用（隐私模式等）时静默降级为内存态 */
export function saveStoredAuth(auth: StoredAuth): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(auth))
  } catch {
    // 存储写入失败不阻塞登录流程
  }
}

/** 清除会话（登出 / 刷新失效） */
export function clearStoredAuth(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // 同上，静默降级
  }
}
