import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { loginMember, logoutMember, refreshMemberToken, registerMember } from '@/api/auth'
import { loadStoredAuth, saveStoredAuth } from '@/utils/auth-storage'

import { useAuthStore } from './auth'

// mock 边界：认证 HTTP 层（store 单测不触达网络与 http 封装）
vi.mock('@/api/auth', () => ({
  loginMember: vi.fn(),
  logoutMember: vi.fn(),
  refreshMemberToken: vi.fn(),
  registerMember: vi.fn(),
}))

const PAIR = {
  accessToken: 'access-token',
  refreshToken: 'refresh-token',
  expiresIn: 900, role: 'buyer',
}

describe('会员会话 store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    vi.clearAllMocks()
  })

  it('登录成功写入令牌对并以登录标识兜底昵称，会话落盘', async () => {
    vi.mocked(loginMember).mockResolvedValue(PAIR)
    const store = useAuthStore()

    await store.login('relay_user', 'secret123')

    expect(store.isLoggedIn).toBe(true)
    expect(store.accessToken).toBe('access-token')
    expect(store.member?.nickname).toBe('relay_user')
    expect(loadStoredAuth()?.accessToken).toBe('access-token')
    expect(vi.mocked(loginMember)).toHaveBeenCalledWith({ type: 'password', identifier: 'relay_user', credential: 'secret123' })
  })

  it('注册成功以填写的昵称保存会话（注册即登录）', async () => {
    vi.mocked(registerMember).mockResolvedValue(PAIR)
    const store = useAuthStore()

    await store.register('relay_user', 'secret123', '小明')

    expect(store.isLoggedIn).toBe(true)
    expect(store.member?.nickname).toBe('小明')
    expect(loadStoredAuth()?.nickname).toBe('小明')
  })

  it('手动刷新成功更新令牌对并保留昵称', async () => {
    saveStoredAuth({ ...PAIR, nickname: 'tester' })
    vi.mocked(refreshMemberToken).mockResolvedValue({
      accessToken: 'access-token-2',
      refreshToken: 'refresh-token-2',
      expiresIn: 900, role: 'buyer',
    })
    const store = useAuthStore()
    store.loadSession()

    await store.refreshTokens()

    expect(store.accessToken).toBe('access-token-2')
    expect(store.refreshToken).toBe('refresh-token-2')
    expect(store.member?.nickname).toBe('tester')
    const stored = loadStoredAuth()
    expect(stored?.accessToken).toBe('access-token-2')
    expect(stored?.nickname).toBe('tester')
  })

  it('登出调用服务端并清空本地会话', async () => {
    saveStoredAuth({ ...PAIR, nickname: 'tester' })
    vi.mocked(logoutMember).mockResolvedValue(undefined)
    const store = useAuthStore()
    store.loadSession()

    await store.logout()

    expect(vi.mocked(logoutMember)).toHaveBeenCalledWith('refresh-token')
    expect(store.isLoggedIn).toBe(false)
    expect(store.member).toBeNull()
    expect(loadStoredAuth()).toBeNull()
  })

  it('登出接口失败不阻塞本地清理（服务端吊销幂等）', async () => {
    saveStoredAuth({ ...PAIR, nickname: 'tester' })
    vi.mocked(logoutMember).mockRejectedValue(new Error('network'))
    const store = useAuthStore()
    store.loadSession()

    await expect(store.logout()).resolves.toBeUndefined()

    expect(store.isLoggedIn).toBe(false)
    expect(loadStoredAuth()).toBeNull()
  })

  it('loadSession 从存储恢复会话，无存储时回到未登录态', () => {
    const store = useAuthStore()
    store.loadSession()
    expect(store.isLoggedIn).toBe(false)

    saveStoredAuth({ ...PAIR, nickname: 'tester' })
    store.loadSession()

    expect(store.isLoggedIn).toBe(true)
    expect(store.member?.nickname).toBe('tester')
    expect(store.expiresIn).toBe(900)
  })
})
