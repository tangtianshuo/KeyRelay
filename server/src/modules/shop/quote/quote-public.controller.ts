/*
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 报价公开查询接口（大厅唯一合法出口）：白名单 VO——供应商只出编号与简称，
 * 绝不含真名 / 联系方式 / 内部备注（跳单防线是产品设计而非可选项）；未登录可浏览（公开市场）
 */
import { Controller, Get, Query } from '@nestjs/common'
import { ApiOperation, ApiTags } from '@nestjs/swagger'

import type { QuotePublicVo } from './quote.dto'
import { QuoteService } from './quote.service'
import { Public } from '../../../common/decorators/public.decorator'
import type { PageResult } from '../../../common/interfaces/page-result.interface'

@ApiTags('商城公开-报价大厅')
@Public()
@Controller('store/quotes')
export class QuotePublicController {
  constructor(private readonly quoteService: QuoteService) {}

  @ApiOperation({ summary: '报价大厅（白名单字段；筛选模型 / 来源 / 版本 / 折扣区间 / 关键字；折扣最低优先）' })
  @Get()
  async getPublicPage(
    @Query('modelId') modelId?: string,
    @Query('vendor') vendor?: string,
    @Query('sourceType') sourceType?: string,
    @Query('cloudVendor') cloudVendor?: string,
    @Query('region') region?: string,
    @Query('discountMin') discountMin?: string,
    @Query('discountMax') discountMax?: string,
    @Query('keyword') keyword?: string,
    @Query('pageNo') pageNo?: string,
    @Query('pageSize') pageSize?: string,
  ): Promise<PageResult<QuotePublicVo>> {
    return this.quoteService.getPublicPage({
      modelId,
      vendor,
      sourceType,
      cloudVendor,
      region,
      discountMin: discountMin !== undefined && discountMin !== '' ? Number(discountMin) : undefined,
      discountMax: discountMax !== undefined && discountMax !== '' ? Number(discountMax) : undefined,
      keyword,
      pageNo: Number(pageNo ?? 1),
      pageSize: Number(pageSize ?? 20),
    })
  }
}
