export const MARKETPLACE_STATUSES = ['draft', 'published', 'archived'] as const
export type MarketplaceStatus = typeof MARKETPLACE_STATUSES[number]

export const PROMPT_TARGETS = ['agent', 'canvas', 'both'] as const
export type PromptTarget = typeof PROMPT_TARGETS[number]

export const AUTHOR_TYPES = ['official', 'member'] as const
export type AuthorType = typeof AUTHOR_TYPES[number]

export const AUDIT_STATUSES = ['pending', 'approved', 'rejected'] as const
export type AuditStatus = typeof AUDIT_STATUSES[number]

export const PRICING_TYPES = ['free', 'credits', 'paid'] as const
export type PricingType = typeof PRICING_TYPES[number]

export const DEFAULT_MAX_ZIP_MB = 10
export const MAX_COVER_BYTES = 5 * 1024 * 1024
export const ALLOWED_COVER_MIMES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
}
