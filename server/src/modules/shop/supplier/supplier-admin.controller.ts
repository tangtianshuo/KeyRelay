/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 供应商运营接口：分页查询与入驻审核（管理端权限点 shop:supplier:review——商城核心设计 §3.4）
 */
import { Body, Controller, Get, Param, ParseUUIDPipe, Put, Query } from '@nestjs/common'
import { ApiOperation, ApiTags } from '@nestjs/swagger'

import { SupplierReviewDto } from './supplier.dto'
import type { SupplierAdminVo } from './supplier.dto'
import { CurrentUser, type AuthUser } from '../../../common/decorators/current-user.decorator'
import { OperateLog } from '../../../common/decorators/operate-log.decorator'
import type { PageResult } from '../../../common/interfaces/page-result.interface'
import { RequirePermissions } from '../../system/permissions'
import { SHOP_PERMISSION_CODES } from '../permissions'
import { SupplierService } from './supplier.service'

@ApiTags('商城运营-供应商')
@Controller('shop/suppliers')
export class SupplierAdminController {
  constructor(private readonly supplierService: SupplierService) {}

  @ApiOperation({ summary: '供应商分页（关键字匹配展示名 / 会员昵称）' })
  @RequirePermissions(SHOP_PERMISSION_CODES.SUPPLIER_REVIEW)
  @Get()
  async getPage(
    @Query('keyword') keyword?: string,
    @Query('pageNo') pageNo?: string,
    @Query('pageSize') pageSize?: string,
  ): Promise<PageResult<SupplierAdminVo>> {
    return this.supplierService.getAdminPage(keyword, Number(pageNo ?? 1), Number(pageSize ?? 10))
  }

  @ApiOperation({ summary: '入驻审核（approved 通过 / rejected 驳回 / disabled 停用；后两者必填原因）' })
  @OperateLog('商城供应商', '入驻审核')
  @RequirePermissions(SHOP_PERMISSION_CODES.SUPPLIER_REVIEW)
  @Put(':id/review')
  async review(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SupplierReviewDto,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    await this.supplierService.review(id, user.id, dto)
  }
}
