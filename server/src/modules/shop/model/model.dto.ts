/*
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 模型库 DTO：管理员维护入参与出参（报价引用的模型字典；不存官方价目）
 */
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator'

import { MODEL_STATUS } from '../shop.constants'

export class ModelCreateDto {
  @ApiProperty({ description: '所属厂商（OpenAI / Anthropic / Google / DeepSeek / 阿里 / 字节 ...）', maxLength: 64 })
  @IsString()
  @IsNotEmpty({ message: '厂商不能为空' })
  @MaxLength(64)
  vendor!: string

  @ApiProperty({ description: '模型标识（同厂商内唯一）', maxLength: 128 })
  @IsString()
  @IsNotEmpty({ message: '模型标识不能为空' })
  @MaxLength(128)
  name!: string

  @ApiProperty({ description: '展示名', maxLength: 128 })
  @IsString()
  @IsNotEmpty({ message: '展示名不能为空' })
  @MaxLength(128)
  displayName!: string
}

export class ModelUpdateDto {
  @ApiPropertyOptional({ description: '展示名', maxLength: 128 })
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: '展示名不能为空白' })
  @MaxLength(128)
  displayName?: string

  @ApiPropertyOptional({ description: '状态：active 在库 / off 下架（下架后新报价不可引用）', enum: Object.values(MODEL_STATUS) })
  @IsOptional()
  @IsIn(Object.values(MODEL_STATUS), { message: '模型状态取值非法' })
  status?: string
}

export interface ModelAdminVo {
  id: string
  vendor: string
  name: string
  displayName: string
  status: string
  createTime: Date
}
