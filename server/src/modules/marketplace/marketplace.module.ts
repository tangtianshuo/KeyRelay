import { Module, OnModuleInit } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { AppEntity } from '../appcenter/entities/app.entity'
import { MemberModule } from '../member/member.module'
import { SubscriptionModule } from '../subscription/subscription.module'
import { PermissionRegistry } from '../system/permissions'
import { MarketplaceSharedAssetService } from './asset/marketplace-shared-asset.service'
import { MarketplaceCanvasController } from './canvas/marketplace-canvas.controller'
import { MarketplaceCanvasService } from './canvas/marketplace-canvas.service'
import { MarketplaceCanvasEntity } from './entities/marketplace-canvas.entity'
import { MarketplacePromptEntity } from './entities/marketplace-prompt.entity'
import { MarketplaceSharedAssetEntity } from './entities/marketplace-shared-asset.entity'
import { OpenMarketplaceController } from './open/open-marketplace.controller'
import { MARKETPLACE_MODULE_NAME, MARKETPLACE_PERMISSIONS } from './permissions'
import { MarketplacePromptController } from './prompt/marketplace-prompt.controller'
import { MarketplacePromptService } from './prompt/marketplace-prompt.service'
import { LocalMarketplaceStorageService } from './storage/local-marketplace-storage.service'
import { MARKETPLACE_STORAGE_SERVICE } from './storage/marketplace-storage.service'

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MarketplacePromptEntity,
      MarketplaceCanvasEntity,
      MarketplaceSharedAssetEntity,
      AppEntity,
    ]),
    MemberModule,
    SubscriptionModule,
  ],
  controllers: [
    MarketplacePromptController,
    MarketplaceCanvasController,
    OpenMarketplaceController,
  ],
  providers: [
    MarketplacePromptService,
    MarketplaceCanvasService,
    MarketplaceSharedAssetService,
    {
      provide: MARKETPLACE_STORAGE_SERVICE,
      useFactory: () => new LocalMarketplaceStorageService(),
    },
  ],
  exports: [MarketplacePromptService, MarketplaceCanvasService, MarketplaceSharedAssetService],
})
export class MarketplaceModule implements OnModuleInit {
  constructor(private readonly permissionRegistry: PermissionRegistry) {}

  onModuleInit(): void {
    this.permissionRegistry.registerModule({
      module: MARKETPLACE_MODULE_NAME,
      points: MARKETPLACE_PERMISSIONS,
    })
  }
}
