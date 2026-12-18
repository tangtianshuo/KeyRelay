/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 供应商商品接口：商品 CRUD / 提交审核 / 上下架暂停 / 卡密批次导入（会员会话 + 已过审供应商主体——商城核心设计 §3.3）
 */
import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common'
import { ApiOperation, ApiTags } from '@nestjs/swagger'

import { ProductSaveDto } from './product.dto'
import type { ManageProductVo } from './product.dto'
import { ProductService } from './product.service'
import { Public } from '../../../common/decorators/public.decorator'
import { SkipSignature } from '../../../common/signature/decorators/skip-signature.decorator'
import { CurrentMember, RequireMemberRole, type AuthMember } from '../../member/auth/current-member.decorator'
import { MemberAuthGuard } from '../../member/auth/member-auth.guard'
import { BatchImportDto } from '../batch/batch.dto'
import type { BatchVo } from '../batch/batch.dto'
import { BatchService } from '../batch/batch.service'
import { SupplierService } from '../supplier/supplier.service'

@ApiTags('供应商门户-商品')
@RequireMemberRole('supplier')
@Public()
@SkipSignature()
@UseGuards(MemberAuthGuard)
@Controller('supply/products')
export class SupplyProductController {
  constructor(
    private readonly productService: ProductService,
    private readonly batchService: BatchService,
    private readonly supplierService: SupplierService,
  ) {}

  @ApiOperation({ summary: '创建商品（草稿）' })
  @Post()
  async create(@CurrentMember() member: AuthMember, @Body() dto: ProductSaveDto): Promise<{ id: string }> {
    const supplierId = await this.supplierService.getActiveSupplierId(member.id)
    return { id: await this.productService.create(supplierId, dto) }
  }

  @ApiOperation({ summary: '我的商品分页' })
  @Get()
  async getPage(
    @CurrentMember() member: AuthMember,
    @Query('keyword') keyword?: string,
    @Query('pageNo') pageNo?: string,
    @Query('pageSize') pageSize?: string,
  ): Promise<ManageProductPage> {
    const supplierId = await this.supplierService.getActiveSupplierId(member.id)
    return this.productService.getSupplierPage(supplierId, {
      keyword,
      pageNo: Number(pageNo ?? 1),
      pageSize: Number(pageSize ?? 10),
    })
  }

  @ApiOperation({ summary: '我的商品详情（含各状态卡密计数）' })
  @Get(':id')
  async getOne(@CurrentMember() member: AuthMember, @Param('id', ParseUUIDPipe) id: string): Promise<ManageProductVo> {
    const supplierId = await this.supplierService.getActiveSupplierId(member.id)
    return this.productService.getSupplierOne(supplierId, id)
  }

  @ApiOperation({ summary: '修改商品（兑换字段仅草稿 / 驳回态可改；其余状态修改后置回待审核）' })
  @Put(':id')
  async update(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ProductSaveDto,
  ): Promise<void> {
    const supplierId = await this.supplierService.getActiveSupplierId(member.id)
    await this.productService.update(supplierId, id, dto)
  }

  @ApiOperation({ summary: '提交审核' })
  @Post(':id/submit')
  async submit(@CurrentMember() member: AuthMember, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    const supplierId = await this.supplierService.getActiveSupplierId(member.id)
    await this.productService.submit(supplierId, id)
  }

  @ApiOperation({ summary: '上架（已过审）/ 恢复（暂停态）' })
  @Post(':id/on-sale')
  async putOnSale(@CurrentMember() member: AuthMember, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    const supplierId = await this.supplierService.getActiveSupplierId(member.id)
    await this.productService.putOnSale(supplierId, id)
  }

  @ApiOperation({ summary: '暂停供货（阻止新单，已预留订单继续核对支付）' })
  @Post(':id/pause')
  async pause(@CurrentMember() member: AuthMember, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    const supplierId = await this.supplierService.getActiveSupplierId(member.id)
    await this.productService.pause(supplierId, id)
  }

  @ApiOperation({ summary: '下架（阻止新单且门展不可见，历史订单仍可查）' })
  @Post(':id/take-down')
  async takeDown(@CurrentMember() member: AuthMember, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    const supplierId = await this.supplierService.getActiveSupplierId(member.id)
    await this.productService.takeDown(supplierId, id)
  }

  @ApiOperation({ summary: '导入卡密批次（幂等：同请求号返回原结果；单事务入库，返回统计与失败行号）' })
  @Post(':id/batches')
  async importBatch(
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: BatchImportDto,
  ): Promise<BatchVo> {
    const supplierId = await this.supplierService.getActiveSupplierId(member.id)
    return this.batchService.import(supplierId, id, member.id, dto)
  }

  @ApiOperation({ summary: '批次列表（统计口径，无卡密原文）' })
  @Get(':id/batches')
  async listBatches(@CurrentMember() member: AuthMember, @Param('id', ParseUUIDPipe) id: string): Promise<BatchVo[]> {
    const supplierId = await this.supplierService.getActiveSupplierId(member.id)
    return this.batchService.listByProduct(supplierId, id)
  }
}

/** 分页包装类型（避免 DTO 文件循环引用的轻量别名） */
interface ManageProductPage { list: ManageProductVo[], total: number }
