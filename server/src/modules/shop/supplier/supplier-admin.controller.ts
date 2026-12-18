/*
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 供应商运营接口（v2 报价分发模式）：台账分页与状态管控（暂停 / 恢复 / 拉黑 / 解除——
 * 入驻审核已取消，闸门后移为事后管控）（供应商端重新设计 §7）；状态管控属敏感动作留操作日志
 */
import { Body, Controller, Get, Param, ParseUUIDPipe, Put, Query } from '@nestjs/common'
import { ApiOperation, ApiTags } from '@nestjs/swagger'

import { SupplierSetStatusDto } from './supplier.dto'
import type { SupplierAdminVo } from './supplier.dto'
import { OperateLog } from '../../../common/decorators/operate-log.decorator'
import type { PageResult } from '../../../common/interfaces/page-result.interface'
import { RequirePermissions } from '../../system/permissions'
import { SHOP_PERMISSION_CODES } from '../permissions'
import { SupplierService } from './supplier.service'

@ApiTags('商城运营-供应商管理')
@Controller('shop/suppliers')
export class SupplierAdminController {
  constructor(private readonly supplierService: SupplierService) {}

  @ApiOperation({ summary: '供应商台账分页（关键字匹配编号 / 简称 / 企业名 / 会员昵称；无审核队列）' })
  @RequirePermissions(SHOP_PERMISSION_CODES.SUPPLIER_MANAGE)
  @Get()
  async getPage(
    @Query('keyword') keyword?: string,
    @Query('pageNo') pageNo?: string,
    @Query('pageSize') pageSize?: string,
  ): Promise<PageResult<SupplierAdminVo>> {
    return this.supplierService.getAdminPage(keyword, Number(pageNo ?? 1), Number(pageSize ?? 10))
  }

  @ApiOperation({ summary: '状态管控：suspend 暂停 / resume 恢复 / blacklist 拉黑（联动会员禁用与会话吊销）/ unblacklist 解除' })
  @OperateLog('商城供应商', '状态管控')
  @RequirePermissions(SHOP_PERMISSION_CODES.SUPPLIER_MANAGE)
  @Put(':id/status')
  async setStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SupplierSetStatusDto,
  ): Promise<void> {
    await this.supplierService.setStatus(id, dto)
  }
}
