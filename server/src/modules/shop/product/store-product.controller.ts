/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 商城门展公开接口：在售目录与详情（无会话，只回展示字段与库存提示——商城核心设计 §3.1）
 */
import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common'
import { ApiOperation, ApiTags } from '@nestjs/swagger'

import type { StoreProductVo } from './product.dto'
import { ProductService } from './product.service'
import { Public } from '../../../common/decorators/public.decorator'
import type { PageResult } from '../../../common/interfaces/page-result.interface'
import { SkipSignature } from '../../../common/signature/decorators/skip-signature.decorator'

@ApiTags('商城门展')
@Public()
@SkipSignature()
@Controller('store/products')
export class StoreProductController {
  constructor(private readonly productService: ProductService) {}

  @ApiOperation({ summary: '在售目录（分页 + 关键字 + 分类；库存提示为布尔不暴露精确数量）' })
  @Get()
  async getPage(
    @Query('keyword') keyword?: string,
    @Query('category') category?: string,
    @Query('pageNo') pageNo?: string,
    @Query('pageSize') pageSize?: string,
  ): Promise<PageResult<StoreProductVo>> {
    return this.productService.getStorePage(keyword, category, Number(pageNo ?? 1), Number(pageSize ?? 12))
  }

  @ApiOperation({ summary: '商品详情（非在售按不存在处理）' })
  @Get(':id')
  async getOne(@Param('id', ParseUUIDPipe) id: string): Promise<StoreProductVo> {
    return this.productService.getStoreOne(id)
  }
}
