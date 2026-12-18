import { describe, expect, it, jest } from '@jest/globals'
import type { ExecutionContext } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import type { ModuleRef } from '@nestjs/core'

import { MEMBER_ROLE_KEY, REQUEST_MEMBER_KEY } from './current-member.decorator'
import { MemberAuthGuard } from './member-auth.guard'
import { MemberAuthService } from './member-auth.service'
import { MemberTokenService } from './member-token.service'
import { MemberErrorCode } from '../error-codes'

const MEMBER_ID = '00000000-0000-0000-0000-0000000000bb'

function makeContext(headers: Record<string, unknown>, requiredRoles?: string[]) {
  const request: Record<string, unknown> = { headers }
  return {
    request,
    context: {
      switchToHttp: () => ({ getRequest: () => request }),
      getHandler: () => jest.fn(),
      getClass: () => class Demo {},
    } as unknown as ExecutionContext,
    requiredRoles,
  }
}

function makeGuard(options: { payload?: { sub: string } | 'throw', member?: object | null }) {
  const tokenService = {
    verifyAccessToken: jest.fn(() =>
      options.payload === 'throw'
        ? Promise.reject(new Error('jwt expired'))
        : Promise.resolve(options.payload)),
  }
  const authService = {
    getActiveMemberById: jest.fn(() => Promise.resolve(options.member ?? null)),
  }
  // ModuleRef 桩：按请求的 token 分发到对应服务桩（还原 guard 的 strict:false 懒解析）
  const moduleRef: ModuleRef = {
    get: (token: unknown) =>
      token === MemberTokenService ? tokenService : token === MemberAuthService ? authService : undefined,
  } as unknown as ModuleRef
  // Reflector 桩：@RequireMemberRole 元数据由用例经 makeContext 注入
  const reflector = new Reflector()
  const reflectorGet = jest.spyOn(reflector, 'getAllAndOverride')
  reflectorGet.mockImplementation(() => undefined)
  const guard = new MemberAuthGuard(moduleRef, reflector)
  return { guard, tokenService, authService, reflector, reflectorGet }
}

const validPayload = { sub: MEMBER_ID }
const activeMember = { id: MEMBER_ID, role: 'buyer', status: 'active' }

describe('MemberAuthGuard', () => {
  it('缺少 Bearer 头应抛 0043005（401）', async () => {
    const { guard } = makeGuard({ payload: validPayload, member: activeMember })
    const { context } = makeContext({})
    await expect(guard.canActivate(context)).rejects.toMatchObject({
      code: MemberErrorCode.ACCESS_TOKEN_INVALID.code,
      status: 401,
    })
  })

  it('验签失败（过期 / 伪造 / 跨域令牌）应统一抛 0043005，不区分原因', async () => {
    const { guard } = makeGuard({ payload: 'throw', member: activeMember })
    const { context } = makeContext({ authorization: 'Bearer bad-token' })
    await expect(guard.canActivate(context)).rejects.toMatchObject({
      code: MemberErrorCode.ACCESS_TOKEN_INVALID.code,
    })
  })

  it('会员禁用 / 软删（查库不可见）应抛 0043005（即时失效语义）', async () => {
    const { guard } = makeGuard({ payload: validPayload, member: null })
    const { context } = makeContext({ authorization: 'Bearer ok' })
    await expect(guard.canActivate(context)).rejects.toMatchObject({
      code: MemberErrorCode.ACCESS_TOKEN_INVALID.code,
    })
  })

  it('校验通过应放行并在请求上挂载会员身份（id 与库中实时角色）', async () => {
    const { guard, reflectorGet } = makeGuard({ payload: validPayload, member: activeMember })
    reflectorGet.mockReturnValue(undefined)
    const { context, request } = makeContext({ authorization: 'Bearer ok' })
    await expect(guard.canActivate(context)).resolves.toBe(true)
    expect(request[REQUEST_MEMBER_KEY]).toEqual({ id: MEMBER_ID, role: 'buyer' })
  })

  it('角色断言（@RequireMemberRole）：buyer 访问 supplier 接口应抛 0044001（角色定型互斥硬边界）', async () => {
    const { guard, reflectorGet } = makeGuard({ payload: validPayload, member: activeMember })
    reflectorGet.mockReturnValue(['supplier'])
    const { context } = makeContext({ authorization: 'Bearer ok' }, ['supplier'])
    await expect(guard.canActivate(context)).rejects.toMatchObject({
      code: MemberErrorCode.MEMBER_ROLE_MISMATCH.code,
      status: 403,
    })
  })

  it('角色断言命中其一即放行，并把角色挂到请求身份上', async () => {
    const { guard, reflectorGet } = makeGuard({ payload: validPayload, member: { ...activeMember, role: 'supplier' } })
    reflectorGet.mockReturnValue(['supplier'])
    const { context, request } = makeContext({ authorization: 'Bearer ok' }, ['supplier'])
    await expect(guard.canActivate(context)).resolves.toBe(true)
    expect(request[REQUEST_MEMBER_KEY]).toMatchObject({ id: MEMBER_ID, role: 'supplier' })
    expect(reflectorGet).toHaveBeenCalledWith(MEMBER_ROLE_KEY, expect.anything())
  })
})
