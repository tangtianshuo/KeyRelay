import {
  Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query, StreamableFile, UploadedFiles, UseInterceptors,
} from '@nestjs/common'
import { FileFieldsInterceptor } from '@nestjs/platform-express'
import { ApiOperation, ApiTags } from '@nestjs/swagger'

import { OperateLog } from '../../../common/decorators/operate-log.decorator'
import { SkipSignature } from '../../../common/signature/decorators/skip-signature.decorator'
import { RequirePermissions } from '../../system/permissions'
import { MARKETPLACE_PERMISSION_CODES } from '../permissions'
import { CanvasCreateDto, CanvasQueryDto, CanvasUpdateDto } from './dto/canvas.dto'
import type { UploadedFile } from './dto/canvas.dto'
import { MarketplaceCanvasService } from './marketplace-canvas.service'

const UPLOAD_INTERCEPTOR = FileFieldsInterceptor(
  [
    { name: 'file', maxCount: 1 },
    { name: 'cover', maxCount: 1 },
  ],
  { limits: { fileSize: 20 * 1024 * 1024 }, defParamCharset: 'utf8' },
)

@ApiTags('内容商城 - 画布')
@Controller('marketplace/canvases')
export class MarketplaceCanvasController {
  constructor(private readonly service: MarketplaceCanvasService) {}

  @ApiOperation({ summary: '画布商城分页列表' })
  @RequirePermissions(MARKETPLACE_PERMISSION_CODES.CANVAS_QUERY)
  @Get()
  list(@Query() query: CanvasQueryDto) {
    return this.service.listAdmin(query)
  }

  @ApiOperation({ summary: '上传新建画布模板（自动剥离实体文件，仅保留节点流程与提示词）' })
  @SkipSignature()
  @OperateLog('画布商城', '上传画布模板')
  @RequirePermissions(MARKETPLACE_PERMISSION_CODES.CANVAS_CREATE)
  @UseInterceptors(UPLOAD_INTERCEPTOR)
  @Post()
  create(
    @Body() dto: CanvasCreateDto,
    @UploadedFiles() files?: { file?: UploadedFile[], cover?: UploadedFile[] },
  ) {
    return this.service.create(dto, files?.file?.[0], files?.cover?.[0])
  }

  @ApiOperation({ summary: '更新画布模板（支持替换流程 ZIP 与封面）' })
  @SkipSignature()
  @OperateLog('画布商城', '更新画布模板')
  @RequirePermissions(MARKETPLACE_PERMISSION_CODES.CANVAS_UPDATE)
  @UseInterceptors(UPLOAD_INTERCEPTOR)
  @Put(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CanvasUpdateDto,
    @UploadedFiles() files?: { file?: UploadedFile[], cover?: UploadedFile[] },
  ) {
    return this.service.update(id, dto, files?.file?.[0], files?.cover?.[0])
  }

  @ApiOperation({ summary: '删除画布模板' })
  @OperateLog('画布商城', '删除画布模板')
  @RequirePermissions(MARKETPLACE_PERMISSION_CODES.CANVAS_DELETE)
  @Delete(':id')
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.service.remove(id)
  }

  @ApiOperation({ summary: '获取画布模板封面图' })
  @RequirePermissions(MARKETPLACE_PERMISSION_CODES.CANVAS_QUERY)
  @Get(':id/cover')
  async cover(@Param('id', ParseUUIDPipe) id: string): Promise<StreamableFile> {
    const { stream, mimeType } = await this.service.getAdminCoverStream(id)
    return new StreamableFile(stream, { type: mimeType })
  }

  @ApiOperation({ summary: '下载已清洗的画布流程 ZIP' })
  @RequirePermissions(MARKETPLACE_PERMISSION_CODES.CANVAS_QUERY)
  @Get(':id/download')
  async download(@Param('id', ParseUUIDPipe) id: string): Promise<StreamableFile> {
    const { stream, fileName } = await this.service.getAdminZipStream(id)
    const encoded = encodeURIComponent(fileName)
    return new StreamableFile(stream, {
      type: 'application/zip',
      disposition: `attachment; filename="canvas.zip"; filename*=UTF-8''${encoded}`,
    })
  }
}
