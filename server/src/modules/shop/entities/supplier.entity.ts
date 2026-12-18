/*
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 供应商主体实体（v2 报价分发模式）：自主注册即时开通、资质全选填、联系方式与售卖能力
 * 结构化（供应商端重新设计 §4.1）；账号在 member(role=supplier)，本表只放业务属性不放凭证
 */
import { Column, Entity, Index } from 'typeorm'

import { BaseEntity } from '../../../common/orm/base.entity'
import { SUPPLIER_STATUS } from '../shop.constants'

@Entity('shop_supplier')
// 一个会员至多一个供应商主体（软删行含内唯一：占位语义，防抢注）
@Index('uk_shop_supplier_member', ['memberId'], { unique: true, where: 'deleted_at IS NULL' })
@Index('idx_shop_supplier_status', ['status'])
export class ShopSupplierEntity extends BaseEntity {
  /** 所属会员（逻辑外键 member.id，服务端从会话反查，不接受前端指定） */
  @Column({ type: 'uuid' })
  memberId: string

  /** 公开编号（S-001 起全局递增，序列取号不可改——大厅脱敏展示标识） */
  @Column({ type: 'varchar', length: 16 })
  code: string

  /** 公开简称（默认等于编号，供应商可自定义；公开页只出简称/编号，不出真名与联系方式） */
  @Column({ type: 'varchar', length: 64 })
  shortName: string

  // ===== 主体资质（全部选填：不填不影响注册、报价与上架；开专票 / 签合同时按需补齐）=====

  /** 主体类型：corp 企业 / person 个人 / 空（未填） */
  @Column({ type: 'varchar', length: 16, default: '' })
  subjectType: string

  /** 企业：主体全称 */
  @Column({ type: 'varchar', length: 128, default: '' })
  corpName: string

  /** 企业：统一社会信用代码 */
  @Column({ type: 'varchar', length: 64, default: '' })
  creditCode: string

  /** 企业：营业执照图 URL */
  @Column({ type: 'varchar', length: 512, default: '' })
  licenseUrl: string

  /** 企业：法人 */
  @Column({ type: 'varchar', length: 64, default: '' })
  legalPerson: string

  /** 企业：注册地 */
  @Column({ type: 'varchar', length: 128, default: '' })
  corpRegion: string

  /** 个人：姓名 */
  @Column({ type: 'varchar', length: 64, default: '' })
  personName: string

  /** 个人：身份证后四位 */
  @Column({ type: 'varchar', length: 4, default: '' })
  personIdLast4: string

  /** 营业执照到期时间（填了才提醒，没填不打扰） */
  @Column({ type: 'timestamptz', nullable: true })
  licenseExpiresAt: Date | null

  // ===== 联系方式（后台至少一项必填；管理员可见，公开页绝不下发——防跳单红线）=====

  /** 微信 / 企业微信 */
  @Column({ type: 'varchar', length: 64, default: '' })
  contactWx: string

  /** 手机号 */
  @Column({ type: 'varchar', length: 32, default: '' })
  contactPhone: string

  /** 邮箱 */
  @Column({ type: 'varchar', length: 128, default: '' })
  contactEmail: string

  /** Telegram / 其他 IM（海外供应商） */
  @Column({ type: 'varchar', length: 64, default: '' })
  contactTg: string

  /** 备用联系人 */
  @Column({ type: 'varchar', length: 128, default: '' })
  contactBackup: string

  // ===== 售卖能力（结构化录入，决定大厅筛选维度）=====

  /** 官 key 来源类型清单：["direct","cloud"] */
  @Column({ type: 'jsonb', default: [] })
  keySourceTypes: string[]

  /** 云厂商清单：["azure","aws","gcp","aliyun","tencent","volc","baidu",...] */
  @Column({ type: 'jsonb', default: [] })
  cloudVendors: string[]

  /** 版本：cn 国内 / overseas 海外 / both 双版本 */
  @Column({ type: 'varchar', length: 16, default: 'both' })
  versions: string

  /** 海外可用（与版本是两个独立维度，不可合并） */
  @Column({ type: 'boolean', default: false })
  overseasAvailable: boolean

  /** 能否直接提供 key（现货即时交付；否则需现充有交付时长） */
  @Column({ type: 'boolean', default: false })
  canSupplyKey: boolean

  /** 交付时效：instant / 1h / sameday / 1_3d / scheduled */
  @Column({ type: 'varchar', length: 16, default: 'instant' })
  leadTime: string

  /** 是否支持对公 */
  @Column({ type: 'boolean', default: false })
  corpPay: boolean

  /** 开票：none 不开票 / normal 普票 / special 专票 */
  @Column({ type: 'varchar', length: 16, default: 'none' })
  invoiceType: string

  /** 专票税率（千分比，开专票时必填） */
  @Column({ type: 'integer', nullable: true })
  invoiceRatePermille: number | null

  /** 结算方式：cash 现结 / prepay 预付 / credit 账期 */
  @Column({ type: 'varchar', length: 16, default: 'cash' })
  settleMode: string

  /** 预付比例（千分比，settle_mode=prepay 时必填） */
  @Column({ type: 'integer', nullable: true })
  prepayPermille: number | null

  /** 预付金额门槛（分，settle_mode=prepay 时必填） */
  @Column({ type: 'integer', nullable: true })
  prepayThresholdCents: number | null

  /** 账期天数（settle_mode=credit 时必填） */
  @Column({ type: 'integer', nullable: true })
  creditDays: number | null

  /** 起订量：最低月消耗（按原价计，分） */
  @Column({ type: 'integer', nullable: true })
  minMonthlyCents: number | null

  /** 管理员备注（仅运营站可见，任何公开接口不下发） */
  @Column({ type: 'varchar', length: 500, default: '' })
  adminNote: string

  /** 状态：active 在售 / suspended 暂停（只读） / blacklisted 拉黑（登录拒绝） */
  @Column({ type: 'varchar', length: 16, default: SUPPLIER_STATUS.ACTIVE })
  status: string
}
