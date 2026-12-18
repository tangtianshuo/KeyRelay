/*
 * 作者: Harley-xk
 * 创建: 2026-10-17
 *
 * 描述: 会员访问令牌守卫：用户态接口的 Bearer 校验——member JWT 验签（独立密钥域）→
 * 逐请求查库（禁用 / 删除即时失效，D18）。以 @UseGuards 挂载于用户态接口（全局 Guard 链之后执行：
 * 签名 → system JWT(@Public 豁免) → 权限 → 本守卫）；依赖经 ModuleRef 懒解析——@UseGuards 类引用
 * 的守卫在宿主模块上下文实例化，跨模块挂载时构造注入会把 member 域依赖链强加给消费方模块
 */
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common'
import { ModuleRef, Reflector } from '@nestjs/core'
import type { Request } from 'express'

import { businessError } from '../../../common/exceptions/business-error'
import { MemberErrorCode } from '../error-codes'
import { MEMBER_ROLE_KEY, REQUEST_MEMBER_KEY, type AuthMember } from './current-member.decorator'
import { MemberAuthService } from './member-auth.service'
import { MemberTokenService, type MemberAccessPayload } from './member-token.service'

@Injectable()
export class MemberAuthGuard implements CanActivate {
  /** 懒解析缓存：strict:false 全应用查找，首次请求解析后缓存（每请求零查找开销） */
  private tokenService?: MemberTokenService
  private authService?: MemberAuthService

  constructor(
    private readonly moduleRef: ModuleRef,
    private readonly reflector: Reflector,
  ) {}

  private resolveTokenService(): MemberTokenService {
    return (this.tokenService ??= this.moduleRef.get(MemberTokenService, { strict: false }))
  }

  private resolveAuthService(): MemberAuthService {
    return (this.authService ??= this.moduleRef.get(MemberAuthService, { strict: false }))
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request & Record<string, unknown>>()

    // Bearer 解析（缺失 / 格式非法统一 0043005，不区分失败环节）
    const header = request.headers.authorization
    if (!header?.startsWith('Bearer ')) {
      throw businessError(MemberErrorCode.ACCESS_TOKEN_INVALID.message, {
        status: 401,
        code: MemberErrorCode.ACCESS_TOKEN_INVALID,
      })
    }
    const token = header.slice('Bearer '.length).trim()
    if (!token) {
      throw businessError(MemberErrorCode.ACCESS_TOKEN_INVALID.message, {
        status: 401,
        code: MemberErrorCode.ACCESS_TOKEN_INVALID,
      })
    }

    // 验签（member 域独立密钥，system 域管理端令牌在此必然验签失败——两套信任域互不可串）；
    // 声明缺失（sub）在 verifyAccessToken 内抛错，同样落入统一 0043005
    let payload: MemberAccessPayload
    try {
      payload = await this.resolveTokenService().verifyAccessToken(token)
    }
    catch {
      throw businessError(MemberErrorCode.ACCESS_TOKEN_INVALID.message, {
        status: 401,
        code: MemberErrorCode.ACCESS_TOKEN_INVALID,
      })
    }

    // 逐请求查库：禁用 / 删除的已发令牌即时失效（禁用给出区分文案便于端侧引导）
    const member = await this.resolveAuthService().getActiveMemberById(payload.sub)
    if (!member) {
      throw businessError(MemberErrorCode.ACCESS_TOKEN_INVALID.message, {
        status: 401,
        code: MemberErrorCode.ACCESS_TOKEN_INVALID,
      })
    }

    // 角色断言（OR 语义）：@RequireMemberRole 标注的接口按库中实时角色比对（角色定型互斥的硬边界）
    const requiredRoles = this.reflector.getAllAndOverride<string[] | undefined>(MEMBER_ROLE_KEY, [
      context.getHandler(),
      context.getClass(),
    ])
    if (requiredRoles?.length && !requiredRoles.includes(member.role)) {
      throw businessError(MemberErrorCode.MEMBER_ROLE_MISMATCH.message, {
        status: 403,
        code: MemberErrorCode.MEMBER_ROLE_MISMATCH,
      })
    }

    request[REQUEST_MEMBER_KEY] = {
      id: member.id,
      role: member.role,
      ...(payload.refreshTokenHash ? { refreshTokenHash: payload.refreshTokenHash } : {}),
    } satisfies AuthMember
    return true
  }
}
