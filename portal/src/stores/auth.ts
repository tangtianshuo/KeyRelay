/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 会员会话状态（Pinia）：令牌对与会员昵称的统一管理（登录 / 注册 / 刷新 / 登出），
 * 持久化经 utils/auth-storage 落 localStorage（键 PORTAL_AUTH），路由守卫据此判定受限页
 */
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import type { TokenPair } from '@/api/auth'
import { loginMember, logoutMember, refreshMemberToken, registerMember } from '@/api/auth'
import { clearStoredAuth, loadStoredAuth, saveStoredAuth } from '@/utils/auth-storage'

/** 顶栏展示的会员信息（C 端轻量：仅昵称；登录无资料回传接口，以登录标识兜底） */
export interface MemberProfile {
  nickname: string
}

export const useAuthStore = defineStore('auth', () => {
  const accessToken = ref('')
  const refreshToken = ref('')
  const expiresIn = ref(0)
  const member = ref<MemberProfile | null>(null)

  /** 是否持有会话（判定依据 = 是否存在令牌；令牌有效性由 http 层刷新机制兜底） */
  const isLoggedIn = computed(() => accessToken.value !== '')

  /** 从 localStorage 恢复内存态（路由守卫每次导航前调用，保持与存储一致——
   * http 层静默续期只写存储，经此对齐到 store） */
  function loadSession(): void {
    const stored = loadStoredAuth()
    if (!stored) {
      resetState()
      return
    }
    accessToken.value = stored.accessToken
    refreshToken.value = stored.refreshToken
    expiresIn.value = stored.expiresIn
    member.value = { nickname: stored.nickname }
  }

  /** 写入令牌对（注册 / 登录 / 刷新共用）：更新内存态并落盘 */
  function applyTokenPair(pair: TokenPair, nickname: string): void {
    accessToken.value = pair.accessToken
    refreshToken.value = pair.refreshToken
    expiresIn.value = pair.expiresIn
    member.value = { nickname }
    saveStoredAuth({ accessToken: pair.accessToken, refreshToken: pair.refreshToken, expiresIn: pair.expiresIn, nickname })
  }

  /** 登录（password 凭证）：登录接口不回传会员资料，顶栏昵称以登录标识兜底 */
  async function login(identifier: string, credential: string): Promise<void> {
    const pair = await loginMember({ type: 'password', identifier, credential })
    applyTokenPair(pair, identifier)
  }

  /** 注册（注册即登录）：昵称为空时同样以登录标识兜底 */
  async function register(identifier: string, credential: string, nickname?: string): Promise<void> {
    const pair = await registerMember({ type: 'password', identifier, credential, nickname: nickname || undefined })
    applyTokenPair(pair, nickname || identifier)
  }

  /** 手动刷新令牌对（http 层 401 自动刷新之外的对齐入口）：失败抛 ApiError 由调用方处置 */
  async function refreshTokens(): Promise<void> {
    if (!refreshToken.value) {
      return
    }
    const pair = await refreshMemberToken(refreshToken.value)
    applyTokenPair(pair, member.value?.nickname ?? '')
  }

  /** 登出：服务端吊销 refresh（幂等）后清本地会话；接口失败不阻塞本地清理 */
  async function logout(): Promise<void> {
    try {
      if (refreshToken.value) {
        await logoutMember(refreshToken.value)
      }
    } catch {
      // 网络失败 / 会话已失效均视为已登出
    } finally {
      resetState()
      clearStoredAuth()
    }
  }

  function resetState(): void {
    accessToken.value = ''
    refreshToken.value = ''
    expiresIn.value = 0
    member.value = null
  }

  return {
    accessToken,
    refreshToken,
    expiresIn,
    member,
    isLoggedIn,
    loadSession,
    login,
    register,
    refreshTokens,
    logout,
  }
})
