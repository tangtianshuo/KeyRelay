/*
 * 作者: Harley-xk
 * 创建: 2026-10-17
 *
 * 描述: 会员认证接口：注册 / 登录 / 刷新 / 登出 / 绑定（统一认证设计 §3.1/§3.2）。
 * 门户网页直连（无应用凭证概念）：免管理端 JWT（@Public），用户态接口叠加 MemberAuthGuard
 */
import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common'
import { ApiOperation, ApiTags } from '@nestjs/swagger'
import type { Request } from 'express'

import { CurrentMember, type AuthMember } from './current-member.decorator'
import {
  BindCredentialDto,
  BindResultVo,
  LogoutMemberDto,
  LoginMemberDto,
  RefreshTokenDto,
  RegisterMemberDto,
  RegisterSupplierDto,
  SendCodeDto,
} from './dto/open-member.dto'
import { MemberAuthGuard } from './member-auth.guard'
import { MemberAuthService } from './member-auth.service'
import type { TokenPairVo } from './member-token.service'
import { Public } from '../../../common/decorators/public.decorator'
import { getClientInfo } from '../../../common/utils/client-info'

@ApiTags('会员认证')
@Public()
@Controller('member/auth')
export class OpenMemberAuthController {
  constructor(private readonly authService: MemberAuthService) {}

  @ApiOperation({ summary: '注册（注册即登录，返回令牌对；五类型凭证，验证码类型须先发码）' })
  @Post('register')
  async register(@Body() dto: RegisterMemberDto, @Req() request: Request): Promise<TokenPairVo> {
    return this.authService.register(dto, getClientInfo(request))
  }

  @ApiOperation({ summary: '供应商入驻注册（注册即开通无审核：账号密码 + 联系方式至少一项，返回令牌对）' })
  @Post('register-supplier')
  async registerSupplier(@Body() dto: RegisterSupplierDto, @Req() request: Request): Promise<TokenPairVo> {
    return this.authService.registerSupplier(dto, getClientInfo(request))
  }

  @ApiOperation({ summary: '登录（密码 / 验证码 / 扫码按类型；验证码与扫码查无凭证自动注册）' })
  @Post('login')
  async login(@Body() dto: LoginMemberDto, @Req() request: Request): Promise<TokenPairVo> {
    return this.authService.login(dto, getClientInfo(request))
  }

  @ApiOperation({ summary: '发送验证码（手机 / 邮箱；60s 重发间隔、单 identifier 日限 10 条）' })
  @Post('code/send')
  async sendCode(@Body() dto: SendCodeDto, @Req() request: Request): Promise<void> {
    await this.authService.sendCode(dto, getClientInfo(request))
  }

  @ApiOperation({ summary: '刷新令牌（轮换：旧 refresh 吊销 + 新令牌对）' })
  @Post('refresh')
  async refresh(@Body() dto: RefreshTokenDto, @Req() request: Request): Promise<TokenPairVo> {
    return this.authService.refresh(dto.refreshToken, getClientInfo(request))
  }

  @ApiOperation({ summary: '登出（吊销 body 携带的 refresh，幂等）' })
  @UseGuards(MemberAuthGuard)
  @Post('logout')
  async logout(
    @CurrentMember() member: AuthMember,
    @Body() dto: LogoutMemberDto,
    @Req() request: Request,
  ): Promise<void> {
    await this.authService.logout(member.id, dto.refreshToken, getClientInfo(request))
  }

  @ApiOperation({ summary: '绑定新凭证（绑定合并：追加 / 幂等 / 拒绝三分支）' })
  @UseGuards(MemberAuthGuard)
  @Post('bind')
  async bind(@CurrentMember() member: AuthMember, @Body() dto: BindCredentialDto): Promise<BindResultVo> {
    return this.authService.bind(member.id, dto)
  }
}
