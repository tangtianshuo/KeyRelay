<!--
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 商城工作台占位版：四张待办占位卡（待审核入驻 / 待审核商品 / 支付异常 / 售后待办），
 *      纯静态渲染不调接口，M1 起随商城业务模块接入真实数据
-->
<script setup lang="ts">
defineOptions({ name: 'Home' })

/** 待办占位卡清单（数量以 — 占位，M1 起接入真实待办口径） */
const TODO_CARDS = [
  { label: '待审核入驻', hint: '商家入驻申请待审核数量' },
  { label: '待审核商品', hint: '上架商品待审核数量' },
  { label: '支付异常', hint: '支付回调异常 / 对账不平订单' },
  { label: '售后待办', hint: '待处理售后与退款工单' },
] as const
</script>

<template>
  <div class="page-container dashboard">
    <header class="dashboard__header">
      <div>
        <h1 class="dashboard__title">
          运营工作台
        </h1>
        <p class="dashboard__subtitle">
          商城运营待办聚合入口，M1 起接入审核、交易与售后数据
        </p>
      </div>
    </header>

    <el-row
      class="dashboard__grid"
      :gutter="12"
    >
      <el-col
        v-for="card in TODO_CARDS"
        :key="card.label"
        :xs="24"
        :sm="12"
        :lg="6"
      >
        <div class="todo-card">
          <div class="todo-card__label">
            {{ card.label }}
          </div>
          <div class="todo-card__count">
            —
          </div>
          <div class="todo-card__hint">
            {{ card.hint }}
          </div>
          <div class="todo-card__badge">
            M1 起接入
          </div>
        </div>
      </el-col>
    </el-row>
  </div>
</template>

<style scoped>
.dashboard__header {
  margin-bottom: 12px;
}

.dashboard__title {
  margin: 0;
  color: var(--apphub-text-1);
  font-size: 22px;
}

.dashboard__subtitle {
  margin: 6px 0 0;
  color: var(--apphub-text-3);
  font-size: 13px;
}

.dashboard__grid {
  row-gap: 12px;
}

/* 待办占位卡：与旧待办卡同款卡片骨架（白底 + 1px 边框 + 阴影） */
.todo-card {
  height: 100%;
  min-height: 128px;
  padding: 16px;
  border: 1px solid var(--apphub-card-border);
  border-radius: var(--apphub-radius);
  background: var(--apphub-card-bg);
  box-shadow: var(--apphub-card-shadow);
}

.todo-card__label {
  color: var(--apphub-text-2);
  font-size: 13px;
}

.todo-card__count {
  margin-top: 6px;
  color: var(--apphub-text-3);
  font-size: 26px;
  font-weight: 600;
  line-height: 1.2;
}

.todo-card__hint {
  margin-top: 4px;
  color: var(--apphub-text-3);
  font-size: 12px;
}

.todo-card__badge {
  display: inline-block;
  margin-top: 10px;
  padding: 1px 8px;
  border: 1px solid var(--apphub-border);
  border-radius: 999px;
  color: var(--apphub-text-3);
  font-size: 12px;
}
</style>
