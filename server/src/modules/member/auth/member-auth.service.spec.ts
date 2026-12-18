import { describe, expect, it, jest } from '@jest/globals'
import * as bcrypt from 'bcryptjs'

import { MemberAuthService } from './member-auth.service'
import type { TokenPairVo } from './member-token.service'
import type { ClientInfo } from '../../../common/utils/client-info'
import { ShopSupplierEntity } from '../../shop/entities/supplier.entity'
import { ShopErrorCode } from '../../shop/error-codes'
import { MemberCredentialEntity } from '../entities/member-credential.entity'
import { MemberEntity } from '../entities/member.entity'
import { MemberErrorCode } from '../error-codes'
import { CREDENTIAL_TYPE, MEMBER_STATUS } from '../member.constants'

const PASSWORD_HASH = bcrypt.hashSync('pass1234', 4)
const MEMBER_ID = '00000000-0000-0000-0000-0000000000bb'

const member = {
  id: MEMBER_ID,
  nickname: '测试会员',
  role: 'buyer',
  status: MEMBER_STATUS.ACTIVE,
} as MemberEntity
const credential = {
  id: '00000000-0000-0000-0000-0000000000cc',
  memberId: MEMBER_ID,
  credentialType: CREDENTIAL_TYPE.PASSWORD,
  identifier: 'tester01',
  credentialSecret: PASSWORD_HASH,
} as MemberCredentialEntity

const client: ClientInfo = { ip: '127.0.0.1', userAgent: 'jest-agent' }
const tokenPair: TokenPairVo = { accessToken: 'access', refreshToken: 'refresh', expiresIn: 28800, role: 'buyer' }

/** 组装被测服务与全部边界桩 */
function makeService(options: {
  credential?: Partial<MemberCredentialEntity> | null
  member?: Partial<MemberEntity> | null
  revokeSuccess?: boolean
  /** 验证码域校验结果（phone/email 凭证比对桩，默认 false） */
  captchaVerify?: boolean
  /** 验证码域发送桩（sendCode 用例默认成功） */
  captchaSendError?: Error | null
} = {}) {
  const saved: { members: unknown[], credentials: unknown[], suppliers: unknown[] } = { members: [], credentials: [], suppliers: [] }
  const manager = {
    save: jest.fn((entityCls: unknown, entity: unknown) => {
      // 镜像 TypeORM manager.save 回填主键的行为（按实体类分桶捕获）
      const withId = { ...(entity as object), id: `saved-${saved.members.length + saved.credentials.length + saved.suppliers.length}` }
      if (entityCls === MemberEntity) {
        saved.members.push(withId)
        return withId
      }
      if (entityCls === ShopSupplierEntity) {
        saved.suppliers.push(withId)
        return withId
      }
      saved.credentials.push(withId)
      return withId
    }),
    query: jest.fn(() => Promise.resolve([{ v: 17 }])),
  }
  const dataSource = { transaction: jest.fn((cb: (m: unknown) => Promise<unknown>) => cb(manager)) }
  const memberRepository = { findOne: jest.fn(() => Promise.resolve(options.member ?? null)), update: jest.fn(() => Promise.resolve()) }
  const credentialRepository = {
    findOne: jest.fn(() => Promise.resolve(options.credential ?? null)),
    update: jest.fn(() => Promise.resolve()),
    save: jest.fn((entity: unknown) => Promise.resolve(entity)),
  }
  const tokenService = {
    issueTokenPair: jest.fn(() => Promise.resolve(tokenPair)),
    hashRefreshToken: jest.fn((token: string) => `hash-${token}`),
    findActiveByHash: jest.fn(() => Promise.resolve(null as unknown)),
    revokeByHash: jest.fn(() => Promise.resolve()),
    revokeByHashIfActive: jest.fn(() => Promise.resolve(options.revokeSuccess ?? true)),
    revokeAllForMember: jest.fn(() => Promise.resolve()),
  }
  const loginLockService = {
    getLockedUntil: jest.fn(() => Promise.resolve(null as unknown)),
    recordFailure: jest.fn(() => Promise.resolve()),
    recordSuccess: jest.fn(() => Promise.resolve()),
  }
  const loginLogService = { record: jest.fn() }
  // 验证码域桩（M4：verify 单次作废语义由 captcha.service.spec 独立守护，此处只桩结果）
  const captchaService = {
    verify: jest.fn(() => options.captchaVerify ?? false),
    send: jest.fn(() => (options.captchaSendError ? Promise.reject(options.captchaSendError) : Promise.resolve())),
  }
  const service = new MemberAuthService(
    dataSource as never,
    memberRepository as never,
    credentialRepository as never,
    tokenService as never,
    loginLockService as never,
    loginLogService as never,
    captchaService as never,
  )
  return { service, dataSource, memberRepository, credentialRepository, tokenService, loginLockService, loginLogService, captchaService, saved }
}

const registerDto = { type: CREDENTIAL_TYPE.PASSWORD, identifier: 'newuser1', credential: 'pass1234' }
const loginDto = { type: CREDENTIAL_TYPE.PASSWORD, identifier: 'tester01', credential: 'pass1234' }

describe('MemberAuthService 注册', () => {
  it('注册成功应落会员与凭证（凭证存 bcrypt 散列）并返回令牌对', async () => {
    const { service, saved, tokenService } = makeService()
    await expect(service.register(registerDto, client)).resolves.toEqual(tokenPair)
    expect(saved.members).toHaveLength(1)
    expect(saved.credentials).toHaveLength(1)
    const savedCredential = saved.credentials[0] as MemberCredentialEntity
    expect(savedCredential.credentialSecret).not.toBe('pass1234')
    expect(bcrypt.compareSync('pass1234', savedCredential.credentialSecret!)).toBe(true)
    expect(tokenService.issueTokenPair).toHaveBeenCalledWith(
      expect.any(String), client.ip, 'buyer',
    )
  })

  it('注册应带来源应用 id 与启用状态（首次注册来源统计）', async () => {
    const { service, saved } = makeService()
    await service.register(registerDto, client)
    expect(saved.members[0]).toMatchObject({ status: MEMBER_STATUS.ACTIVE })
  })

  it('昵称未填应自动生成兜底（用户 + 随机 hex）', async () => {
    const { service, saved } = makeService()
    await service.register(registerDto, client)
    expect((saved.members[0] as MemberEntity).nickname).toMatch(/^用户[0-9a-f]{6}$/)
  })

  it('凭证标识已存在（含软删行）应抛 CREDENTIAL_IDENTIFIER_DUPLICATE', async () => {
    const { service } = makeService({ credential })
    await expect(service.register(registerDto, client)).rejects.toMatchObject({
      code: MemberErrorCode.CREDENTIAL_IDENTIFIER_DUPLICATE.code,
    })
  })

  it('不在白名单的凭证类型应抛 CREDENTIAL_TYPE_UNSUPPORTED（M4 五类型之外）', async () => {
    const { service } = makeService()
    await expect(
      service.register({ ...registerDto, type: 'sms' }, client),
    ).rejects.toMatchObject({ code: MemberErrorCode.CREDENTIAL_TYPE_UNSUPPORTED.code })
  })
})

describe('MemberAuthService 登录', () => {
  it('登录成功应清锁、回填最近登录并签发令牌对', async () => {
    const { service, memberRepository, credentialRepository, loginLockService } = makeService({ member, credential })
    await expect(service.login(loginDto, client)).resolves.toEqual(tokenPair)
    expect(loginLockService.recordSuccess).toHaveBeenCalledWith(CREDENTIAL_TYPE.PASSWORD, 'tester01')
    expect(memberRepository.update).toHaveBeenCalledWith(MEMBER_ID, expect.objectContaining({ lastLoginAt: expect.any(Date) }))
    expect(credentialRepository.update).toHaveBeenCalled()
  })

  it('锁定中应抛 LOGIN_LOCKED 且不计失败（锁定与计数解耦）', async () => {
    const { service, loginLockService } = makeService({ member, credential })
    loginLockService.getLockedUntil.mockResolvedValueOnce(new Date(Date.now() + 60_000))
    await expect(service.login(loginDto, client)).rejects.toMatchObject({
      code: MemberErrorCode.LOGIN_LOCKED.code,
    })
    expect(loginLockService.recordFailure).not.toHaveBeenCalled()
  })

  it('凭证不存在与口令错误应抛同一错误码且都计失败（防枚举契约）', async () => {
    const noCredential = makeService({ credential: null })
    await expect(noCredential.service.login(loginDto, client)).rejects.toMatchObject({
      code: MemberErrorCode.LOGIN_FAILED.code,
    })
    expect(noCredential.loginLockService.recordFailure).toHaveBeenCalled()

    const wrong = makeService({ member, credential })
    await expect(wrong.service.login({ ...loginDto, credential: 'wrong999' }, client)).rejects.toMatchObject({
      code: MemberErrorCode.LOGIN_FAILED.code,
    })
    expect(wrong.loginLockService.recordFailure).toHaveBeenCalled()
  })

  it('会员软删（凭证在但会员不可见）应按统一失败文案拒绝', async () => {
    const { service } = makeService({ credential, member: null })
    await expect(service.login(loginDto, client)).rejects.toMatchObject({
      code: MemberErrorCode.LOGIN_FAILED.code,
    })
  })

  it('禁用会员应抛 MEMBER_DISABLED（口令正确场景给区分文案）', async () => {
    const { service } = makeService({ member: { ...member, status: MEMBER_STATUS.DISABLED }, credential })
    await expect(service.login(loginDto, client)).rejects.toMatchObject({
      code: MemberErrorCode.MEMBER_DISABLED.code,
    })
  })

  it('登录失败应埋登录日志（member id 可确定时回填）', async () => {
    const { service, loginLogService } = makeService({ member, credential })
    await expect(service.login({ ...loginDto, credential: 'wrong999' }, client)).rejects.toThrow()
    expect(loginLogService.record).toHaveBeenCalledTimes(1)
    expect(loginLogService.record.mock.calls[0][0]).toMatchObject({
      memberId: MEMBER_ID,
      resultCode: MemberErrorCode.LOGIN_FAILED.code,
    })
  })
})

describe('MemberAuthService 刷新与登出', () => {
  const refreshRow = {
    id: '00000000-0000-0000-0000-0000000000dd',
    memberId: MEMBER_ID,
    tokenHash: 'hash-old-refresh',
    status: 'active',
    expiresAt: new Date(Date.now() + 86_400_000),
  }

  it('刷新成功应先吊销旧 refresh 再签发新令牌对（轮换语义）', async () => {
    const { service, tokenService } = makeService({ member })
    tokenService.findActiveByHash.mockResolvedValueOnce(refreshRow)
    await expect(service.refresh('old-refresh', client)).resolves.toEqual(tokenPair)
    expect(tokenService.revokeByHashIfActive).toHaveBeenCalledWith(refreshRow)
    expect(tokenService.issueTokenPair).toHaveBeenCalledWith(MEMBER_ID, client.ip, 'buyer')
  })

  it('无效 / 已吊销 / 过期 refresh 应抛 REFRESH_TOKEN_INVALID', async () => {
    const { service } = makeService()
    await expect(service.refresh('gone-token', client)).rejects.toMatchObject({
      code: MemberErrorCode.REFRESH_TOKEN_INVALID.code,
    })
  })

  it('并发轮换竞态（条件吊销失败）应抛 REFRESH_TOKEN_INVALID', async () => {
    const { service, tokenService } = makeService({ member, revokeSuccess: false })
    tokenService.findActiveByHash.mockResolvedValueOnce(refreshRow)
    await expect(service.refresh('old-refresh', client)).rejects.toMatchObject({
      code: MemberErrorCode.REFRESH_TOKEN_INVALID.code,
    })
    expect(tokenService.issueTokenPair).not.toHaveBeenCalled()
  })

  it('登出应吊销本人的 refresh（他会员令牌不可吊销）且幂等', async () => {
    const { service, tokenService } = makeService({ member })
    tokenService.findActiveByHash.mockResolvedValueOnce({ ...refreshRow, memberId: MEMBER_ID })
    await service.logout(MEMBER_ID, 'old-refresh', client)
    expect(tokenService.revokeByHash).toHaveBeenCalledWith('hash-old-refresh')

    // 他会员的 refresh：不吊销但仍记登出日志
    tokenService.findActiveByHash.mockResolvedValueOnce({ ...refreshRow, memberId: 'other' })
    tokenService.revokeByHash.mockClear()
    await service.logout(MEMBER_ID, 'other-refresh', client)
    expect(tokenService.revokeByHash).not.toHaveBeenCalled()
  })
})

describe('MemberAuthService 绑定与校验', () => {
  const bindDto = { type: CREDENTIAL_TYPE.PASSWORD, identifier: 'extra01', credential: 'pass1234' }

  it('新凭证应追加到当前会员（存散列）', async () => {
    const { service, credentialRepository } = makeService({ member, credential: null })
    await expect(service.bind(MEMBER_ID, bindDto)).resolves.toEqual({ result: 'added' })
    expect(credentialRepository.save).toHaveBeenCalledWith(expect.objectContaining({
      memberId: MEMBER_ID,
      credentialType: CREDENTIAL_TYPE.PASSWORD,
      identifier: 'extra01',
    }))
  })

  it('已归属当前会员应幂等成功（不新建凭证）', async () => {
    const { service, credentialRepository } = makeService({ member, credential })
    await expect(service.bind(MEMBER_ID, { ...bindDto, identifier: 'tester01' })).resolves.toEqual({ result: 'existed' })
    expect(credentialRepository.save).not.toHaveBeenCalled()
  })

  it('已归属其他会员应抛 CREDENTIAL_OWNED_BY_OTHER（绑定合并拒绝）', async () => {
    const { service } = makeService({ member, credential: { ...credential, memberId: 'other-member' } })
    await expect(service.bind(MEMBER_ID, { ...bindDto, identifier: 'tester01' })).rejects.toMatchObject({
      code: MemberErrorCode.CREDENTIAL_OWNED_BY_OTHER.code,
    })
  })

  it('getActiveMemberById 对禁用会员应返回 null（逐请求查库的即时失效语义）', async () => {
    const { service } = makeService({ member: { ...member, status: MEMBER_STATUS.DISABLED } })
    await expect(service.getActiveMemberById(MEMBER_ID)).resolves.toBeNull()
  })
})

describe('MemberAuthService 验证码与扫码（M4）', () => {
  const phoneRegisterDto = { type: CREDENTIAL_TYPE.PHONE, identifier: '13800138000', credential: '123456' }

  it('验证码注册成功应落会员与凭证且不持密文（验证行为即信任，verified 恒 true）', async () => {
    const { service, saved } = makeService({ captchaVerify: true })
    await expect(service.register(phoneRegisterDto, client)).resolves.toEqual(tokenPair)
    expect(saved.credentials[0]).toMatchObject({
      credentialType: CREDENTIAL_TYPE.PHONE,
      identifier: '13800138000',
      credentialSecret: null,
      verified: true,
    })
  })

  it('注册唯一性冲突应在验码之前（冲突不消耗验证码）', async () => {
    const { service, captchaService } = makeService({ credential, captchaVerify: true })
    await expect(service.register(phoneRegisterDto, client)).rejects.toMatchObject({
      code: MemberErrorCode.CREDENTIAL_IDENTIFIER_DUPLICATE.code,
    })
    expect(captchaService.verify).not.toHaveBeenCalled()
  })

  it('注册验证码错误应抛 VERIFY_CODE_INVALID 并计锁定失败（C6）', async () => {
    const { service, loginLockService } = makeService({ captchaVerify: false })
    await expect(service.register(phoneRegisterDto, client)).rejects.toMatchObject({
      code: MemberErrorCode.VERIFY_CODE_INVALID.code,
    })
    expect(loginLockService.recordFailure).toHaveBeenCalledWith(CREDENTIAL_TYPE.PHONE, '13800138000')
  })

  it('验证码登录查无凭证应自动注册并返回令牌对（登录即注册，C5）', async () => {
    const { service, saved, tokenService } = makeService({ credential: null, member: null, captchaVerify: true })
    await expect(
      service.login({ ...phoneRegisterDto, nickname: '手机注册' }, client),
    ).resolves.toEqual(tokenPair)
    expect(saved.members).toHaveLength(1)
    expect(saved.members[0]).toMatchObject({ nickname: '手机注册' })
    expect(tokenService.issueTokenPair).toHaveBeenCalledWith(expect.any(String), client.ip, 'buyer')
  })

  it('验证码登录错误应抛 VERIFY_CODE_INVALID 并计锁定失败（C6 双保险）', async () => {
    const { service, loginLockService } = makeService({ credential: null, member: null, captchaVerify: false })
    await expect(service.login(phoneRegisterDto, client)).rejects.toMatchObject({
      code: MemberErrorCode.VERIFY_CODE_INVALID.code,
    })
    expect(loginLockService.recordFailure).toHaveBeenCalled()
  })

  it('扫码登录查无凭证应自动注册（credential 占位不校验，可携昵称）', async () => {
    const { service, saved } = makeService({ credential: null, member: null })
    await expect(
      service.login({ type: CREDENTIAL_TYPE.WECHAT, identifier: 'unionX123', credential: 'oauth' }, client),
    ).resolves.toEqual(tokenPair)
    expect(saved.credentials[0]).toMatchObject({
      credentialType: CREDENTIAL_TYPE.WECHAT,
      identifier: 'unionX123',
      credentialSecret: null,
    })
  })

  it('扫码登录已有凭证应正常登录（不经验证码域）', async () => {
    const wechatCredential = { ...credential, credentialType: CREDENTIAL_TYPE.WECHAT, identifier: 'unionX123', credentialSecret: null }
    const { service, captchaService } = makeService({ credential: wechatCredential, member })
    await expect(
      service.login({ type: CREDENTIAL_TYPE.WECHAT, identifier: 'unionX123', credential: 'oauth' }, client),
    ).resolves.toEqual(tokenPair)
    expect(captchaService.verify).not.toHaveBeenCalled()
  })

  it('凭证类型分流格式校验：标识与密文规则错误应抛 CREDENTIAL_FORMAT_INVALID（C11）', async () => {
    const { service } = makeService({ captchaVerify: true })
    // 手机号格式错误
    await expect(
      service.login({ type: CREDENTIAL_TYPE.PHONE, identifier: '123', credential: '123456' }, client),
    ).rejects.toMatchObject({ code: MemberErrorCode.CREDENTIAL_FORMAT_INVALID.code })
    // 验证码位数错误
    await expect(
      service.login({ type: CREDENTIAL_TYPE.EMAIL, identifier: 'a@b.com', credential: 'abc' }, client),
    ).rejects.toMatchObject({ code: MemberErrorCode.CREDENTIAL_FORMAT_INVALID.code })
    // 密码强度（原框架 400 迁移为分段业务码）
    await expect(
      service.register({ type: CREDENTIAL_TYPE.PASSWORD, identifier: 'newuser1', credential: 'short' }, client),
    ).rejects.toMatchObject({ code: MemberErrorCode.CREDENTIAL_FORMAT_INVALID.code })
  })

  it('验证码绑定新凭证成功且不持密文', async () => {
    const { service, credentialRepository } = makeService({ member, credential: null, captchaVerify: true })
    await expect(
      service.bind(MEMBER_ID, { type: CREDENTIAL_TYPE.EMAIL, identifier: 'a@b.com', credential: '123456' }),
    ).resolves.toEqual({ result: 'added' })
    expect(credentialRepository.save).toHaveBeenCalledWith(expect.objectContaining({
      credentialType: CREDENTIAL_TYPE.EMAIL,
      credentialSecret: null,
    }))
  })

  it('绑定幂等分支不应消耗验证码', async () => {
    const { service, captchaService } = makeService({ member, credential: { ...credential, credentialType: CREDENTIAL_TYPE.PHONE, identifier: '13800138000' }, captchaVerify: true })
    await expect(
      service.bind(MEMBER_ID, { type: CREDENTIAL_TYPE.PHONE, identifier: '13800138000', credential: '123456' }),
    ).resolves.toEqual({ result: 'existed' })
    expect(captchaService.verify).not.toHaveBeenCalled()
  })

  it('发码：非验证码类型应抛类型不支持', async () => {
    const { service } = makeService()
    await expect(
      service.sendCode({ type: CREDENTIAL_TYPE.PASSWORD, identifier: 'tester01', scene: 'login' }, client),
    ).rejects.toMatchObject({ code: MemberErrorCode.CREDENTIAL_TYPE_UNSUPPORTED.code })
  })

  it('发码：bind 场景标识已归属应拒绝且不消耗通道（C12 预检）', async () => {
    const { service, captchaService } = makeService({ credential })
    await expect(
      service.sendCode({ type: CREDENTIAL_TYPE.PHONE, identifier: '13800138000', scene: 'bind' }, client),
    ).rejects.toMatchObject({ code: MemberErrorCode.CREDENTIAL_OWNED_BY_OTHER.code })
    expect(captchaService.send).not.toHaveBeenCalled()
  })

  it('发码：通过频控与预检后应交验证码域发送并留痕 log_type=30', async () => {
    const { service, captchaService, loginLogService } = makeService({ credential: null })
    await expect(
      service.sendCode({ type: CREDENTIAL_TYPE.PHONE, identifier: '13800138000', scene: 'login' }, client),
    ).resolves.toBeUndefined()
    expect(captchaService.send).toHaveBeenCalledWith(CREDENTIAL_TYPE.PHONE, '13800138000')
    expect(loginLogService.record.mock.calls[0][0]).toMatchObject({
      credentialType: CREDENTIAL_TYPE.PHONE,
      identifier: '13800138000',
      logType: 30,
      resultCode: 0,
    })
  })
})

describe('MemberAuthService 供应商入驻注册（注册即开通，无审核）', () => {
  const supplierDto = {
    type: CREDENTIAL_TYPE.PASSWORD,
    identifier: 'newsupplier1',
    credential: 'pass1234',
    contactPhone: '13800000000',
  }

  it('注册成功应单事务落会员（role=supplier）+ 凭证 + 主体（active，code 序列取号，简称默认=编号）', async () => {
    const { service, saved, tokenService } = makeService()
    await expect(service.registerSupplier(supplierDto, client)).resolves.toEqual(tokenPair)
    expect(saved.members).toHaveLength(1)
    expect(saved.members[0]).toMatchObject({ role: 'supplier', status: MEMBER_STATUS.ACTIVE })
    expect(saved.suppliers).toHaveLength(1)
    expect(saved.suppliers[0]).toMatchObject({ code: 'S-017', shortName: 'S-017', contactPhone: '13800000000', status: 'active' })
    expect(tokenService.issueTokenPair).toHaveBeenCalledWith('saved-0', client.ip, 'supplier')
  })

  it('联系方式全空应拒绝（手机号 / 邮箱 / 微信至少一项）且不落任何数据', async () => {
    const { service, saved } = makeService()
    await expect(service.registerSupplier({ ...supplierDto, contactPhone: undefined }, client)).rejects.toMatchObject({
      code: ShopErrorCode.SUPPLIER_REGISTER_CONTACT_REQUIRED.code,
    })
    expect(saved.members).toHaveLength(0)
    expect(saved.suppliers).toHaveLength(0)
  })

  it('非密码凭证应拒绝（供应商不走验证码 / 扫码自动注册）', async () => {
    const { service } = makeService({ captchaVerify: true })
    await expect(service.registerSupplier({ ...supplierDto, type: CREDENTIAL_TYPE.PHONE }, client)).rejects.toMatchObject({
      code: MemberErrorCode.SUPPLIER_REGISTER_TYPE_INVALID.code,
    })
  })

  it('标识已被占用应拒绝（唯一性含软删行，防抢注）', async () => {
    const { service, saved } = makeService({ credential: {} })
    await expect(service.registerSupplier(supplierDto, client)).rejects.toMatchObject({
      code: MemberErrorCode.CREDENTIAL_IDENTIFIER_DUPLICATE.code,
    })
    expect(saved.suppliers).toHaveLength(0)
  })
})
