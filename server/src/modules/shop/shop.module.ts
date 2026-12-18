/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 商城模块：供应商 / 报价 / 模型库 / 商品 / 批次 / 卡密 / 订单 / 工单域装配与权限注册；
 * 生产环境卡密双钥 fail-fast 校验（商城核心设计 §2.4；供应商端重新设计（报价分发模式））
 */
import { Logger, Module, OnModuleInit } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { TypeOrmModule } from '@nestjs/typeorm'

import { DEFAULT_KEY_ENC_KEY, DEFAULT_KEY_FINGERPRINT_KEY } from '../../config/configuration'
import { MemberEntity } from '../member/entities/member.entity'
import { MemberModule } from '../member/member.module'
import { PermissionRegistry } from '../system/permissions'
import { BatchService } from './batch/batch.service'
import { CaseService } from './case/case.service'
import { ShopCaseEntity } from './entities/case.entity'
import { ShopEventEntity } from './entities/event.entity'
import { ShopImportBatchEntity } from './entities/import-batch.entity'
import { InquiryOrderEntity } from './entities/inquiry-order.entity'
import { InquiryEntity } from './entities/inquiry.entity'
import { ShopKeyEntity } from './entities/key.entity'
import { ModelEntity } from './entities/model.entity'
import { ShopOrderEntity } from './entities/order.entity'
import { ShopPaymentEntity } from './entities/payment.entity'
import { ShopProductEntity } from './entities/product.entity'
import { QuoteEntity } from './entities/quote.entity'
import { ShopSupplierEntity } from './entities/supplier.entity'
import { InquiryAdminController } from './inquiry/inquiry-admin.controller'
import { InquiryService } from './inquiry/inquiry.service'
import { StoreInquiryController } from './inquiry/store-inquiry.controller'
import { KeyCipherService } from './key-cipher.service'
import { ModelController } from './model/model.controller'
import { ModelService } from './model/model.service'
import { OrderAdminController } from './order/order-admin.controller'
import { OrderController } from './order/order.controller'
import { OrderService } from './order/order.service'
import { SHOP_MODULE_NAME, SHOP_PERMISSIONS } from './permissions'
import { ProductAdminController } from './product/product-admin.controller'
import { ProductService } from './product/product.service'
import { StoreProductController } from './product/store-product.controller'
import { SupplyProductController } from './product/supply-product.controller'
import { QuotePublicController } from './quote/quote-public.controller'
import { QuoteController } from './quote/quote.controller'
import { QuoteService } from './quote/quote.service'
import { SupplierAdminController } from './supplier/supplier-admin.controller'
import { SupplierController } from './supplier/supplier.controller'
import { SupplierService } from './supplier/supplier.service'

@Module({
  imports: [
    // 供应商主体服务注入 MemberTokenService（拉黑联动会话吊销——member 域导出，无循环依赖）
    MemberModule,
    TypeOrmModule.forFeature([
      ShopSupplierEntity,
      ShopProductEntity,
      ShopImportBatchEntity,
      ShopKeyEntity,
      ShopCaseEntity,
      ShopOrderEntity,
      ShopPaymentEntity,
      ShopEventEntity,
      ModelEntity,
      QuoteEntity,
      InquiryEntity,
      InquiryOrderEntity,
      // 供应商运营分页补全会员昵称（只读）
      MemberEntity,
    ]),
  ],
  controllers: [
    SupplierController,
    SupplierAdminController,
    StoreProductController,
    SupplyProductController,
    ProductAdminController,
    OrderController,
    OrderAdminController,
    ModelController,
    QuoteController,
    QuotePublicController,
    InquiryAdminController,
    StoreInquiryController,
  ],
  providers: [
    KeyCipherService,
    SupplierService,
    ProductService,
    BatchService,
    CaseService,
    ModelService,
    QuoteService,
    InquiryService,
    // 订单服务：PaymentModule 引用（核对交付在订单服务，渠道适配只处理协议——商城核心设计 §1 分工）
    OrderService,
  ],
  exports: [OrderService],
})
export class ShopModule implements OnModuleInit {
  private readonly logger = new Logger(ShopModule.name)

  constructor(
    private readonly configService: ConfigService,
    private readonly permissionRegistry: PermissionRegistry,
  ) {}

  /** 启动期：权限注册表接入 + 生产卡密双钥 fail-fast（沿用开发默认值即拒绝启动——安全机制不得静默降级） */
  onModuleInit(): void {
    this.permissionRegistry.registerModule({ module: SHOP_MODULE_NAME, points: SHOP_PERMISSIONS })
    if (this.configService.get<string>('env') !== 'production') {
      return
    }
    const encKey = this.configService.get<string>('keyVault.encKey') ?? ''
    const fingerprintKey = this.configService.get<string>('keyVault.fingerprintKey') ?? ''
    if (!encKey || encKey === DEFAULT_KEY_ENC_KEY) {
      this.logger.error('生产环境必须配置独立的 KEYRELAY_KEY_ENC_KEY（32 字节 base64，不得使用开发默认值）')
      throw new Error('卡密加密密钥未配置为生产独立值，服务拒绝启动')
    }
    if (!fingerprintKey || fingerprintKey === DEFAULT_KEY_FINGERPRINT_KEY) {
      this.logger.error('生产环境必须配置独立的 KEYRELAY_KEY_FINGERPRINT_KEY（32 字节 base64，不得使用开发默认值）')
      throw new Error('卡密指纹密钥未配置为生产独立值，服务拒绝启动')
    }
  }
}
