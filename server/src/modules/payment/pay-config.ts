/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 支付渠道配置：微信 Native 与支付宝当面付的配置类型、ConfigService 读取与齐备判定（商城核心设计 §3.5；装配纪律对齐在线支付渠道接入附录 P10）
 */
import type { ConfigService } from '@nestjs/config'

export interface WechatPayChannelConfig {
  appId: string
  mchId: string
  /** 商户 API 证书序列号 */
  certSerial: string
  /** 商户 API 私钥文件路径（apiclient_key.pem） */
  privateKeyPath: string
  /** APIv3 密钥（回调解密 / 平台证书下载） */
  apiv3Key: string
  /** 公钥模式（2024 后新商户）：公钥序列号（PUB_KEY_ID_ 开头），空 = 平台证书模式 */
  publicKeySerial: string
  /** 公钥模式：微信支付公钥文件路径 */
  publicKeyPath: string
}

export interface AlipayChannelConfig {
  appId: string
  /** 应用私钥文件路径 */
  privateKeyPath: string
  /** 支付宝公钥文件路径（异步通知验签） */
  publicKeyPath: string
  /** 网关（默认正式网关，沙箱联调改沙箱网关） */
  gateway: string
}

/** 从 ConfigService 读取渠道配置（业务代码不直接读 process.env） */
export function readWechatConfig(configService: ConfigService): WechatPayChannelConfig {
  return {
    appId: configService.get<string>('pay.wechat.appId') ?? '',
    mchId: configService.get<string>('pay.wechat.mchId') ?? '',
    certSerial: configService.get<string>('pay.wechat.certSerial') ?? '',
    privateKeyPath: configService.get<string>('pay.wechat.privateKeyPath') ?? '',
    apiv3Key: configService.get<string>('pay.wechat.apiv3Key') ?? '',
    publicKeySerial: configService.get<string>('pay.wechat.publicKeySerial') ?? '',
    publicKeyPath: configService.get<string>('pay.wechat.publicKeyPath') ?? '',
  }
}

export function readAlipayConfig(configService: ConfigService): AlipayChannelConfig {
  return {
    appId: configService.get<string>('pay.alipay.appId') ?? '',
    privateKeyPath: configService.get<string>('pay.alipay.privateKeyPath') ?? '',
    publicKeyPath: configService.get<string>('pay.alipay.publicKeyPath') ?? '',
    gateway: configService.get<string>('pay.alipay.gateway') ?? 'https://openapi.alipay.com/gateway.do',
  }
}

/** 微信渠道是否齐备（五项必填全非空；公钥模式两项可选不参与判定） */
export function isWechatConfigured(config: WechatPayChannelConfig): boolean {
  return [config.appId, config.mchId, config.certSerial, config.privateKeyPath, config.apiv3Key].every(v => v !== '')
}

/** 支付宝渠道是否齐备（三项必填全非空；gateway 有默认值不参与判定） */
export function isAlipayConfigured(config: AlipayChannelConfig): boolean {
  return [config.appId, config.privateKeyPath, config.publicKeyPath].every(v => v !== '')
}

/** 微信公钥模式判定（两项配齐即启用；否则平台证书模式） */
export function isWechatPublicKeyMode(config: WechatPayChannelConfig): boolean {
  return config.publicKeySerial !== '' && config.publicKeyPath !== ''
}

/**
 * 装配纪律（P10）：生产「两渠道全未配」或「部分填写」均视为配置错误；
 * ALLOW_CHANNEL_FALLBACK=true 仅豁免「全未配置」（资质报备未齐窗口期允许启动，但生产不注册
 * mock——两渠道均不可用，仅浏览 / 入驻等非支付功能开放；需 mock 全链路请以非 production 环境运行），
 * 部分填写仍 fail-fast。
 * 返回错误描述；null 表示装配合法。
 */
export function validateChannelAssembly(
  env: string,
  wechatReady: boolean,
  alipayReady: boolean,
  allowFallback: boolean,
): string | null {
  if (env !== 'production') {
    return null
  }
  if (!wechatReady && !alipayReady) {
    // 全未配置：生产默认拒绝；显式降级开关豁免（DEP-5 窗口期）
    return allowFallback
      ? null
      : '生产环境两支付渠道均未配置（WECHAT_PAY_* / ALIPAY_*）。资质报备未齐的窗口期可临时开启 ALLOW_CHANNEL_FALLBACK=true 允许启动（生产不注册 mock，支付渠道不可用，仅开放非支付功能）；mock 全链路演练请使用非 production 环境'
  }
  if (!wechatReady || !alipayReady) {
    // 部分填写属于配置错误，任何开关都不豁免（防呆：配一半比不配更危险）
    return wechatReady
      ? '支付宝渠道配置不完整：生产环境部分填写（配一半）视同配置错误，请补全 ALIPAY_* 各项或清空整组'
      : '微信渠道配置不完整：生产环境部分填写（配一半）视同配置错误，请补全 WECHAT_PAY_* 各项或清空整组'
  }
  return null
}
