import {
  BadGatewayException, BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get,
  Headers, HttpException, Logger, NotFoundException, Post, Put, Req, Res, ServiceUnavailableException, UnauthorizedException, UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator'
import type { Request, Response } from 'express'
import { readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { DataSource } from 'typeorm'

import { CurrentMember, type AuthMember } from './current-member.decorator'
import { LoginMemberDto, LogoutMemberDto, RefreshTokenDto, RegisterMemberDto } from './dto/open-member.dto'
import { MemberAuthGuard } from './member-auth.guard'
import { MemberAuthService } from './member-auth.service'
import { MemberTokenService } from './member-token.service'
import { NovaDwgService } from './nova-dwg.service'
import { NovaIdempotency } from './nova-idempotency'
import { NovaNewApiService, quotaExhausted } from './nova-new-api.service'
import { Public } from '../../../common/decorators/public.decorator'
import { RateLimit } from '../../../common/rate-limit/rate-limit.decorator'
import { SkipSignature } from '../../../common/signature/decorators/skip-signature.decorator'
import { getClientInfo } from '../../../common/utils/client-info'
import { AppEntity } from '../../appcenter/entities/app.entity'
import { OnlineOrderCreateDto, OnlineOrderQueryDto } from '../../subscription/open/dto/open-order.dto'
import { OrderService } from '../../subscription/order/order.service'
import { PlanService } from '../../subscription/plan/plan.service'
import { SubscriptionService } from '../../subscription/sub/subscription.service'

const scopes = ['sidebar', 'canvas'] as const
type Scope = typeof scopes[number]
interface MemberConfig { scope: Scope, revision: number, instructions: string }

class QuotaExhausted extends Error {}

class SaveConfig {
  @IsIn(scopes)
  scope: Scope

  @IsInt()
  @Min(1)
  revision: number

  @IsString()
  @MaxLength(2000)
  instructions: string
}

class GenerateRequest {
  @IsIn(scopes)
  scope: Scope

  @IsIn(['text', 'image'])
  kind: 'text' | 'image'

  @IsString()
  @MaxLength(500000) // CAD→CAD 会把整份 DXF 文本并入提示词，真实户型约 40 万字符
  prompt: string

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(4)
  @IsString({ each: true })
  references?: string[]

  @IsOptional()
  @IsString()
  @MaxLength(40000)
  systemPrompt?: string

  @IsOptional()
  @IsIn(['cad-script'])
  output?: 'cad-script'

  @IsOptional()
  @IsString()
  @Matches(/^[\w./:-]{1,128}$/)
  model?: string
}

@Public()
@SkipSignature()
@RateLimit({ appKeyFrom: 'header', limit: 600 })
@Controller('open/nova')
export class NovaController {
  private readonly logger = new Logger(NovaController.name)
  // 令牌过期后的自动重试可能与已受理的生成重复，按会员 + 请求 ID 去重。
  private readonly idempotency = new NovaIdempotency()

  constructor(
    private readonly auth: MemberAuthService,
    private readonly tokens: MemberTokenService,
    private readonly db: DataSource,
    private readonly plans: PlanService,
    private readonly orders: OrderService,
    private readonly subscriptions: SubscriptionService,
    private readonly newApi: NovaNewApiService,
    private readonly dwg: NovaDwgService,
  ) {}

  private async app(appKey: string) {
    if (!appKey || appKey !== process.env.NOVA_APP_KEY) throw new NotFoundException()
    const app = await this.db.getRepository(AppEntity).findOneBy({ appKey, status: 'enabled' })
    if (!app) throw new NotFoundException()
    return app
  }

  private async activeApp(member: AuthMember) {
    const app = await this.app(member.appKey)
    const session = member.refreshTokenHash && await this.tokens.findActiveByHash(member.refreshTokenHash)
    if (!session || session.memberId !== member.id || session.appId !== app.id) {
      throw new UnauthorizedException('AppHub 登录已失效，请重新登录')
    }
    return app
  }

  @Post('login')
  async login(@Headers('x-app-key') key: string, @Body() dto: LoginMemberDto, @Req() req: Request) {
    await this.app(key)
    if (dto.type !== 'password') throw new BadRequestException('此登录入口仅支持 AppHub 账号密码')
    return this.auth.login(dto, key, getClientInfo(req))
  }

  @Post('register')
  async register(@Headers('x-app-key') key: string, @Body() dto: RegisterMemberDto, @Req() req: Request) {
    await this.app(key)
    if (dto.type !== 'password') throw new BadRequestException('此注册入口仅支持 AppHub 账号密码')
    return this.auth.register(dto, key, getClientInfo(req))
  }

  @Get('plans')
  @UseGuards(MemberAuthGuard)
  async listPlans(@CurrentMember() member: AuthMember) {
    await this.activeApp(member)
    return this.plans.listOnShelf(member.appKey)
  }

  @Post('order/create')
  @UseGuards(MemberAuthGuard)
  async createOrder(@CurrentMember() member: AuthMember, @Body() dto: OnlineOrderCreateDto) {
    await this.activeApp(member)
    return this.orders.createOnlineOrder(member, dto)
  }

  @Post('order/query')
  @UseGuards(MemberAuthGuard)
  async queryOrder(@CurrentMember() member: AuthMember, @Body() dto: OnlineOrderQueryDto) {
    const app = await this.activeApp(member)
    const order = await this.orders.queryOnlineOrderStatus(member, dto.orderNo)
    if (order.status === 'paid') {
      const entitlement = await this.subscriptions.getIntrospectSegment(member.id, member.appKey)
      if (entitlement.subscribed) {
        await this.configs(app.id, member.id)
      }
    }
    return order
  }

  @Post('refresh')
  async refresh(@Headers('x-app-key') key: string, @Body() dto: RefreshTokenDto, @Req() req: Request) {
    await this.app(key)
    return this.auth.refresh(dto.refreshToken, key, getClientInfo(req))
  }

  @Post('logout')
  @UseGuards(MemberAuthGuard)
  async logout(@CurrentMember() member: AuthMember, @Body() dto: LogoutMemberDto, @Req() req: Request) {
    await this.activeApp(member)
    if (this.tokens.hashRefreshToken(dto.refreshToken) !== member.refreshTokenHash) {
      throw new BadRequestException('会话与登出凭据不匹配')
    }
    return this.auth.logout(member.id, dto.refreshToken, member.appKey, getClientInfo(req))
  }

  private async requireSubscription(member: AuthMember) {
    const app = await this.activeApp(member)
    const entitlement = await this.subscriptions.getIntrospectSegment(member.id, member.appKey)
    if (!entitlement.subscribed) throw new ForbiddenException('请先开通或续订 NovaCanvas 订阅')
    return app
  }

  private async configs(appId: string, memberId: string): Promise<MemberConfig[]> {
    const keys = [appId, memberId]
    const select = 'SELECT scope, revision, instructions FROM nova_member_config WHERE app_id = $1 AND member_id = $2 ORDER BY scope'
    const existing = await this.db.query<MemberConfig[]>(select, keys)
    if (existing.length === scopes.length) return existing
    await this.db.query(
      'INSERT INTO nova_member_config (app_id, member_id, scope) VALUES ($1, $2, \'sidebar\'), ($1, $2, \'canvas\') ON CONFLICT DO NOTHING',
      keys,
    )
    return this.db.query<MemberConfig[]>(select, keys)
  }

  @Get('config')
  @UseGuards(MemberAuthGuard)
  async config(@CurrentMember() member: AuthMember) {
    const app = await this.activeApp(member)
    const identity = await this.auth.introspect(member.id, member.appKey)
    const configs = identity.subscription.subscribed ? await this.configs(app.id, member.id) : []
    const wallet = identity.subscription.subscribed ? await this.newApi.balance(app.id, member.id) : undefined
    const models = identity.subscription.subscribed ? await this.newApi.memberModels(app.id, member.id) : undefined
    return { ...identity, configs, wallet, ...(models ? { models } : {}) }
  }

  @Put('config')
  @UseGuards(MemberAuthGuard)
  async save(@CurrentMember() member: AuthMember, @Body() dto: SaveConfig) {
    const app = await this.requireSubscription(member)
    const [saved] = await this.db.query<MemberConfig[]>(
      `WITH saved AS (UPDATE nova_member_config SET instructions = $1::varchar,
         revision = revision + CASE WHEN instructions = $1::varchar THEN 0 ELSE 1 END,
         updated_at = CASE WHEN instructions = $1::varchar THEN updated_at ELSE now() END
       WHERE app_id = $2 AND member_id = $3 AND scope = $4 AND revision = $5
       RETURNING scope, revision, instructions) SELECT * FROM saved`,
      [dto.instructions.trim(), app.id, member.id, dto.scope, dto.revision],
    )
    if (!saved) throw new ConflictException('配置已变更，请重新读取后再保存')
    return saved
  }

  @Get('agent')
  @UseGuards(MemberAuthGuard)
  async agent(@CurrentMember() member: AuthMember) {
    const app = await this.requireSubscription(member)
    const { model, models } = await this.codexProvider(app.id, member.id)
    return { model, models }
  }

  private async codexProvider(appId: string, memberId: string, requestedModel?: string) {
    const access = await this.newApi.access(appId, memberId, 'llm', requestedModel)
    if (access) {
      const model = access.model ?? access.agent
      if (!model) throw new ForbiddenException('当前套餐未包含侧边栏 Agent')
      return { base: access.base, key: access.key, model, models: access.models ?? [model] }
    }
    const base = process.env.NOVA_CODEX_BASE_URL
    const key = process.env.NOVA_CODEX_API_KEY
    const model = process.env.NOVA_CODEX_MODEL
    if (!base || !key || !model) throw new ServiceUnavailableException('AppHub 尚未配置 NOVA Agent 服务')
    return { base, key, model, models: [model] }
  }

  @Post('agent/responses')
  @RateLimit({ appKeyFrom: 'header', limit: 1200 })
  @UseGuards(MemberAuthGuard)
  async agentResponses(@CurrentMember() member: AuthMember, @Body() body: Record<string, unknown>, @Res() response: Response) {
    const app = await this.requireSubscription(member)
    const requestedModel = typeof body?.model === 'string' && /^[\w./:-]{1,128}$/.test(body.model) ? body.model : undefined
    const { base, key, model } = await this.codexProvider(app.id, member.id, requestedModel)
    if (!body || !Array.isArray(body.input)) throw new BadRequestException('无效的 NOVA Agent 请求')
    const [{ instructions }] = (await this.configs(app.id, member.id)).filter(profile => profile.scope === 'sidebar')
    const request: Record<string, unknown> = { ...body, model, store: false }
    request.instructions = [
      body.instructions,
      instructions,
      'Your user-facing name in NOVA Canvas is NOVA Agent.',
    ].filter(value => typeof value === 'string' && value).join('\n\n')
    const cancel = new AbortController()
    const onClose = () => cancel.abort()
    response.once('close', onClose)
    try {
      const upstream = await fetch(base.replace(/\/$/, '') + '/responses', {
        method: 'POST', redirect: 'error',
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
        signal: AbortSignal.any([cancel.signal, AbortSignal.timeout(180_000)]),
      })
      if (!upstream.ok || !upstream.body) {
        if (upstream.status === 401) this.newApi.invalidateTokenKey(app.id, member.id)
        let detail = ''
        try {
          detail = upstream.body ? await upstream.text() : ''
        }
        catch { /* 上游可能已中断响应体 */ }
        if (quotaExhausted(upstream.status, detail.slice(0, 2000))) throw new HttpException('AI 额度不足，请续订后继续。', 402)
        throw new BadGatewayException('NOVA Agent 服务返回 HTTP ' + upstream.status)
      }
      response.setHeader('Content-Type', upstream.headers.get('content-type') ?? 'application/json')
      response.setHeader('Cache-Control', 'no-store')
      response.setHeader('X-Accel-Buffering', 'no')
      response.flushHeaders()
      await pipeline(Readable.fromWeb(upstream.body), response)
    }
    catch (error) {
      if (response.headersSent || response.destroyed) response.destroy()
      else if (error instanceof HttpException) throw error
      else throw new BadGatewayException('无法连接 NOVA Agent 服务')
    }
    finally { response.off('close', onClose) }
  }

  @Post('generate')
  @UseGuards(MemberAuthGuard)
  async generate(
    @CurrentMember() member: AuthMember,
    @Headers('x-nova-request-id') requestId: string,
    @Body() dto: GenerateRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const key = typeof requestId === 'string' && /^[\w-]{1,64}$/.test(requestId) ? member.id + ':' + requestId : undefined
    return key
      ? this.idempotency.run(key, () => this.executeGenerate(member, dto, res))
      : this.executeGenerate(member, dto, res)
  }

  private async executeGenerate(member: AuthMember, dto: GenerateRequest, res: Response) {
    const app = await this.requireSubscription(member)
    const config = (await this.configs(app.id, member.id)).find(config => config.scope === dto.scope)!
    const capability = dto.kind === 'image' ? 'image' : 'llm'
    const access = await this.newApi.access(app.id, member.id, capability, dto.model)
    const key = access?.key ?? process.env.NOVA_AI_API_KEY
    const base = access?.base ?? process.env.NOVA_AI_BASE_URL
    const model = access
      ? (access.model ?? access[dto.kind])
      : dto.kind === 'image' ? process.env.NOVA_AI_IMAGE_MODEL : process.env.NOVA_AI_TEXT_MODEL
    if (access && !model) throw new ForbiddenException('当前套餐未包含此 AI 能力')
    if (!key || !base || !model) throw new ServiceUnavailableException('AppHub 尚未启用此 AI 能力')
    if (!dto.prompt.trim()) throw new BadRequestException('请输入生成要求')
    const references = (dto.references ?? []).map((value) => {
      const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value)
      if (!match || match[2].length > 6_000_000) throw new BadRequestException('参考图格式或大小超出限制')
      return { url: value, mime: 'image/' + match[1], buffer: Buffer.from(match[2], 'base64') }
    })
    let endpoint = '/chat/completions'
    let body: string | FormData
    if (dto.kind === 'text') {
      const content = references.length ? [{ type: 'text', text: dto.prompt }, ...references.map(ref => ({ type: 'image_url', image_url: { url: ref.url } }))] : dto.prompt
      const system = [config.instructions, dto.systemPrompt].filter(Boolean).join('\n\n')
      body = JSON.stringify({
        model,
        // 文本补齐在真实户型上可能接近网关的 100 秒静默上限（Cloudflare 524）。
        // 让上游以 SSE 流式返回、由本服务在内存中拼装完整性一次返回，避免长时间无字节。
        stream: true,
        // CAD 增量类请求的输出是结构化数据，不需要长推理；按需关闭可把生成时间压回窗口内。
        ...(process.env.NOVA_TEXT_THINKING === 'off' ? { thinking: { type: 'disabled' } } : {}),
        ...(process.env.NOVA_TEXT_BODY_EXTRA ? JSON.parse(process.env.NOVA_TEXT_BODY_EXTRA) : {}),
        ...(dto.output === 'cad-script' ? { response_format: { type: 'json_object' } } : {}),
        messages: [
          ...(system ? [{ role: 'system', content: system }] : []),
          { role: 'user', content },
        ],
      })
    }
    else {
      const prompt = [config.instructions, dto.prompt].filter(Boolean).join('\n\n')
      endpoint = references.length ? '/images/edits' : '/images/generations'
      if (references.length && model === 'MiniMax-H3-Image') {
        body = JSON.stringify({
          model, prompt, images: references.map(ref => ({ image_url: ref.url })), n: 1, response_format: 'b64_json',
        })
      }
      else if (references.length) {
        const form = new FormData()
        form.set('model', model)
        form.set('prompt', prompt)
        form.set('response_format', 'b64_json')
        references.forEach((ref, i) => form.append('image[]', new Blob([new Uint8Array(ref.buffer)], { type: ref.mime }), `reference-${i}.${ref.mime.split('/')[1]}`))
        body = form
      }
      else body = JSON.stringify({ model, prompt, size: '1024x1024', n: 1, response_format: 'b64_json' })
    }
    const controller = new AbortController()
    const cancel = () => controller.abort()
    res.once('close', cancel)
    let upstreamStatus: number | undefined
    try {
      const upstream = await fetch(base.replace(/\/$/, '') + endpoint, {
        method: 'POST',
        redirect: 'error',
        headers: { Authorization: 'Bearer ' + key, ...(typeof body === 'string' ? { 'Content-Type': 'application/json' } : {}) },
        body,
        // 图片生成较慢，给 290 秒；CAD 文本补齐的耗时主要来自上游推理 token（实测 250–300 秒），
        // 给 420 秒，客户端在 450 秒处放弃，服务端先超时才能返回可读错误。
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(dto.kind === 'image' ? 290_000 : 420_000)]),
      })
      upstreamStatus = upstream.status
      if (!upstream.ok) {
        let detail = ''
        try {
          detail = await upstream.text()
        }
        catch { /* 上游可能已中断响应体 */ }
        if (quotaExhausted(upstream.status, detail.slice(0, 2000))) throw new QuotaExhausted()
        this.logger.warn(`Upstream AI ${upstream.status}: ${detail.slice(0, 400)}`)
        throw new Error('Upstream AI request failed')
      }
      const contentType = upstream.headers.get('content-type') ?? ''
      if (dto.kind === 'text' && contentType.includes('text/event-stream') && upstream.body) {
        // 流式分片在内存中拼装；客户端仍拿到一次完整结果。
        const output = await readStreamedText(upstream.body)
        if (!output.trim()) throw new Error('Empty AI result')
        return { result: output }
      }
      const data = await upstream.json() as { data?: { b64_json?: string }[], choices?: { message?: { content?: string } }[] }
      const output = dto.kind === 'image' ? data.data?.[0]?.b64_json : data.choices?.[0]?.message?.content
      if (typeof output !== 'string' || !output.trim()) throw new Error('Empty AI result')
      if (dto.kind === 'text') return { result: output }
      if (!/^[A-Za-z0-9+/]+={0,2}$/.test(output)) throw new Error('Invalid image encoding')
      const bytes = Buffer.from(output, 'base64')
      const mime = bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
        ? 'png'
        : bytes.subarray(0, 3).toString('hex') === 'ffd8ff'
          ? 'jpeg'
          : bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP' ? 'webp' : null
      if (!mime) throw new Error('Unrecognized image format')
      return { result: 'data:image/' + mime + ';base64,' + output }
    }
    catch (error) {
      if (!controller.signal.aborted) {
        this.logger.warn(`Canvas AI ${endpoint} failed (upstream HTTP ${upstreamStatus ?? 'unavailable'})`)
      }
      if (error instanceof QuotaExhausted) throw new HttpException('AI 额度不足，请续订后继续。', 402)
      throw new BadGatewayException('AI 服务暂时无法完成请求')
    }
    finally {
      res.off('close', cancel)
    }
  }

  @UseGuards(MemberAuthGuard)
  @UseInterceptors(FileInterceptor('file', { dest: tmpdir(), limits: { fileSize: 60 * 1024 * 1024 } }))
  @Post('dwg/import')
  async importDwg(
    @CurrentMember() member: AuthMember,
    @UploadedFile() file?: { path?: string, buffer?: Buffer },
  ) {
    try {
      await this.activeApp(member)
      const bytes = file?.path ? await readFile(file.path) : file?.buffer
      if (!bytes?.length) {
        throw new BadRequestException('缺少待导入的 DWG 文件')
      }
      const res = await this.dwg.importDwg(bytes)
      if (res.busy) throw new ServiceUnavailableException(res.message)
      return res
    }
    finally {
      if (file?.path) await rm(file.path, { force: true }).catch(() => {})
    }
  }

  @UseGuards(MemberAuthGuard)
  @UseInterceptors(FileInterceptor('file', { dest: tmpdir(), limits: { fileSize: 60 * 1024 * 1024 } }))
  @Post('dwg/export')
  async exportDwg(
    @CurrentMember() member: AuthMember,
    @UploadedFile() file?: { path?: string, buffer?: Buffer },
  ) {
    try {
      await this.activeApp(member)
      const bytes = file?.path ? await readFile(file.path) : file?.buffer
      if (!bytes?.length) {
        throw new BadRequestException('缺少待导出的 DXF 文件')
      }
      const res = await this.dwg.exportDwg(bytes.toString('utf8'))
      if (res.busy) throw new ServiceUnavailableException(res.message)
      return res
    }
    finally {
      if (file?.path) await rm(file.path, { force: true }).catch(() => {})
    }
  }
}

// 上游 SSE：只拼接 delta.content（忽略 reasoning_content、心跳与非 JSON 行）。
async function readStreamedText(stream: ReadableStream<Uint8Array>) {
  const decoder = new TextDecoder()
  let buffer = ''
  let output = ''
  for await (const chunk of stream) {
    buffer += decoder.decode(chunk as Uint8Array, { stream: true })
    let index: number
    while ((index = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, index).trim()
      buffer = buffer.slice(index + 1)
      if (!line.startsWith('data:')) continue
      const payload = line.slice(5).trim()
      if (!payload || payload === '[DONE]') continue
      try {
        const choice = JSON.parse(payload)?.choices?.[0]
        const piece = choice?.delta?.content ?? choice?.message?.content
        if (typeof piece === 'string') output += piece
        else if (Array.isArray(piece)) output += piece.map((part: unknown) => typeof part === 'string' ? part : (part as { text?: string })?.text ?? '').join('')
      }
      catch { /* 心跳或非 JSON 分片 */ }
    }
  }
  return output
}
