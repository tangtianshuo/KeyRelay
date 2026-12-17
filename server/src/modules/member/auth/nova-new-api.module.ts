import { Module } from '@nestjs/common'

import { NovaNewApiService } from './nova-new-api.service'

@Module({
  providers: [NovaNewApiService],
  exports: [NovaNewApiService],
})
export class NovaNewApiModule {}
