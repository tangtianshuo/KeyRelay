/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 支付模块：渠道注册表装配（Mock 仅非生产）+ 回调 / 轮询 / sweep 控制器 + 每小时超时关单兜底定时任务（商城核心设计 §4.4）
 */
import { Logger, Module, OnApplicationShutdown, OnModuleInit } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { TypeOrmModule } from '@nestjs/typeorm'

import { AlipayProvider } from './alipay.provider'
import { MockPaymentProvider } from './mock.provider'
import {
  isAlipayConfigured,
  isWechatConfigured,
  readAlipayConfig,
  readWechatConfig,
  validateChannelAssembly,
} from './pay-config'
import {
  PAYMENT_PROVIDER_REGISTRY,
  PaymentProviderRegistry,
} from './payment-provider'
import { PaymentController } from './payment.controller'
import { PaymentService } from './payment.service'
import { WechatPayProvider } from './wechat.provider'
import { ShopEventEntity } from '../shop/entities/event.entity'
import { ShopOrderEntity } from '../shop/entities/order.entity'
import { ShopPaymentEntity } from '../shop/entities/payment.entity'
import { ShopModule } from '../shop/shop.module'

@Module({
  imports: [
    // ShopModule 导出 OrderService（下单事务与核对交付在订单服务，渠道适配只处理协议——§1 分工）
    ShopModule,
    TypeOrmModule.forFeature([ShopPaymentEntity, ShopEventEntity, ShopOrderEntity]),
  ],
  controllers: [PaymentController],
  providers: [
    {
      provide: PAYMENT_PROVIDER_REGISTRY,
      useFactory: (configService: ConfigService) => {
        const registry = new PaymentProviderRegistry()
        const env = configService.get<string>('env') ?? 'development'
        // 真实渠道按配置装配（齐备即注册；构造读密钥文件失败即抛错拒绝启动）
        const wechatConfig = readWechatConfig(configService)
        const alipayConfig = readAlipayConfig(configService)
        const wechatReady = isWechatConfigured(wechatConfig)
        const alipayReady = isAlipayConfigured(alipayConfig)
        // 装配纪律（P10）：生产全未配（降级开关豁免）或部分填写 fail-fast
        const error = validateChannelAssembly(env, wechatReady, alipayReady, configService.get<boolean>('channelFallback') === true)
        if (error) {
          throw new Error(error)
        }
        if (wechatReady) {
          registry.register(new WechatPayProvider(wechatConfig))
        }
        if (alipayReady) {
          registry.register(new AlipayProvider(alipayConfig))
        }
        // Mock 仅非生产注册（生产无 mock：下单到 mock 渠道直接「渠道暂不可用」）
        if (env !== 'production') {
          registry.register(new MockPaymentProvider())
        }
        return registry
      },
      inject: [ConfigService],
    },
    PaymentService,
  ],
  exports: [PaymentService],
})
export class PaymentModule implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(PaymentModule.name)
  private sweepTimer: NodeJS.Timeout | null = null

  constructor(
    private readonly paymentService: PaymentService,
    private readonly configService: ConfigService,
  ) {}

  /** 每小时 sweep 兜底：超时订单逐单先查后关（unref 不阻进程退出；关停时清理） */
  onModuleInit(): void {
    this.sweepTimer = setInterval(() => {
      this.paymentService
        .sweepOnce()
        .then((result) => {
          if (result.closed.length > 0) {
            this.logger.log(`超时关单兜底：关闭 ${result.closed.length} 单（${result.closed.join('、')}）`)
          }
        })
        .catch((err: Error) => {
          // sweep 失败不中断进程（下轮重试），由异常列表呈现长时间预留
          this.logger.warn(`超时关单兜底执行失败：${err.message}`)
        })
    }, 60 * 60 * 1000)
    this.sweepTimer.unref?.()
  }

  onApplicationShutdown(): void {
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer)
      this.sweepTimer = null
    }
  }
}
