/*
 * 作者: Harley-xk
 * 创建: 2026-10-17
 *
 * 描述: 当前会员参数装饰器：MemberAuthGuard 校验通过后挂到请求上的终端用户身份（开放 API 用户态接口专用）
 */
import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common'
import type { Request } from 'express'

import { MEMBER_ROLE } from '../member.constants'

/** 请求上挂载会员身份的键（Guard 写入，装饰器读取——同 system 域 REQUEST_USER_KEY 契约形态） */
export const REQUEST_MEMBER_KEY = 'member:current'

/** 会员角色断言的元数据键（@RequireMemberRole 写入，MemberAuthGuard 读取） */
export const MEMBER_ROLE_KEY = 'member:required-roles'

/** 会员身份（令牌校验通过后可用的最小信息集） */
export interface AuthMember {
  id: string
  /** 会员角色（buyer / supplier，库中实时值——角色接口鉴权依据） */
  role: string
  refreshTokenHash?: string
}

/** 取当前会员（用户态接口处理器参数用）；未经过 MemberAuthGuard 的接口取值为 undefined */
export const CurrentMember = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthMember | undefined => {
    const request = context.switchToHttp().getRequest<Request & Record<string, unknown>>()
    return request[REQUEST_MEMBER_KEY] as AuthMember | undefined
  },
)

/**
 * 会员角色断言（OR 语义：命中其一即通过）：配合 MemberAuthGuard 使用——
 * 该装饰器标注的接口，Guard 在逐请求查库拿到 member.role 后比对，不符抛 0044001。
 * 角色定型互斥的硬边界（前端导航隐藏只是体验，服务端校验才是边界——角色拆分设计 §4.2）
 */
export const RequireMemberRole = (...roles: (typeof MEMBER_ROLE[keyof typeof MEMBER_ROLE])[]) =>
  SetMetadata(MEMBER_ROLE_KEY, roles)
