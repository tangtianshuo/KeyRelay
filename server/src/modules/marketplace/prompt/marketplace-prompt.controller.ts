import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common'
import { ApiOperation, ApiTags } from '@nestjs/swagger'

import { OperateLog } from '../../../common/decorators/operate-log.decorator'
import { RequirePermissions } from '../../system/permissions'
import { MARKETPLACE_PERMISSION_CODES } from '../permissions'
import { PromptCreateDto, PromptQueryDto, PromptUpdateDto } from './dto/prompt.dto'
import { MarketplacePromptService } from './marketplace-prompt.service'

@ApiTags('内容商城 - 提示词')
@Controller('marketplace/prompts')
export class MarketplacePromptController {
  constructor(private readonly service: MarketplacePromptService) {}

  @ApiOperation({ summary: '提示词商城分页列表' })
  @RequirePermissions(MARKETPLACE_PERMISSION_CODES.PROMPT_QUERY)
  @Get()
  list(@Query() query: PromptQueryDto) {
    return this.service.listAdmin(query)
  }

  @ApiOperation({ summary: '新建商城提示词' })
  @OperateLog('提示词商城', '新建提示词')
  @RequirePermissions(MARKETPLACE_PERMISSION_CODES.PROMPT_CREATE)
  @Post()
  create(@Body() dto: PromptCreateDto) {
    return this.service.create(dto)
  }

  @ApiOperation({ summary: '更新商城提示词' })
  @OperateLog('提示词商城', '更新提示词')
  @RequirePermissions(MARKETPLACE_PERMISSION_CODES.PROMPT_UPDATE)
  @Put(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PromptUpdateDto) {
    return this.service.update(id, dto)
  }

  @ApiOperation({ summary: '删除商城提示词' })
  @OperateLog('提示词商城', '删除提示词')
  @RequirePermissions(MARKETPLACE_PERMISSION_CODES.PROMPT_DELETE)
  @Delete(':id')
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.service.remove(id)
  }
}
