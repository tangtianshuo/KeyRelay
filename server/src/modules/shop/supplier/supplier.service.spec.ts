import { describe, expect, it, jest } from '@jest/globals'

import { MemberEntity } from '../../member/entities/member.entity'
import { MEMBER_STATUS } from '../../member/member.constants'
import { ShopSupplierEntity } from '../entities/supplier.entity'
import { ShopErrorCode } from '../error-codes'
import { SUPPLIER_STATUS } from '../shop.constants'
import { SupplierService } from './supplier.service'

/** 内存桩：供应商主体 / 会员仓储与令牌服务（镜像状态管控的联动写入） */
function makeStubs(options: { supplier?: Partial<ShopSupplierEntity> | null, member?: Partial<MemberEntity> } = {}) {
  let supplier: ShopSupplierEntity | null = options.supplier === undefined
    ? ({
        id: 's-1', memberId: 'member-1', code: 'S-001', shortName: 'S-001', status: SUPPLIER_STATUS.ACTIVE,
        subjectType: '', corpName: '', creditCode: '', licenseUrl: '', legalPerson: '', corpRegion: '',
        personName: '', personIdLast4: '', licenseExpiresAt: null,
        contactWx: '', contactPhone: '13800000000', contactEmail: '', contactTg: '', contactBackup: '',
        keySourceTypes: ['direct'], cloudVendors: [], versions: 'both', overseasAvailable: false,
        canSupplyKey: true, leadTime: 'instant', corpPay: false, invoiceType: 'none', invoiceRatePermille: null,
        settleMode: 'cash', prepayPermille: null, prepayThresholdCents: null, creditDays: null,
        minMonthlyCents: null, adminNote: '', deletedAt: null, createTime: new Date(),
      } as unknown as ShopSupplierEntity)
    : ({
        ...({
          id: 's-1', memberId: 'member-1', code: 'S-001', shortName: 'S-001', status: SUPPLIER_STATUS.ACTIVE,
          contactPhone: '13800000000', adminNote: '', deletedAt: null, createTime: new Date(),
        } as ShopSupplierEntity),
        ...(options.supplier as ShopSupplierEntity),
      })
  const supplierRepository = {
    findOne: jest.fn(() => Promise.resolve(supplier)),
    save: jest.fn((entity: ShopSupplierEntity) => {
      supplier = entity
      return Promise.resolve(entity)
    }),
  }
  const memberRepository = { find: jest.fn(() => Promise.resolve([])), findOne: jest.fn(() => Promise.resolve(options.member ?? null)), update: jest.fn(() => Promise.resolve()) }
  const tokenService = { revokeAllForMember: jest.fn(() => Promise.resolve()) }
  const service = new SupplierService(supplierRepository as never, memberRepository as never, tokenService as never)
  return { service, supplierRepository, memberRepository, tokenService, getSupplier: () => supplier }
}

describe('SupplierService 资料更新（分组增量合并与配套校验）', () => {
  it('联系方式清空到全空应拒绝（平台通知与撮合依赖至少一项）', async () => {
    const { service } = makeStubs()
    await expect(service.updateProfile('member-1', {
      contactPhone: '', contactEmail: '', contactWx: '', contactTg: '',
    })).rejects.toMatchObject({ code: ShopErrorCode.SUPPLIER_CONTACT_REQUIRED.code })
  })

  it('预付结算缺比例或门槛应拒绝（跨字段配套校验在服务层）', async () => {
    const { service } = makeStubs()
    await expect(service.updateProfile('member-1', { settleMode: 'prepay' })).rejects.toMatchObject({
      code: ShopErrorCode.SUPPLIER_SETTLE_PARAM_INVALID.code,
    })
  })

  it('预付结算比例与门槛齐全应通过且即时生效', async () => {
    const { service, getSupplier } = makeStubs()
    await service.updateProfile('member-1', { settleMode: 'prepay', prepayPermille: 300, prepayThresholdCents: 10000 })
    expect(getSupplier()).toMatchObject({ settleMode: 'prepay', prepayPermille: 300, prepayThresholdCents: 10000 })
  })

  it('专票缺税率应拒绝', async () => {
    const { service } = makeStubs()
    await expect(service.updateProfile('member-1', { invoiceType: 'special' })).rejects.toMatchObject({
      code: ShopErrorCode.SUPPLIER_INVOICE_RATE_REQUIRED.code,
    })
  })

  it('拉黑主体应只读（资料更新拒绝）', async () => {
    const { service } = makeStubs({ supplier: { status: SUPPLIER_STATUS.BLACKLISTED } })
    await expect(service.updateProfile('member-1', { shortName: '新简称' })).rejects.toMatchObject({
      code: ShopErrorCode.SUPPLIER_SUSPENDED.code,
    })
  })
})

describe('SupplierService 运营状态管控（闸门后移的唯一手段）', () => {
  it('拉黑应双写：主体 blacklisted + 会员禁用 + 全部会话吊销；原因追加进管理员备注', async () => {
    const { service, memberRepository, tokenService, getSupplier } = makeStubs({ member: { id: 'member-1', status: MEMBER_STATUS.ACTIVE } })
    await service.setStatus('s-1', { action: 'blacklist', reason: '给假 key' })
    expect(getSupplier()).toMatchObject({ status: SUPPLIER_STATUS.BLACKLISTED })
    expect(getSupplier()!.adminNote).toContain('给假 key')
    expect(memberRepository.update).toHaveBeenCalledWith('member-1', { status: MEMBER_STATUS.DISABLED })
    expect(tokenService.revokeAllForMember).toHaveBeenCalledWith('member-1')
  })

  it('解除拉黑应恢复主体 active 并同步恢复会员', async () => {
    const { service, memberRepository, tokenService, getSupplier } = makeStubs({
      supplier: { status: SUPPLIER_STATUS.BLACKLISTED, adminNote: '' },
      member: { id: 'member-1', status: MEMBER_STATUS.DISABLED },
    })
    await service.setStatus('s-1', { action: 'unblacklist' })
    expect(getSupplier()).toMatchObject({ status: SUPPLIER_STATUS.ACTIVE })
    expect(memberRepository.update).toHaveBeenCalledWith('member-1', { status: MEMBER_STATUS.ACTIVE })
    expect(tokenService.revokeAllForMember).not.toHaveBeenCalled()
  })

  it('同状态重复操作应幂等返回（无写入）', async () => {
    const { service, supplierRepository, getSupplier } = makeStubs()
    await service.setStatus('s-1', { action: 'suspend', reason: '调查' })
    const afterFirst = getSupplier()!.adminNote
    await service.setStatus('s-1', { action: 'suspend', reason: '再次暂停' })
    expect(getSupplier()!.adminNote).toBe(afterFirst)
    expect(supplierRepository.save).toHaveBeenCalledTimes(1)
  })
})
