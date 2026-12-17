import {
  Body, Controller, Delete, ForbiddenException, Get, Headers, NotFoundException, Param, ParseUUIDPipe, Post, Query, StreamableFile, UnauthorizedException, UploadedFiles, UseGuards, UseInterceptors,
} from '@nestjs/common'
import { FileFieldsInterceptor } from '@nestjs/platform-express'
import { ApiOperation, ApiTags } from '@nestjs/swagger'
import { InjectRepository } from '@nestjs/typeorm'
import { Type } from 'class-transformer'
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator'
import type { Repository } from 'typeorm'

import { Public } from '../../../common/decorators/public.decorator'
import { RateLimit } from '../../../common/rate-limit/rate-limit.decorator'
import { SkipSignature } from '../../../common/signature/decorators/skip-signature.decorator'
import { AppEntity } from '../../appcenter/entities/app.entity'
import { CurrentMember, type AuthMember } from '../../member/auth/current-member.decorator'
import { MemberAuthGuard } from '../../member/auth/member-auth.guard'
import { MemberTokenService } from '../../member/auth/member-token.service'
import { SubscriptionService } from '../../subscription/sub/subscription.service'
import { PublishSharedAssetDto, SharedAssetQueryDto, type UploadedAssetFile } from '../asset/dto/shared-asset.dto'
import { MarketplaceSharedAssetService } from '../asset/marketplace-shared-asset.service'
import { MarketplaceCanvasService } from '../canvas/marketplace-canvas.service'
import { MarketplacePromptService } from '../prompt/marketplace-prompt.service'

const SHARED_ASSET_UPLOAD_INTERCEPTOR = FileFieldsInterceptor(
  [
    { name: 'payload', maxCount: 1 },
    { name: 'cover', maxCount: 1 },
  ],
  { limits: { fileSize: 16 * 1024 * 1024 }, defParamCharset: 'utf8' },
)

class OpenMarketplaceQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  keyword?: string

  @IsOptional()
  @IsString()
  @MaxLength(64)
  category?: string

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number = 20
}

@Public()
@SkipSignature()
@RateLimit({ appKeyFrom: 'header', limit: 600 })
@ApiTags('NOVA 开放接口 - 内容商城')
@Controller('open/nova/marketplace')
export class OpenMarketplaceController {
  constructor(
    @InjectRepository(AppEntity)
    private readonly appRepo: Repository<AppEntity>,
    private readonly tokens: MemberTokenService,
    private readonly subscriptions: SubscriptionService,
    private readonly promptService: MarketplacePromptService,
    private readonly canvasService: MarketplaceCanvasService,
    private readonly sharedAssetService: MarketplaceSharedAssetService,
  ) {}

  private async verifySubscribedMember(appKeyHeader: string, member: AuthMember): Promise<AppEntity> {
    const key = appKeyHeader || member.appKey
    if (!key || key !== process.env.NOVA_APP_KEY || member.appKey !== key) {
      throw new NotFoundException()
    }
    const app = await this.appRepo.findOneBy({ appKey: key, status: 'enabled' })
    if (!app) throw new NotFoundException()

    const session = member.refreshTokenHash && await this.tokens.findActiveByHash(member.refreshTokenHash)
    if (!session || session.memberId !== member.id || session.appId !== app.id) {
      throw new UnauthorizedException('AppHub 登录已失效，请重新登录')
    }

    const entitlement = await this.subscriptions.getIntrospectSegment(member.id, key)
    if (!entitlement.subscribed) {
      throw new ForbiddenException('请先开通或续订 NovaCanvas 订阅后使用商城内容')
    }
    return app
  }

  @ApiOperation({ summary: '终端获取已上架提示词列表' })
  @UseGuards(MemberAuthGuard)
  @Get('prompts')
  async listPrompts(
    @Headers('x-app-key') appKey: string,
    @CurrentMember() member: AuthMember,
    @Query() query: OpenMarketplaceQueryDto,
  ) {
    const app = await this.verifySubscribedMember(appKey, member)
    return this.promptService.listPublished(app.id, query)
  }

  @ApiOperation({ summary: '记录终端引入提示词次数' })
  @UseGuards(MemberAuthGuard)
  @Post('prompts/:id/use')
  async usePrompt(
    @Headers('x-app-key') appKey: string,
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const app = await this.verifySubscribedMember(appKey, member)
    await this.promptService.incrementUseCount(app.id, id)
    return { ok: true }
  }

  @ApiOperation({ summary: '终端获取已上架画布模板列表' })
  @UseGuards(MemberAuthGuard)
  @Get('canvases')
  async listCanvases(
    @Headers('x-app-key') appKey: string,
    @CurrentMember() member: AuthMember,
    @Query() query: OpenMarketplaceQueryDto,
  ) {
    const app = await this.verifySubscribedMember(appKey, member)
    return this.canvasService.listPublished(app.id, query)
  }

  @ApiOperation({ summary: '终端获取画布模板封面图' })
  @UseGuards(MemberAuthGuard)
  @Get('canvases/:id/cover')
  async getCanvasCover(
    @Headers('x-app-key') appKey: string,
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    const app = await this.verifySubscribedMember(appKey, member)
    const { stream, mimeType } = await this.canvasService.getPublishedCoverStream(app.id, id)
    return new StreamableFile(stream, { type: mimeType })
  }

  @ApiOperation({ summary: '终端下载画布流程 ZIP（不含实体文件）并递增引入次数' })
  @UseGuards(MemberAuthGuard)
  @Get('canvases/:id/download')
  async downloadCanvas(
    @Headers('x-app-key') appKey: string,
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    const app = await this.verifySubscribedMember(appKey, member)
    const { stream, fileName } = await this.canvasService.downloadPublishedZip(app.id, id)
    const encoded = encodeURIComponent(fileName)
    return new StreamableFile(stream, {
      type: 'application/zip',
      disposition: `attachment; filename="canvas.zip"; filename*=UTF-8''${encoded}`,
    })
  }

  @ApiOperation({ summary: '终端获取公共共享资产列表（图片 / 3D 场景）' })
  @UseGuards(MemberAuthGuard)
  @Get('assets')
  async listAssets(
    @Headers('x-app-key') appKey: string,
    @CurrentMember() member: AuthMember,
    @Query() query: SharedAssetQueryDto,
  ) {
    const app = await this.verifySubscribedMember(appKey, member)
    return this.sharedAssetService.listPublished(app.id, member.id, query)
  }

  @ApiOperation({ summary: '终端发布图片或 3D 场景到公共云端共享库' })
  @RateLimit({ appKeyFrom: 'header', limit: 30 })
  @UseGuards(MemberAuthGuard)
  @UseInterceptors(SHARED_ASSET_UPLOAD_INTERCEPTOR)
  @Post('assets')
  async publishAsset(
    @Headers('x-app-key') appKey: string,
    @CurrentMember() member: AuthMember,
    @Body() dto: PublishSharedAssetDto,
    @UploadedFiles() files?: { payload?: UploadedAssetFile[], cover?: UploadedAssetFile[] },
  ) {
    const app = await this.verifySubscribedMember(appKey, member)
    const authorName = `用户${member.id.replace(/-/g, '').slice(0, 6)}`
    return this.sharedAssetService.publish(
      app.id,
      { id: member.id, name: authorName },
      dto,
      files?.payload?.[0],
      files?.cover?.[0],
    )
  }

  @ApiOperation({ summary: '终端获取共享资产封面图' })
  @UseGuards(MemberAuthGuard)
  @Get('assets/:id/cover')
  async getAssetCover(
    @Headers('x-app-key') appKey: string,
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    const app = await this.verifySubscribedMember(appKey, member)
    const { stream, mimeType } = await this.sharedAssetService.getCoverStream(app.id, id)
    return new StreamableFile(stream, { type: mimeType })
  }

  @ApiOperation({ summary: '终端下载共享资产实体内容并递增引用次数' })
  @UseGuards(MemberAuthGuard)
  @Get('assets/:id/payload')
  async downloadAssetPayload(
    @Headers('x-app-key') appKey: string,
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    const app = await this.verifySubscribedMember(appKey, member)
    const { stream, mimeType, fileName } = await this.sharedAssetService.downloadPayloadStream(app.id, id)
    const encoded = encodeURIComponent(fileName)
    return new StreamableFile(stream, {
      type: mimeType,
      disposition: `attachment; filename="asset"; filename*=UTF-8''${encoded}`,
    })
  }

  @ApiOperation({ summary: '作者撤回自己发布的公共共享资产' })
  @UseGuards(MemberAuthGuard)
  @Delete('assets/:id')
  async deleteAsset(
    @Headers('x-app-key') appKey: string,
    @CurrentMember() member: AuthMember,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const app = await this.verifySubscribedMember(appKey, member)
    await this.sharedAssetService.removeByAuthor(app.id, id, member.id)
    return { ok: true }
  }
}
