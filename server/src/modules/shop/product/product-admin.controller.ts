/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 商品运营接口：全状态分页 / 审核定价 / 强管控（权限点 shop:product:review 与 shop:product:manage——商城核心设计 §3.4）
 */
import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common'
import { ApiOperation, ApiTags } from '@nestjs/swagger'

import { ProductReviewDto } from './product.dto'
import type { ManageProductVo } from './product.dto'
import { ProductService } from './product.service'
import { CurrentUser, type AuthUser } from '../../../common/decorators/current-user.decorator'
import { OperateLog } from '../../../common/decorators/operate-log.decorator'
import type { PageResult } from '../../../common/interfaces/page-result.interface'
import { RequirePermissions } from '../../system/permissions'
import type { BatchVo } from '../batch/batch.dto'
import { BatchService } from '../batch/batch.service'
import { SHOP_PERMISSION_CODES } from '../permissions'

@ApiTags('商城运营-商品')
@Controller('shop/products')
export class ProductAdminController {
  constructor(
    private readonly productService: ProductService,
    private readonly batchService: BatchService,
  ) {}

  @ApiOperation({ summary: '商品分页（全状态；关键字 / 状态 / 供应商筛选）' })
  @RequirePermissions(SHOP_PERMISSION_CODES.PRODUCT_REVIEW)
  @Get()
  async getPage(
    @Query('keyword') keyword?: string,
    @Query('status') status?: string,
    @Query('supplierId') supplierId?: string,
    @Query('pageNo') pageNo?: string,
    @Query('pageSize') pageSize?: string,
  ): Promise<PageResult<ManageProductVo>> {
    return this.productService.getAdminPage({
      keyword,
      status,
      supplierId,
      pageNo: Number(pageNo ?? 1),
      pageSize: Number(pageSize ?? 10),
    })
  }

  @ApiOperation({ summary: '审核定价（approved 通过并定价 / rejected 驳回；驳回必填原因）' })
  @OperateLog('商城商品', '审核定价')
  @RequirePermissions(SHOP_PERMISSION_CODES.PRODUCT_REVIEW)
  @Put(':id/review')
  async review(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ProductReviewDto,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    await this.productService.review(id, user.id, dto)
  }

  @ApiOperation({ summary: '强管控：暂停供货' })
  @OperateLog('商城商品', '暂停供货')
  @RequirePermissions(SHOP_PERMISSION_CODES.PRODUCT_MANAGE)
  @Post(':id/pause')
  async pause(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.productService.adminControl(id, 'paused')
  }

  @ApiOperation({ summary: '强管控：下架' })
  @OperateLog('商城商品', '下架')
  @RequirePermissions(SHOP_PERMISSION_CODES.PRODUCT_MANAGE)
  @Post(':id/off-sale')
  async offSale(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.productService.adminControl(id, 'off_sale')
  }

  @ApiOperation({ summary: '批次列表（统计口径，无卡密原文）' })
  @RequirePermissions(SHOP_PERMISSION_CODES.PRODUCT_REVIEW)
  @Get(':id/batches')
  async listBatches(@Param('id', ParseUUIDPipe) id: string): Promise<BatchVo[]> {
    return this.batchService.adminListByProduct(id)
  }
}
