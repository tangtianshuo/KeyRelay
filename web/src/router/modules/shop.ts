/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 商城运营路由模块：父级 shop 分组 + 供应商管理 / 模型库 / 商品审核定价 / 订单查询 / 支付异常 / 售后工单子页（v2 报价分发）
 *      （meta.permission 挂各域权限点，name 与页面 defineOptions 对齐 keep-alive 缓存键契约；
 *      商城为业务主功能区，分组默认展开不标注 menuDefaultCollapsed）
 */
import type { RouteRecordRaw } from 'vue-router'

export const shopRoutes: RouteRecordRaw[] = [
  {
    path: 'shop',
    meta: { title: '商城运营', icon: 'shop' },
    redirect: '/shop/supplier',
    children: [
      {
        path: 'supplier',
        name: 'ShopSupplier',
        component: () => import('@/views/shop/supplier/index.vue'),
        meta: { title: '供应商管理', icon: 'supplier', permission: 'shop:supplier:manage', keepAlive: true },
      },
      {
        path: 'model',
        name: 'ShopModel',
        component: () => import('@/views/shop/model/index.vue'),
        meta: { title: '模型库', icon: 'goods', permission: 'shop:model:manage', keepAlive: true },
      },
      {
        path: 'product',
        name: 'ShopProduct',
        component: () => import('@/views/shop/product/index.vue'),
        meta: { title: '商品审核', icon: 'goods', permission: 'shop:product:review', keepAlive: true },
      },
      {
        path: 'order',
        name: 'ShopOrder',
        component: () => import('@/views/shop/order/index.vue'),
        meta: { title: '订单查询', icon: 'order', permission: 'shop:order:query', keepAlive: true },
      },
      {
        path: 'anomaly',
        name: 'ShopAnomaly',
        component: () => import('@/views/shop/anomaly/index.vue'),
        meta: { title: '支付异常', icon: 'warning', permission: 'shop:order:query', keepAlive: true },
      },
      {
        path: 'inquiry',
        name: 'ShopInquiry',
        component: () => import('@/views/shop/inquiry/index.vue'),
        meta: { title: '询价跟进', icon: 'order', permission: 'shop:inquiry:manage', keepAlive: true },
      },
      {
        path: 'case',
        name: 'ShopCase',
        component: () => import('@/views/shop/case/index.vue'),
        meta: { title: '售后工单', icon: 'after-sale', permission: 'shop:case:handle', keepAlive: true },
      },
    ],
  },
]
