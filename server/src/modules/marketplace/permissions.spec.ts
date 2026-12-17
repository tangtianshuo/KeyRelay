import { MARKETPLACE_MODULE_NAME, MARKETPLACE_PERMISSION_CODES, MARKETPLACE_PERMISSIONS } from './permissions'

describe('marketplace permissions', () => {
  it('uses unique 3-segment lowercase codes prefixed with module name', () => {
    const codes = MARKETPLACE_PERMISSIONS.map(item => item.code)
    expect(new Set(codes).size).toBe(codes.length)
    expect(codes.length).toBe(Object.keys(MARKETPLACE_PERMISSION_CODES).length)
    for (const code of codes) {
      expect(code).toMatch(new RegExp(`^${MARKETPLACE_MODULE_NAME}:[a-z]+:[a-z]+$`))
    }
  })
})
