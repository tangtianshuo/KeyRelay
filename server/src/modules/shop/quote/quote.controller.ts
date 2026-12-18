/*
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 供应商报价接口（自助维护，改动即时生效无审核——供应商端重新设计 §5.3）；
 * 角色强校验 supplier，active 门禁在服务层（suspended 只读）
 */
import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common'
import { ApiOperation, ApiTags } from '@nestjs/swagger'

import { QuoteCreateDto, QuoteExtendDto, QuoteUpdateDto } from './quote.dto'
import type { QuoteSelfVo } from './quote.dto'
import { QuoteService } from './quote.service'
import { Public } from '../../../common/decorators/public.decorator'
import type { PageResult } from '../../../common/interfaces/page-result.interface'
import { SkipSignature } from '../../../common/signature/decorators/skip-signature.decorator'
import { CurrentMember, RequireMemberRole, type AuthMember } from '../../member/auth/current-member.decorator'
import { MemberAuthGuard } from '../../member/auth/member-auth.guard'
import { SupplierService } from '../supplier/supplier.service'

@ApiTags('商城门户-报价')
@Public()
@SkipSignature()
@RequireMemberRole('supplier')
@UseGuards(MemberAuthGuard)
@Controller('supply/quotes')
export class QuoteController {
  constructor(
    private readonly quoteService: QuoteService,
    private readonly supplierService: SupplierService,
  ) {}

  @ApiOperation({ summary: '我的报价分页（在售 / 暂停 / 已过期筛选）' })
  @Get()
  async getPage(
    @CurrentMember() member: AuthMember,
    @Query('status') status?: string,
    @Query('pageNo') pageNo?: string,
    @Query('pageSize') pageSize?: string,
  ): Promise<PageResult<QuoteSelfVo>> {
    const supplierId = await this.supplierService.getActiveSupplierId(member.id)
    return this.quoteService.getSelfPage(supplierId, status, Number(pageNo ?? 1), Number(pageSize ?? 10))
  }

  @ApiOperation({ summary: '可选模型清单（在库模型字典：新增报价从平台模型库选择，不允许自由输入）' })
  @Get('models')
  async listSelectableModels(): Promise<{ id: string, vendor: string, name: string, displayName: string }[]> {
    return this.quoteService.listSelectableModels()
  }

  @ApiOperation({ summary: '新增报价（字段齐全即上架无审核：模型在库 / 云厂商必填 / 折扣边界）' })
  @Post()
  async create(
    @CurrentMember() member: AuthMember,
    @Body() dto: QuoteCreateDto,
  ): Promise<QuoteSelfVo> {
    const supplierId = await this.supplierService.getActiveSupplierId(member.id)
    return this.quoteService.create(supplierId, member.id, dto)
  }

  @ApiOperation({ summary: '修改报价（折扣 / 含税 / 可见备注；改价即时生效并留审计；过期态须先延期）' })
  @Put(':id')
  async update(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: QuoteUpdateDto,
  ): Promise<QuoteSelfVo> {
    const supplierId = await this.supplierService.getActiveSupplierId(member.id)
    return this.quoteService.update(supplierId, id, dto)
  }

  @ApiOperation({ summary: '暂停报价（大厅即时下架）' })
  @Post(':id/pause')
  async pause(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    const supplierId = await this.supplierService.getActiveSupplierId(member.id)
    await this.quoteService.pause(supplierId, id)
  }

  @ApiOperation({ summary: '重新上架（有效期未过方可；过期报价先延期）' })
  @Post(':id/resume')
  async resume(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    const supplierId = await this.supplierService.getActiveSupplierId(member.id)
    await this.quoteService.resume(supplierId, id)
  }

  @ApiOperation({ summary: '延长有效期（从当前有效期与当前时刻的较晚者起算；过期报价延期即复活在售）' })
  @Post(':id/extend')
  async extend(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: QuoteExtendDto,
  ): Promise<void> {
    const supplierId = await this.supplierService.getActiveSupplierId(member.id)
    await this.quoteService.extend(supplierId, id, dto)
  }
}
