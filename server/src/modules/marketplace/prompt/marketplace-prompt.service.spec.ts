import { NotFoundException } from '@nestjs/common'
import type { Repository } from 'typeorm'

import type { AppEntity } from '../../appcenter/entities/app.entity'
import type { MarketplacePromptEntity } from '../entities/marketplace-prompt.entity'
import { MarketplacePromptService } from './marketplace-prompt.service'

function createMockRepo() {
  const qb = {
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    getRawMany: jest.fn().mockResolvedValue([]),
  }
  return {
    qb,
    repo: {
      create: jest.fn((data: unknown) => data),
      save: jest.fn(async (data: Record<string, unknown>) => ({ id: 'p-1', ...data })),
      findOne: jest.fn(),
      softDelete: jest.fn(),
      increment: jest.fn(),
      createQueryBuilder: jest.fn(() => qb),
    } as unknown as Repository<MarketplacePromptEntity>,
  }
}

describe('MarketplacePromptService', () => {
  it('creates a prompt resolving default appId from NOVA_APP_KEY when appId is omitted', async () => {
    const { repo } = createMockRepo()
    const appRepo = {
      findOneBy: jest.fn().mockResolvedValue({ id: 'app-nova', appKey: 'nova-key' }),
    } as unknown as Repository<AppEntity>
    process.env.NOVA_APP_KEY = 'nova-key'

    const service = new MarketplacePromptService(repo, appRepo)
    const created = await service.create({
      title: '现代原木风客厅',
      content: '生成现代原木风客厅设计方案',
      category: '室内设计',
      tags: ['原木', '客厅'],
      status: 'published',
    })

    expect(created.appId).toBe('app-nova')
    expect(created.authorType).toBe('official')
    expect(created.auditStatus).toBe('approved')
    expect(created.pricingType).toBe('free')
  })

  it('rejects incrementUseCount on non-published prompt with NotFoundException', async () => {
    const { repo } = createMockRepo()
    const appRepo = { findOneBy: jest.fn() } as unknown as Repository<AppEntity>
    ;(repo.findOne as jest.Mock).mockResolvedValue(null)

    const service = new MarketplacePromptService(repo, appRepo)
    await expect(service.incrementUseCount('app-nova', 'p-draft')).rejects.toThrow(NotFoundException)
    expect(repo.increment).not.toHaveBeenCalled()
  })

  it('increments useCount for published approved prompt', async () => {
    const { repo } = createMockRepo()
    const appRepo = { findOneBy: jest.fn() } as unknown as Repository<AppEntity>
    ;(repo.findOne as jest.Mock).mockResolvedValue({ id: 'p-1', status: 'published', auditStatus: 'approved' })

    const service = new MarketplacePromptService(repo, appRepo)
    await service.incrementUseCount('app-nova', 'p-1')
    expect(repo.increment).toHaveBeenCalledWith({ id: 'p-1' }, 'useCount', 1)
  })
})
