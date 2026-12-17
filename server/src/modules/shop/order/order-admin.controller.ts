/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 订单运营接口：分页查询 / 详情与事件时间线 / 支付异常列表 / sweep 手动触发 / 工单处理（商城核心设计 §3.4）
 */
import { Body, Controller, Get, Param, ParseUUIDPipe, Put, Query, Res } from '@nestjs/common'
import { ApiOperation, ApiTags } from '@nestjs/swagger'
import type { Response } from 'express'

import type { AdminOrderVo, EventVo } from './order.dto'
import { OrderService } from './order.service'
import { CurrentUser, type AuthUser } from '../../../common/decorators/current-user.decorator'
import { OperateLog } from '../../../common/decorators/operate-log.decorator'
import type { PageResult } from '../../../common/interfaces/page-result.interface'
import { RequirePermissions } from '../../system/permissions'
import { CaseRefundDto, CaseRejectDto } from '../case/case.dto'
import { CaseService, type AdminCaseRow } from '../case/case.service'
import { SHOP_PERMISSION_CODES } from '../permissions'

@ApiTags('商城运营-订单')
@Controller('shop')
export class OrderAdminController {
  constructor(
    private readonly orderService: OrderService,
    private readonly caseService: CaseService,
  ) {}

  @ApiOperation({ summary: '订单分页（关键字 = 订单号；状态筛选）' })
  @RequirePermissions(SHOP_PERMISSION_CODES.ORDER_QUERY)
  @Get('orders')
  async getPage(
    @Query('keyword') keyword?: string,
    @Query('status') status?: string,
    @Query('pageNo') pageNo?: string,
    @Query('pageSize') pageSize?: string,
  ): Promise<PageResult<AdminOrderVo>> {
    return this.orderService.getAdminPage(keyword, status, Number(pageNo ?? 1), Number(pageSize ?? 10))
  }

  @ApiOperation({ summary: '供货对账导出（CSV；无卡密字段）' })
  @OperateLog('商城订单', '对账导出')
  @RequirePermissions(SHOP_PERMISSION_CODES.ORDER_EXPORT)
  @Get('orders/export')
  async exportCsv(@Res({ passthrough: true }) res: Response): Promise<{ filename: string, content: string }> {
    const result = await this.orderService.exportCsv()
    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`)
    return result
  }

  @ApiOperation({ summary: '订单详情（含事件时间线）' })
  @RequirePermissions(SHOP_PERMISSION_CODES.ORDER_QUERY)
  @Get('orders/:id')
  async getOne(@Param('id', ParseUUIDPipe) id: string): Promise<{ order: AdminOrderVo, events: EventVo[] }> {
    return this.orderService.getAdminOne(id)
  }

  @ApiOperation({ summary: '支付异常列表（核对不符 / 结果不明 / 长时间预留）' })
  @RequirePermissions(SHOP_PERMISSION_CODES.ORDER_QUERY)
  @Get('anomalies')
  async getAnomalies(
    @Query('pageNo') pageNo?: string,
    @Query('pageSize') pageSize?: string,
  ): Promise<PageResult<AdminOrderVo>> {
    return this.orderService.getAnomalies(Number(pageNo ?? 1), Number(pageSize ?? 10))
  }

  @ApiOperation({ summary: '售后工单分页（状态筛选）' })
  @RequirePermissions(SHOP_PERMISSION_CODES.CASE_HANDLE)
  @Get('cases')
  async getCases(
    @Query('status') status?: string,
    @Query('pageNo') pageNo?: string,
    @Query('pageSize') pageSize?: string,
  ): Promise<PageResult<AdminCaseRow>> {
    return this.caseService.getAdminPage(status, Number(pageNo ?? 1), Number(pageSize ?? 10))
  }

  @ApiOperation({ summary: '登记退款并结单（人工渠道退款后凭据登记；卡密停用不回库、订单置已退款）' })
  @OperateLog('商城售后', '登记退款')
  @RequirePermissions(SHOP_PERMISSION_CODES.CASE_HANDLE)
  @Put('cases/:id/refund')
  async confirmRefund(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CaseRefundDto,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    await this.caseService.confirmRefund(id, user.id, dto.refundChannelNo, dto.note)
  }

  @ApiOperation({ summary: '驳回工单（核实码有效等情形）' })
  @OperateLog('商城售后', '驳回工单')
  @RequirePermissions(SHOP_PERMISSION_CODES.CASE_HANDLE)
  @Put('cases/:id/reject')
  async reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CaseRejectDto,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    await this.caseService.reject(id, user.id, dto.note)
  }
}
