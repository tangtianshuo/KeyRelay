/*
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 买家询价接口（采购人端）：提交 / 我的分页 / 详情——buyer 角色强校验；
 * 详情含交付 key 明文时响应 no-store（明文永不缓存——规划 §4.5 同款语义）
 */
import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Res, UseGuards } from '@nestjs/common'
import { ApiOperation, ApiTags } from '@nestjs/swagger'
import type { Response } from 'express'

import { InquiryCreateDto } from './inquiry.dto'
import type { InquirySelfDetailVo, InquirySelfVo } from './inquiry.dto'
import { InquiryService } from './inquiry.service'
import { Public } from '../../../common/decorators/public.decorator'
import type { PageResult } from '../../../common/interfaces/page-result.interface'
import { SkipSignature } from '../../../common/signature/decorators/skip-signature.decorator'
import { CurrentMember, RequireMemberRole, type AuthMember } from '../../member/auth/current-member.decorator'
import { MemberAuthGuard } from '../../member/auth/member-auth.guard'

@ApiTags('商城买家-询价')
@Public()
@SkipSignature()
@RequireMemberRole('buyer')
@UseGuards(MemberAuthGuard)
@Controller('store/inquiries')
export class StoreInquiryController {
  constructor(private readonly inquiryService: InquiryService) {}

  @ApiOperation({ summary: '提交询价（报价在售 + 联系方式至少一项；同报价进行中 24h 去重）' })
  @Post()
  async create(
    @CurrentMember() member: AuthMember,
    @Body() dto: InquiryCreateDto,
  ): Promise<{ id: string }> {
    return this.inquiryService.create(member.id, dto)
  }

  @ApiOperation({ summary: '我的询价分页（状态筛选；最后动态倒序）' })
  @Get()
  async getPage(
    @CurrentMember() member: AuthMember,
    @Query('status') status?: string,
    @Query('pageNo') pageNo?: string,
    @Query('pageSize') pageSize?: string,
  ): Promise<PageResult<InquirySelfVo>> {
    return this.inquiryService.getSelfPage(member.id, status, Number(pageNo ?? 1), Number(pageSize ?? 10))
  }

  @ApiOperation({ summary: '询价详情（本人；已交付附 key 明文——响应不缓存）' })
  @Get(':id')
  async getDetail(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<InquirySelfDetailVo> {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Pragma', 'no-cache')
    return this.inquiryService.getSelfDetail(member.id, id)
  }
}
