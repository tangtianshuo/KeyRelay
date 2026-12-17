/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 供应商门户接口：入驻申请与自视角查询（会员会话身份，服务端反查主体——商城核心设计 §3.3）
 */
import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common'
import { ApiOperation, ApiTags } from '@nestjs/swagger'

import { SupplierApplyDto } from './supplier.dto'
import type { SupplierSelfVo } from './supplier.dto'
import { SupplierService } from './supplier.service'
import { Public } from '../../../common/decorators/public.decorator'
import { SkipSignature } from '../../../common/signature/decorators/skip-signature.decorator'
import { CurrentMember, type AuthMember } from '../../member/auth/current-member.decorator'
import { MemberAuthGuard } from '../../member/auth/member-auth.guard'

@ApiTags('供应商门户')
@Public()
@SkipSignature()
@UseGuards(MemberAuthGuard)
@Controller('supply')
export class SupplierController {
  constructor(private readonly supplierService: SupplierService) {}

  @ApiOperation({ summary: '入驻申请（会员维度唯一；pending / rejected / disabled 可更新资料重新进入待审）' })
  @Post('applications')
  async apply(
    @CurrentMember() member: AuthMember,
    @Body() dto: SupplierApplyDto,
  ): Promise<SupplierSelfVo> {
    await this.supplierService.apply(member.id, dto)
    return this.supplierService.getSelf(member.id)
  }

  @ApiOperation({ summary: '我的供应商主体与状态（无主体时 status=none）' })
  @Get('me')
  async getSelf(@CurrentMember() member: AuthMember): Promise<SupplierSelfVo> {
    return this.supplierService.getSelf(member.id)
  }
}
