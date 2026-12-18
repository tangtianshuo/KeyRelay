/*
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 运营询价接口：跟进队列 / 详情（含买家联系方式——敏感动作留操作日志）/ 状态推进 / 关闭 /
 * 交付填 key（权限点 shop:inquiry:manage——报价大厅与询价单设计 §5.2）
 */
import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common'
import { ApiOperation, ApiTags } from '@nestjs/swagger'

import { InquiryAdvanceDto, InquiryCloseDto, InquiryDeliverDto } from './inquiry.dto'
import type { InquiryAdminVo } from './inquiry.dto'
import { InquiryService } from './inquiry.service'
import { CurrentUser, type AuthUser } from '../../../common/decorators/current-user.decorator'
import { OperateLog } from '../../../common/decorators/operate-log.decorator'
import { businessError } from '../../../common/exceptions/business-error'
import type { PageResult } from '../../../common/interfaces/page-result.interface'
import { RequirePermissions } from '../../system/permissions'
import { ShopErrorCode } from '../error-codes'
import { SHOP_PERMISSION_CODES } from '../permissions'

@ApiTags('商城运营-询价跟进')
@Controller('shop/inquiries')
export class InquiryAdminController {
  constructor(private readonly inquiryService: InquiryService) {}

  @ApiOperation({ summary: '跟进队列分页（状态筛选；关键字匹配模型 / 联系方式 / 公司名 / 会员昵称；最久未动优先）' })
  @RequirePermissions(SHOP_PERMISSION_CODES.INQUIRY_MANAGE)
  @Get()
  async getPage(
    @Query('status') status?: string,
    @Query('keyword') keyword?: string,
    @Query('pageNo') pageNo?: string,
    @Query('pageSize') pageSize?: string,
  ): Promise<PageResult<InquiryAdminVo>> {
    return this.inquiryService.getAdminPage({
      status,
      keyword,
      pageNo: Number(pageNo ?? 1),
      pageSize: Number(pageSize ?? 10),
    })
  }

  @ApiOperation({ summary: '询价详情（含买家联系方式——查看即敏感动作，留操作日志）' })
  @OperateLog('商城询价', '查看询价详情')
  @RequirePermissions(SHOP_PERMISSION_CODES.INQUIRY_MANAGE)
  @Get(':id')
  async getDetail(@Param('id', ParseUUIDPipe) id: string): Promise<InquiryAdminVo> {
    const detail = await this.inquiryService.getAdminDetail(id)
    if (!detail) {
      throw businessError(ShopErrorCode.INQUIRY_NOT_EXISTS.message, { code: ShopErrorCode.INQUIRY_NOT_EXISTS })
    }
    return detail
  }

  @ApiOperation({ summary: '状态推进：contacted / quoted / paid / completed（沿链前进校验）' })
  @OperateLog('商城询价', '状态推进')
  @RequirePermissions(SHOP_PERMISSION_CODES.INQUIRY_MANAGE)
  @Put(':id/status')
  async advance(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InquiryAdvanceDto,
  ): Promise<void> {
    await this.inquiryService.advance(id, dto)
  }

  @ApiOperation({ summary: '关闭询价单（流失原因必填；已交付不可关闭）' })
  @OperateLog('商城询价', '关闭询价单')
  @RequirePermissions(SHOP_PERMISSION_CODES.INQUIRY_MANAGE)
  @Put(':id/close')
  async close(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InquiryCloseDto,
  ): Promise<void> {
    await this.inquiryService.close(id, dto)
  }

  @ApiOperation({ summary: '交付填 key（多 key 换行分隔；同事务加密落单 + paid→delivered 条件更新防重复交付）' })
  @OperateLog('商城询价', '交付询价单')
  @RequirePermissions(SHOP_PERMISSION_CODES.INQUIRY_MANAGE)
  @Post(':id/deliver')
  async deliver(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InquiryDeliverDto,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    await this.inquiryService.deliver(id, user.id, dto)
  }
}
