/*
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 供应商本人接口（v2 报价分发模式）：资料查询与更新（注册即开通，无入驻申请环节——
 * 供应商端重新设计 §5.2）；角色强校验 supplier，主体 suspended 时写操作在服务层拒绝
 */
import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common'
import { ApiOperation, ApiTags } from '@nestjs/swagger'

import type { SupplierProfileVo } from './supplier.dto'
import { SupplierProfileUpdateDto } from './supplier.dto'
import { SupplierService } from './supplier.service'
import { Public } from '../../../common/decorators/public.decorator'
import { SkipSignature } from '../../../common/signature/decorators/skip-signature.decorator'
import { CurrentMember, RequireMemberRole, type AuthMember } from '../../member/auth/current-member.decorator'
import { MemberAuthGuard } from '../../member/auth/member-auth.guard'

@ApiTags('商城门户-供应商')
@Public()
@SkipSignature()
@RequireMemberRole('supplier')
@UseGuards(MemberAuthGuard)
@Controller('supply')
export class SupplierController {
  constructor(private readonly supplierService: SupplierService) {}

  @ApiOperation({ summary: '我的供应商资料（资质 / 联系方式 / 售卖能力全量；不含管理员备注）' })
  @Get('profile')
  async getProfile(@CurrentMember() member: AuthMember): Promise<SupplierProfileVo> {
    return this.supplierService.getProfile(member.id)
  }

  @ApiOperation({ summary: '更新我的资料（分组增量合并：资质全选填 / 联系方式至少一项 / 售卖能力枚举校验）' })
  @Put('profile')
  async updateProfile(
    @CurrentMember() member: AuthMember,
    @Body() dto: SupplierProfileUpdateDto,
  ): Promise<SupplierProfileVo> {
    return this.supplierService.updateProfile(member.id, dto)
  }
}
