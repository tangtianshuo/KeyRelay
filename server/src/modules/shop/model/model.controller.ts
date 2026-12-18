/*
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 模型库运营接口：管理员维护报价引用的模型字典（权限点 shop:model:manage）
 */
import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common'
import { ApiOperation, ApiTags } from '@nestjs/swagger'

import { ModelCreateDto, ModelUpdateDto } from './model.dto'
import type { ModelAdminVo } from './model.dto'
import { OperateLog } from '../../../common/decorators/operate-log.decorator'
import type { PageResult } from '../../../common/interfaces/page-result.interface'
import { RequirePermissions } from '../../system/permissions'
import { SHOP_PERMISSION_CODES } from '../permissions'
import { ModelService } from './model.service'

@ApiTags('商城运营-模型库')
@Controller('shop/models')
export class ModelController {
  constructor(private readonly modelService: ModelService) {}

  @ApiOperation({ summary: '模型分页（关键字匹配厂商 / 标识 / 展示名）' })
  @RequirePermissions(SHOP_PERMISSION_CODES.MODEL_MANAGE)
  @Get()
  async getPage(
    @Query('keyword') keyword?: string,
    @Query('pageNo') pageNo?: string,
    @Query('pageSize') pageSize?: string,
  ): Promise<PageResult<ModelAdminVo>> {
    return this.modelService.getAdminPage(keyword, Number(pageNo ?? 1), Number(pageSize ?? 10))
  }

  @ApiOperation({ summary: '新增模型（同厂商同标识唯一）' })
  @OperateLog('商城模型库', '新增模型')
  @RequirePermissions(SHOP_PERMISSION_CODES.MODEL_MANAGE)
  @Post()
  async create(@Body() dto: ModelCreateDto): Promise<ModelAdminVo> {
    return this.modelService.create(dto)
  }

  @ApiOperation({ summary: '更新模型（展示名 / 状态；下架后新报价不可引用）' })
  @OperateLog('商城模型库', '更新模型')
  @RequirePermissions(SHOP_PERMISSION_CODES.MODEL_MANAGE)
  @Put(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ModelUpdateDto,
  ): Promise<void> {
    await this.modelService.update(id, dto)
  }
}
