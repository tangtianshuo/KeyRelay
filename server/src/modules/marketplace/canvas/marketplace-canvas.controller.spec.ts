import 'reflect-metadata'

import { SIGNATURE_SKIP_METADATA } from '../../../common/signature/decorators/skip-signature.decorator'
import { MarketplaceCanvasController } from './marketplace-canvas.controller'

describe('MarketplaceCanvasController metadata', () => {
  it('marks multipart POST/PUT endpoints with @SkipSignature()', () => {
    expect(Reflect.getMetadata(SIGNATURE_SKIP_METADATA, MarketplaceCanvasController.prototype.create)).toBe(true)
    expect(Reflect.getMetadata(SIGNATURE_SKIP_METADATA, MarketplaceCanvasController.prototype.update)).toBe(true)
  })
})
