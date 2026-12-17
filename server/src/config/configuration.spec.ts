import { afterAll, describe, expect, it } from '@jest/globals'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import configuration from './configuration'

describe('数据库隔离契约（防误连历史 AppHub 库）', () => {
  const savedEnv: Record<string, string | undefined> = {}

  afterAll(() => {
    // 恢复测试前环境（本机 .env 经 dotenv 注入的值不得被测试污染）
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined)
        delete process.env[key]
      else
        process.env[key] = value
    }
  })

  it('零环境变量时默认库名与账号应为 keyrelay 体系', () => {
    // 显式摘除 DB_* 注入（本机 .env / CI 环境可能已设置），只验证代码层默认值
    for (const key of ['DB_DATABASE', 'DB_USERNAME']) {
      savedEnv[key] = process.env[key]
      delete process.env[key]
    }
    const config = configuration()
    expect(config.database.database).toBe('keyrelay')
    expect(config.database.username).toBe('keyrelay')
  })

  it('任何配置默认值不得指向 apphub（回归护栏：独立开发期误配即测试失败）', () => {
    const config = configuration()
    const serialized = JSON.stringify(config)
    expect(serialized).not.toContain('apphub')
  })

  it('server/.env.example 模板应指向 keyrelay 独立库', () => {
    const template = readFileSync(resolve(__dirname, '../../.env.example'), 'utf8')
    expect(template).toMatch(/^DB_DATABASE=keyrelay$/m)
    expect(template).toMatch(/^DB_USERNAME=keyrelay$/m)
    expect(template).not.toMatch(/^DB_DATABASE=apphub$/m)
  })

  it('deploy/server.env.example 生产模板应指向 keyrelay 独立库', () => {
    const template = readFileSync(resolve(__dirname, '../../../deploy/server.env.example'), 'utf8')
    expect(template).toMatch(/^DB_DATABASE=keyrelay$/m)
    expect(template).toMatch(/^DB_USERNAME=keyrelay$/m)
    expect(template).not.toMatch(/^DB_DATABASE=apphub$/m)
  })
})
