import type { RouteRecordRaw } from 'vue-router'

export const marketplaceRoutes: RouteRecordRaw[] = [
  {
    path: 'marketplace',
    name: 'Marketplace',
    redirect: '/marketplace/prompt',
    meta: { title: '内容商城', icon: 'product' },
    children: [
      {
        path: 'prompt',
        name: 'MarketplacePrompt',
        component: () => import('@/views/marketplace/prompt/index.vue'),
        meta: { title: '提示词商城', icon: 'product', permission: 'marketplace:prompt:query', keepAlive: true },
      },
      {
        path: 'canvas',
        name: 'MarketplaceCanvas',
        component: () => import('@/views/marketplace/canvas/index.vue'),
        meta: { title: '画布商城', icon: 'product', permission: 'marketplace:canvas:query', keepAlive: true },
      },
    ],
  },
]
