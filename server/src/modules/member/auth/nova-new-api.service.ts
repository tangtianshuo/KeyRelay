import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common'
import type { OnApplicationShutdown } from '@nestjs/common'
import { createHmac } from 'node:crypto'
import { DataSource, type EntityManager } from 'typeorm'

import { AppEntity } from '../../appcenter/entities/app.entity'
import type { OrderEntity } from '../../subscription/entities/order.entity'
import { SubPlanEntity } from '../../subscription/entities/sub-plan.entity'
import { SubscriptionEntity } from '../../subscription/entities/subscription.entity'

export interface NovaModelGroup { name: string, models: string[] }
export interface NovaMemberModels {
  imageGroup: string | null
  llmGroup: string | null
  image: string[]
  llm: string[]
  defaultImage: string | null
  defaultLlm: string | null
}
interface PlanModels { imageGroup?: string, llmGroup?: string, agent?: string, text?: string, image?: string }
type Plan = PlanModels & { quota: number }
interface Auth { Authorization: string, 'New-Api-User'?: string }
type Access = PlanModels & { base: string, key: string, model?: string, models?: string[] }
interface ChannelSummary { id: number, group?: string, models?: string, status: number }
interface WalletAccount { id: number, username: string, quota: number, used_quota?: number, status: number }
export interface Wallet { amount: number, unit: 'credits', limit?: number | null }
interface Page<T> { items: T[] | null }
interface Token { id: number, name: string }
interface Credit { order_id: string, quota: string, adjustment_started_at: Date | null }

export interface NovaWalletSnapshot {
  status: 'ready' | 'missing' | 'disabled' | 'unavailable'
  balance: number | null
  used: number | null
  credited: number
  pending: number
  reconciliation: number
}

export interface NovaCreditReconciliation {
  orderId: string
  status: 'credited' | 'pending'
}

class NewApiRejection extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}

/** 判断上游 AI 网关的失败是否属于会员额度耗尽，供生成链路返回可识别错误。 */
export function quotaExhausted(status: number, detail: string): boolean {
  if (status === 402) return true
  return /额度不足|额度已用|积分不足|余额不足|quota[^.]{0,24}(insufficient|exceeded|exhausted)|insufficient[_\s]*quota|insufficient[\w\s]{0,24}quota|balance[^.]{0,12}insufficient/i.test(detail)
}

@Injectable()
export class NovaNewApiService implements OnApplicationShutdown {
  private readonly logger = new Logger(NovaNewApiService.name)
  private readonly credentials = new Map<string, { user: number, auth: Auth, until: number }>()
  private readonly logins = new Map<string, Promise<Auth>>()
  private readonly walletAccounts = new Map<string, { account: WalletAccount, until: number }>()
  private readonly tokenKeys = new Map<string, { key: string, until: number }>()
  private readonly tokenKeyLoads = new Map<string, Promise<string>>()
  private readonly faults = new Map<string, number>()
  private groupCache?: { until: number, groups: NovaModelGroup[] }

  constructor(private readonly db: DataSource) {}

  /**
   * 退出前主动登出钱包会话：New API 同一账号只允许一个有效会话，
   * 保留到下次启动会持续返回 AUTH_SESSION_LIMIT，最长等待会话过期。
   */
  async onApplicationShutdown(): Promise<void> {
    const base = this.origin
    const entries = [...this.credentials.values()]
    this.credentials.clear()
    if (!base || !entries.length) return
    await Promise.all(entries.map(({ auth }) => fetch(base + '/api/user/logout', {
      headers: { ...auth },
      redirect: 'error',
      signal: AbortSignal.timeout(3000),
    }).catch(() => undefined)))
  }

  private get origin() { return process.env.NOVA_NEW_API_URL?.replace(/\/+$/, '') }

  private plan(id: string): Plan | undefined {
    return (JSON.parse(process.env.NOVA_NEW_API_PLANS ?? '{}') as Record<string, Plan>)[id]
  }

  supportsPlanContent(appKey: string): boolean {
    return Boolean(this.origin && process.env.NOVA_APP_KEY && appKey === process.env.NOVA_APP_KEY)
  }

  planContent(plan: SubPlanEntity): { imageGroup: string | null, llmGroup: string | null, image: string | null, agent: string | null } {
    const defaults = plan.novaModelsConfigured ? undefined : this.plan(plan.id)
    return {
      imageGroup: plan.novaImageGroup ?? defaults?.imageGroup ?? null,
      llmGroup: plan.novaLlmGroup ?? defaults?.llmGroup ?? null,
      image: plan.novaImageModel ?? defaults?.image ?? null,
      agent: plan.novaAgentModel ?? defaults?.agent ?? null,
    }
  }

  async listGroups(forceRefresh = false): Promise<NovaModelGroup[]> {
    if (!forceRefresh && this.groupCache && this.groupCache.until > Date.now()) {
      return this.groupCache.groups
    }
    const base = this.origin
    const admin = this.adminAuth()
    if (!base || !admin) throw new ServiceUnavailableException('AppHub 尚未配置 New API')
    try {
      const rawGroups = await this.call<unknown>(base, '/api/group/', admin, undefined, 10_000)
      const map = new Map<string, Set<string>>()
      if (Array.isArray(rawGroups)) {
        for (const item of rawGroups) {
          if (typeof item === 'string' && /^[\w.-]{1,64}$/.test(item)) map.set(item, new Set())
        }
      }
      for (let page = 0; page < 10; page++) {
        const res = await this.call<Page<ChannelSummary> | ChannelSummary[]>(base, `/api/channel/?p=${page}&page_size=100`, admin, undefined, 10_000)
        const items = Array.isArray(res) ? res : (res?.items ?? [])
        for (const ch of items) {
          if (!ch || ch.status !== 1) continue
          const chGroups = (ch.group ?? '').split(',').map(s => s.trim()).filter(s => /^[\w.-]{1,64}$/.test(s))
          const chModels = (ch.models ?? '').split(',').map(s => s.trim()).filter(s => /^[\w./:-]{1,128}$/.test(s))
          for (const g of chGroups) {
            if (!map.has(g)) map.set(g, new Set())
            const set = map.get(g)!
            for (const m of chModels) set.add(m)
          }
        }
        if (items.length < 100) break
      }
      const groups: NovaModelGroup[] = [...map.entries()]
        .map(([name, set]) => ({ name, models: [...set].sort((a, b) => a.localeCompare(b)) }))
        .sort((a, b) => a.name.localeCompare(b.name))
      this.groupCache = { until: Date.now() + 30_000, groups }
      return groups
    }
    catch {
      throw new ServiceUnavailableException('无法读取 New API 分组列表，请稍后重试')
    }
  }

  private async resolvePlanModels(plan: PlanModels): Promise<NovaMemberModels> {
    const groups = (plan.imageGroup || plan.llmGroup) ? await this.listGroups() : []
    const byName = new Map(groups.map(group => [group.name, group.models]))
    const image = plan.imageGroup
      ? [...(byName.get(plan.imageGroup) ?? [])]
      : (plan.image ? [plan.image] : [])
    const llm = plan.llmGroup
      ? [...(byName.get(plan.llmGroup) ?? [])]
      : [...new Set([plan.agent, plan.text].filter((m): m is string => Boolean(m)))]
    const defaultImage = (plan.image && image.includes(plan.image)) ? plan.image : (image[0] ?? null)
    const defaultLlm = (plan.agent && llm.includes(plan.agent))
      ? plan.agent
      : (plan.text && llm.includes(plan.text)) ? plan.text : (llm[0] ?? null)
    return {
      imageGroup: plan.imageGroup ?? null,
      llmGroup: plan.llmGroup ?? null,
      image,
      llm,
      defaultImage,
      defaultLlm,
    }
  }

  private async loadSubscriptionPlanModels(appId: string, memberId: string): Promise<PlanModels | null> {
    const subscription = await this.db.getRepository(SubscriptionEntity).findOneBy({ appId, memberId })
    if (!subscription || subscription.expireAt.getTime() <= Date.now()) return null
    const defaults = this.plan(subscription.planId)
    const saved = await this.db.getRepository(SubPlanEntity).findOne({
      where: { id: subscription.planId, appId },
      withDeleted: true,
    })
    const content = saved ? this.planContent(saved) : defaults
    return {
      imageGroup: content?.imageGroup ?? undefined,
      llmGroup: content?.llmGroup ?? undefined,
      image: content?.image ?? undefined,
      agent: content?.agent ?? undefined,
      text: defaults?.text,
    }
  }

  async memberModels(appId: string, memberId: string): Promise<NovaMemberModels | null> {
    if (!this.origin) return null
    try {
      const plan = await this.loadSubscriptionPlanModels(appId, memberId)
      if (!plan) return null
      return await this.resolvePlanModels(plan)
    }
    catch {
      return null
    }
  }

  async listEnabledModels(): Promise<string[]> {
    const base = this.origin
    const admin = this.adminAuth()
    if (!base || !admin) throw new ServiceUnavailableException('AppHub 尚未配置 New API')
    try {
      const models = await this.call<unknown>(base, '/api/channel/models_enabled', admin, undefined, 10_000)
      if (!Array.isArray(models)) throw new Error('Invalid New API model list')
      return [...new Set(models.filter((model): model is string =>
        typeof model === 'string' && /^[\w./:-]{1,128}$/.test(model),
      ))].sort((a, b) => a.localeCompare(b))
    }
    catch {
      throw new ServiceUnavailableException('无法读取 New API 已启用模型，请稍后重试')
    }
  }

  private adminAuth(): Auth | undefined {
    const key = process.env.NOVA_NEW_API_ADMIN_TOKEN
    const user = process.env.NOVA_NEW_API_ADMIN_USER_ID
    if (!key) return undefined
    return { Authorization: 'Bearer ' + key, ...(user ? { 'New-Api-User': user } : {}) }
  }

  validatePurchase(appKey: string, planId: string) {
    if (!this.supportsPlanContent(appKey)) return
    try {
      this.quota(planId)
    }
    catch {
      throw new ServiceUnavailableException('此套餐暂未配置 AI 能力，请联系支持')
    }
  }

  private quota(planId: string): number {
    const quota = this.plan(planId)?.quota
    if (!quota || !Number.isSafeInteger(quota) || quota < 0) throw new Error('Missing wallet quota for Nova plan ' + planId)
    return quota
  }

  async recordCredit(manager: EntityManager, order: OrderEntity): Promise<void> {
    if (!this.origin || !process.env.NOVA_APP_KEY) return
    const app = await manager.getRepository(AppEntity).findOneBy({ id: order.appId, appKey: process.env.NOVA_APP_KEY })
    if (!app) return
    const quota = this.quota(order.planId)
    await manager.query(`
      INSERT INTO nova_wallet_credit (order_id, app_id, member_id, quota)
      VALUES ($1, $2, $3, $4) ON CONFLICT (order_id) DO NOTHING
    `, [order.id, order.appId, order.memberId, quota])
  }

  async preparePaidOrder(appId: string, memberId: string): Promise<void> {
    if (!this.origin || !process.env.NOVA_APP_KEY) return
    try {
      const app = await this.db.getRepository(AppEntity).findOneBy({ id: appId, appKey: process.env.NOVA_APP_KEY, status: 'enabled' })
      if (app) await this.access(appId, memberId)
    }
    catch {
      // Paid order remains committed. Pending credits are retried on the next account or AI request.
    }
  }

  async balance(appId: string, memberId: string): Promise<Wallet | null | undefined> {
    if (!this.origin) return undefined
    try {
      const limit = await this.creditLimit(appId, memberId)
      const amount = await this.withWallet(appId, memberId, async ({ readQuota }) => {
        return this.toCredits(await readQuota())
      }, { freshAccount: true })
      return { amount, unit: 'credits', limit }
    }
    catch {
      return null
    }
  }

  /** 本周期额度上限（积分）：取部署配置中套餐的充值额度，未配置时返回 null。 */
  async creditLimit(appId: string, memberId: string): Promise<number | null> {
    if (!this.origin) return null
    const subscription = await this.db.getRepository(SubscriptionEntity).findOneBy({ appId, memberId })
    if (!subscription) return null
    try {
      return this.toCredits(this.quota(subscription.planId))
    }
    catch {
      return null
    }
  }

  async walletSnapshot(memberId: string, allowedAppIds: string[] | null): Promise<NovaWalletSnapshot | null> {
    const base = this.origin
    const appKey = process.env.NOVA_APP_KEY
    if (!base || !appKey) return null
    const app = await this.db.getRepository(AppEntity).findOneBy({ appKey })
    if (!app || (allowedAppIds && !allowedAppIds.includes(app.id))) return null

    const where = { appId: app.id, memberId }
    const [subscribed, [credits]] = await Promise.all([
      this.db.getRepository(SubscriptionEntity).existsBy(where),
      this.db.query<Pick<NovaWalletSnapshot, 'credited' | 'pending' | 'reconciliation'>[]>(`
        SELECT count(*) FILTER (WHERE credited_at IS NOT NULL)::int AS credited,
               count(*) FILTER (WHERE credited_at IS NULL AND adjustment_started_at IS NULL)::int AS pending,
               count(*) FILTER (WHERE credited_at IS NULL AND adjustment_started_at IS NOT NULL)::int AS reconciliation
        FROM nova_wallet_credit WHERE app_id = $1 AND member_id = $2
      `, [app.id, memberId]),
    ])
    if (!subscribed && !credits.credited && !credits.pending && !credits.reconciliation) return null

    const snapshot: NovaWalletSnapshot = { ...credits, status: 'unavailable', balance: null, used: null }
    const admin = this.adminAuth()
    const secret = process.env.NOVA_NEW_API_ACCOUNT_SECRET
    if (!admin || !secret || Buffer.byteLength(secret) < 32) return snapshot

    try {
      const derive = this.walletIdentity(secret, app.id, memberId)
      const account = await this.findWalletAccount(base, admin, 'nw_' + derive('user').slice(0, 17), 8000)
      if (!account) return { ...snapshot, status: 'missing' }
      if (account.status !== 1) return { ...snapshot, status: 'disabled' }
      return {
        ...snapshot,
        status: 'ready',
        balance: this.toCredits(account.quota),
        used: account.used_quota === undefined ? null : this.toCredits(account.used_quota),
      }
    }
    catch {
      return snapshot
    }
  }

  async reconcileCredit(memberId: string, orderId: string, action: 'credited' | 'retry', allowedAppIds: string[] | null): Promise<NovaCreditReconciliation> {
    const appKey = process.env.NOVA_APP_KEY
    const app = appKey ? await this.db.getRepository(AppEntity).findOneBy({ appKey }) : null
    if (!app || (allowedAppIds && !allowedAppIds.includes(app.id))) throw new ForbiddenException('无权操作该会员的充值记录')
    const [credit] = await this.db.query<{ credited_at: Date | null, adjustment_started_at: Date | null }[]>(
      'SELECT credited_at, adjustment_started_at FROM nova_wallet_credit WHERE order_id = $1 AND app_id = $2 AND member_id = $3',
      [orderId, app.id, memberId],
    )
    if (!credit) throw new NotFoundException('未找到该充值记录')
    if (credit.credited_at) return { orderId, status: 'credited' }
    if (!credit.adjustment_started_at) return { orderId, status: 'pending' }
    if (action === 'credited') {
      // 运营确认额度实际已到账：只补记状态，不再调用 New API。
      await this.db.query('UPDATE nova_wallet_credit SET credited_at = now() WHERE order_id = $1 AND credited_at IS NULL', [orderId])
      return { orderId, status: 'credited' }
    }
    // 运营确认额度未到账：清除处理标记，下次账户或 AI 请求会重新尝试充值。
    await this.db.query('UPDATE nova_wallet_credit SET adjustment_started_at = NULL WHERE order_id = $1 AND credited_at IS NULL', [orderId])
    return { orderId, status: 'pending' }
  }

  private toCredits(raw: number): number {
    const rate = Number(process.env.NOVA_NEW_API_QUOTA_PER_CREDIT ?? 5000)
    if (!Number.isSafeInteger(raw) || !Number.isSafeInteger(rate) || rate <= 0) throw new Error('Invalid wallet conversion')
    return Number(BigInt(Math.max(0, raw)) * 100n / BigInt(rate)) / 100
  }

  private walletIdentity(secret: string, appId: string, memberId: string) {
    const identity = JSON.stringify([appId, memberId])
    return (purpose: string) => createHmac('sha256', secret).update(purpose + ':' + identity).digest('hex')
  }

  /** 清除指定会员已缓存的 New API Token Key（例如上游返回 401 时触发自愈重载）。 */
  invalidateTokenKey(appId: string, memberId: string): void {
    const secret = process.env.NOVA_NEW_API_ACCOUNT_SECRET
    if (!secret || Buffer.byteLength(secret) < 32) return
    const username = 'nw_' + this.walletIdentity(secret, appId, memberId)('user').slice(0, 17)
    const prefix = username + ':'
    for (const cacheKey of this.tokenKeys.keys()) {
      if (cacheKey.startsWith(prefix)) this.tokenKeys.delete(cacheKey)
    }
    this.walletAccounts.delete(username)
  }

  private resolveTokenKey(
    base: string,
    username: string,
    name: string,
    login: () => Promise<Auth>,
    createBody: Record<string, unknown>,
  ): Promise<string> {
    const cacheKey = username + ':' + name
    const cached = this.tokenKeys.get(cacheKey)
    if (cached && cached.until > Date.now()) return Promise.resolve(cached.key)
    const pending = this.tokenKeyLoads.get(cacheKey)
    if (pending) return pending
    const load = (async () => {
      const auth = await login()
      const findToken = async () => (await this.call<Page<Token>>(base, '/api/token/search?keyword=' + name, auth)).items?.find(token => token.name === name)
      let token = await findToken()
      if (!token) {
        await this.call(base, '/api/token/', auth, createBody)
        token = await findToken()
      }
      if (!token) throw new Error('Missing issued New API token')
      const { key } = await this.call<{ key: string }>(base, '/api/token/' + token.id + '/key', auth, {})
      if (!key) throw new Error('Missing New API token secret')
      if (this.tokenKeys.size >= 2000) this.tokenKeys.clear()
      this.tokenKeys.set(cacheKey, { key, until: Date.now() + 10 * 60_000 })
      return key
    })()
    const clear = () => {
      if (this.tokenKeyLoads.get(cacheKey) === load) this.tokenKeyLoads.delete(cacheKey)
    }
    void load.then(clear, clear)
    this.tokenKeyLoads.set(cacheKey, load)
    return load
  }

  async access(appId: string, memberId: string, capability?: 'image' | 'llm' | 'agent' | 'text', requestedModel?: string): Promise<Access | undefined> {
    if (!this.origin) return undefined
    return this.withWallet(appId, memberId, async ({ base, username, plan, login, derive }) => {
      const normalized = capability === 'agent' || capability === 'text' ? 'llm' : capability
      const targetGroup = normalized === 'image' ? plan.imageGroup : normalized === 'llm' ? plan.llmGroup : undefined
      if (normalized && targetGroup) {
        const resolved = await this.resolvePlanModels(plan)
        const allowedModels = normalized === 'image' ? resolved.image : resolved.llm
        if (!allowedModels.length) throw new ForbiddenException('当前套餐分组下暂无可用模型')
        if (requestedModel && !allowedModels.includes(requestedModel)) {
          throw new BadRequestException('所选模型不在当前套餐分组中')
        }
        const selectedModel = requestedModel ?? (normalized === 'image' ? resolved.defaultImage : resolved.defaultLlm) ?? allowedModels[0]
        const name = 'nv_' + derive('group:' + targetGroup + ':' + JSON.stringify(allowedModels)).slice(0, 17)
        const key = await this.resolveTokenKey(base, username, name, login, {
          name,
          group: targetGroup,
          expired_time: -1,
          unlimited_quota: true,
          model_limits_enabled: true,
          model_limits: allowedModels.join(','),
        })
        return {
          ...plan,
          image: normalized === 'image' ? selectedModel : plan.image,
          agent: normalized === 'llm' ? selectedModel : plan.agent,
          text: normalized === 'llm' ? selectedModel : plan.text,
          model: selectedModel,
          models: allowedModels,
          base: base + '/v1',
          key,
        }
      }

      const legacyKey = capability === 'llm' ? 'agent' : capability
      if (legacyKey && !plan[legacyKey]) throw new ForbiddenException('当前套餐未包含此 AI 能力')
      const models = [...new Set([plan.agent, plan.text, plan.image].filter((model): model is string => Boolean(model)))].sort()
      if (!models.length || models.some(model => model.includes(','))) throw new Error('Invalid New API model mapping')
      if (requestedModel && !models.includes(requestedModel)) {
        throw new BadRequestException('所选模型不在当前套餐中')
      }
      const selectedModel = requestedModel ?? (legacyKey ? plan[legacyKey] : undefined)
      const name = 'nv_' + derive('models:' + JSON.stringify(models)).slice(0, 17)
      const key = await this.resolveTokenKey(base, username, name, login, {
        name,
        expired_time: -1,
        unlimited_quota: true,
        model_limits_enabled: true,
        model_limits: models.join(','),
      })
      return { ...plan, model: selectedModel, models: selectedModel ? [selectedModel] : models, base: base + '/v1', key }
    })
  }

  private async withWallet<T>(appId: string, memberId: string, operation: (wallet: {
    base: string
    username: string
    plan: PlanModels
    login: () => Promise<Auth>
    readQuota: () => Promise<number>
    derive: (purpose: string) => string
  }) => Promise<T>, options?: { freshAccount?: boolean }): Promise<T> {
    try {
      const base = this.origin
      const secret = process.env.NOVA_NEW_API_ACCOUNT_SECRET
      const admin = this.adminAuth()
      if (!base || !secret || Buffer.byteLength(secret) < 32 || !admin) throw new Error('Missing New API configuration')
      const subscription = await this.db.getRepository(SubscriptionEntity).findOneBy({ appId, memberId })
      if (!subscription || subscription.expireAt.getTime() <= Date.now()) {
        throw new ForbiddenException('订阅已到期，请续订后继续使用 AI 能力')
      }
      const defaults = this.plan(subscription.planId)
      const saved = await this.db.getRepository(SubPlanEntity).findOne({
        where: { id: subscription.planId, appId },
        withDeleted: true,
      })
      const content = saved ? this.planContent(saved) : defaults
      const plan: PlanModels = {
        imageGroup: content?.imageGroup ?? undefined,
        llmGroup: content?.llmGroup ?? undefined,
        image: content?.image ?? undefined,
        agent: content?.agent ?? undefined,
        text: defaults?.text,
      }

      const derive = this.walletIdentity(secret, appId, memberId)
      const username = 'nw_' + derive('user').slice(0, 17)
      const password = derive('password')

      // 非实时余额查询且已有缓存账户时，先做一次无锁快检：若无待入账充值，直接跳过 advisory lock 与 /api/user/search，避免高频 AI 轮次触发 New API 管理接口限流。
      if (!options?.freshAccount) {
        const cachedAccount = this.walletAccounts.get(username)
        if (cachedAccount && cachedAccount.until > Date.now()) {
          const pendingCredits = await this.db.query<Credit[]>(`
            SELECT order_id, quota, adjustment_started_at FROM nova_wallet_credit
            WHERE app_id = $1 AND member_id = $2 AND credited_at IS NULL LIMIT 1
          `, [appId, memberId])
          if (!pendingCredits || pendingCredits.length === 0) {
            return await operation({
              base,
              username,
              plan,
              derive,
              login: () => this.login(base, cachedAccount.account, password),
              readQuota: async () => (await this.getWalletAccount(base, admin, username)).quota,
            })
          }
        }
      }

      const runner = this.db.createQueryRunner()
      await runner.connect()
      let locked = false
      try {
        await runner.query('SET lock_timeout = \'8s\'')
        await runner.query('SELECT pg_advisory_lock(hashtextextended($1, 0))', [username])
        locked = true
        const manager = runner.manager
        const account = await this.getWalletAccount(base, admin, username, password)
        const credits = await manager.query<Credit[]>(`
          SELECT order_id, quota, adjustment_started_at FROM nova_wallet_credit
          WHERE app_id = $1 AND member_id = $2 AND credited_at IS NULL ORDER BY order_id
        `, [appId, memberId])
        for (const credit of credits) {
          await this.adjustBalance(manager, base, admin, account.id, credit)
        }
        if (this.walletAccounts.size >= 2000) this.walletAccounts.clear()
        this.walletAccounts.set(username, { account, until: Date.now() + 5 * 60_000 })
        return await operation({
          base,
          username,
          plan,
          derive,
          login: () => this.login(base, account, password),
          readQuota: async () => credits.length
            ? (await this.getWalletAccount(base, admin, username)).quota
            : account.quota,
        })
      }
      finally {
        try {
          if (locked) await runner.query('SELECT pg_advisory_unlock(hashtextextended($1, 0))', [username])
          await runner.query('RESET lock_timeout')
        }
        finally {
          await runner.release()
        }
      }
    }
    catch (error) {
      if (error instanceof ForbiddenException || error instanceof BadRequestException) throw error
      this.logger.warn('Nova New API wallet unavailable (' + (error instanceof Error ? error.message : 'unknown error') + ')')
      throw new ServiceUnavailableException('AI 服务暂时不可用，请稍后重试')
    }
  }

  private async findWalletAccount(base: string, admin: Auth, username: string, timeout?: number): Promise<WalletAccount | undefined> {
    const users = await this.call<Page<WalletAccount>>(base, '/api/user/search?keyword=' + encodeURIComponent(username), admin, undefined, timeout)
    return users.items?.find(user => user.username === username)
  }

  private async getWalletAccount(base: string, admin: Auth, username: string, password?: string): Promise<WalletAccount> {
    let account = await this.findWalletAccount(base, admin, username)
    if (!account && password) {
      await this.call(base, '/api/user/', admin, { username, password, role: 1 })
      account = await this.findWalletAccount(base, admin, username)
    }
    if (!account || !Number.isSafeInteger(account.id) || account.id <= 0 || account.status !== 1) {
      throw new Error('New API wallet account unavailable')
    }
    return account
  }

  private login(base: string, account: WalletAccount, password: string): Promise<Auth> {
    const { username, id } = account
    const cached = this.credentials.get(username)
    if (cached?.user === id && cached.until > Date.now()) return Promise.resolve(cached.auth)
    // New API 同一账号只允许一个有效会话，并发登录会互相挤掉并返回 AUTH_SESSION_LIMIT，这里合并同一账号的在途登录。
    const pending = this.logins.get(username)
    if (pending) return pending
    const attempt = this.authenticate(base, account, password)
    const clear = () => {
      if (this.logins.get(username) === attempt) this.logins.delete(username)
    }
    void attempt.then(clear, clear)
    this.logins.set(username, attempt)
    return attempt
  }

  private async authenticate(base: string, account: WalletAccount, password: string): Promise<Auth> {
    const { username, id } = account
    let login
    try {
      login = await this.loginCall(base, { username, password })
    }
    catch (error) {
      // 旧会话恰好与新会话交接时会短暂返回 AUTH_SESSION_LIMIT(409)，稍等重试一次即可。
      if (!(error instanceof NewApiRejection) || error.status !== 409) throw error
      await new Promise(resolve => setTimeout(resolve, 1500))
      login = await this.loginCall(base, { username, password })
    }
    const user = login.user?.id ?? login.id
    if (user !== id || !login.access_token) throw new Error('New API wallet login failed')
    const auth = { Authorization: 'Bearer ' + login.access_token, 'New-Api-User': String(user) }
    if (this.credentials.size >= 1000) this.credentials.clear()
    // 复用 token 到 New API 声明的过期时间：固定 60 秒缓存会在会话仍有效时反复登录，被会话上限拒绝。
    const lifetime = typeof login.access_expires_at === 'number' ? login.access_expires_at * 1000 - Date.now() : 0
    this.credentials.set(username, { user, auth, until: Date.now() + Math.max(30_000, lifetime) })
    return auth
  }

  private loginCall(base: string, body: { username: string, password: string }) {
    return this.call<{ id?: number, user?: { id: number }, access_token: string, access_expires_at?: number }>(base, '/api/user/login', undefined, body)
  }

  private async adjustBalance(manager: EntityManager, base: string, admin: Auth, user: number, credit: Credit) {
    if (credit.adjustment_started_at) throw new Error('Wallet credit requires reconciliation: ' + credit.order_id)
    // Commit the attempt before calling New API. An ambiguous response must never trigger a second balance increase.
    await manager.query('UPDATE nova_wallet_credit SET adjustment_started_at = now() WHERE order_id = $1', [credit.order_id])
    try {
      await this.call(base, '/api/user/manage', admin, { id: user, action: 'add_quota', mode: 'add', value: Number(credit.quota) })
    }
    catch (error) {
      if (error instanceof NewApiRejection) {
        await manager.query('UPDATE nova_wallet_credit SET adjustment_started_at = NULL WHERE order_id = $1', [credit.order_id])
      }
      throw error
    }
    await manager.query('UPDATE nova_wallet_credit SET credited_at = now() WHERE order_id = $1', [credit.order_id])
  }

  /** 非生产环境的故障注入：NOVA_NEW_API_FAULT=add_quota_timeout:3 让前三次充值同步超时。 */
  private injectedFault(path: string): Error | undefined {
    if (process.env.NODE_ENV === 'production' || !path.startsWith('/api/user/manage')) return undefined
    const [target, count] = (process.env.NOVA_NEW_API_FAULT ?? '').split(':')
    if (target !== 'add_quota_timeout') return undefined
    const remaining = this.faults.get(target) ?? Number(count ?? 1)
    if (!Number.isFinite(remaining) || remaining <= 0) return undefined
    this.faults.set(target, remaining - 1)
    return new Error('Injected New API add_quota timeout')
  }

  private async call<T>(base: string, path: string, auth?: Auth, body?: object, timeout = 3000): Promise<T> {
    const injected = this.injectedFault(path)
    if (injected) throw injected
    const method = body ? 'POST' : 'GET'
    try {
      const response = await fetch(base + path, {
        method,
        headers: { ...auth, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body && JSON.stringify(body),
        redirect: 'error',
        signal: AbortSignal.timeout(timeout),
      })
      const result = await response.json() as { success?: boolean, data?: T }
      if (response.ok && result.success === true) return result.data as T
      if (response.status < 500 && result.success === false) {
        throw new NewApiRejection('New API ' + method + ' ' + path.split('?')[0] + ' rejected request (HTTP ' + response.status + ')', response.status)
      }
    }
    catch (error) {
      if (error instanceof NewApiRejection) throw error
      // Never emit response bodies, tokens, or credentials to AppHub logs.
    }
    throw new Error('New API ' + method + ' ' + path.split('?')[0] + ' failed')
  }
}
