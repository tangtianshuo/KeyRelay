/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 买家订单接口：下单 / 我的订单 / 取码（no-store）/ 售后工单提交与查询（会员会话——商城核心设计 §3.2）
 */
import { Body, Controller, Get, Param, Post, Query, Res, UseGuards } from '@nestjs/common'
import { ApiOperation, ApiTags } from '@nestjs/swagger'
import type { Response } from 'express'

import { CreateOrderDto } from './order.dto'
import type { CreateOrderVo, MemberOrderVo, RevealVo } from './order.dto'
import { OrderService } from './order.service'
import { Public } from '../../../common/decorators/public.decorator'
import type { PageResult } from '../../../common/interfaces/page-result.interface'
import { SkipSignature } from '../../../common/signature/decorators/skip-signature.decorator'
import { CurrentMember, RequireMemberRole, type AuthMember } from '../../member/auth/current-member.decorator'
import { MemberAuthGuard } from '../../member/auth/member-auth.guard'
import type { MemberCaseVo } from '../case/case.dto'
import { CreateCaseDto } from '../case/case.dto'
import { CaseService } from '../case/case.service'

@ApiTags('商城买家')
@Public()
@SkipSignature()
@RequireMemberRole('buyer')
@UseGuards(MemberAuthGuard)
@Controller('store')
export class OrderController {
  constructor(
    private readonly orderService: OrderService,
    private readonly caseService: CaseService,
  ) {}

  @ApiOperation({ summary: '下单（幂等请求标识；事务内预留一枚码；价格变动即拒绝）' })
  @Post('orders')
  async create(@CurrentMember() member: AuthMember, @Body() dto: CreateOrderDto): Promise<CreateOrderVo> {
    return this.orderService.create(member.id, dto)
  }

  @ApiOperation({ summary: '我的订单分页' })
  @Get('orders')
  async getPage(
    @CurrentMember() member: AuthMember,
    @Query('pageNo') pageNo?: string,
    @Query('pageSize') pageSize?: string,
  ): Promise<PageResult<MemberOrderVo>> {
    return this.orderService.getMemberPage(member.id, Number(pageNo ?? 1), Number(pageSize ?? 10))
  }

  @ApiOperation({ summary: '订单详情（本人）' })
  @Get('orders/:no')
  async getOne(@CurrentMember() member: AuthMember, @Param('no') orderNo: string): Promise<MemberOrderVo> {
    return this.orderService.getMemberOne(member.id, orderNo)
  }

  @ApiOperation({ summary: '取码（本人 + 已交付才可；响应 no-store；重复查看返回同一码）' })
  @Post('orders/:no/reveal')
  async reveal(
    @CurrentMember() member: AuthMember,
    @Param('no') orderNo: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<RevealVo> {
    // 明文永不缓存：响应头禁缓存（规划 §4.5）
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Pragma', 'no-cache')
    return this.orderService.reveal(member.id, orderNo)
  }

  @ApiOperation({ summary: '提交售后工单（一单至多一个进行中工单）' })
  @Post('orders/:no/cases')
  async openCase(
    @CurrentMember() member: AuthMember,
    @Param('no') orderNo: string,
    @Body() dto: CreateCaseDto,
  ): Promise<MemberCaseVo> {
    return this.caseService.open(member.id, orderNo, dto)
  }

  @ApiOperation({ summary: '我的工单分页' })
  @Get('cases')
  async getCases(
    @CurrentMember() member: AuthMember,
    @Query('pageNo') pageNo?: string,
    @Query('pageSize') pageSize?: string,
  ): Promise<PageResult<MemberCaseVo>> {
    return this.caseService.getMemberPage(member.id, Number(pageNo ?? 1), Number(pageSize ?? 10))
  }
}
