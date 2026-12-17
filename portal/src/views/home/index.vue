<!--
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 门户首页：品牌条 + slogan + 商品目录占位区 + 备案占位，M0 仅静态骨架不含任何真实业务数据
-->
<template>
  <div class="portal-page">
    <header class="portal-header">
      <div class="portal-container portal-header-inner">
        <RouterLink class="portal-brand" to="/">
          KeyRelay
        </RouterLink>
        <nav class="portal-header-nav">
          <RouterLink class="portal-nav-link" to="/">
            首页
          </RouterLink>
          <RouterLink class="portal-nav-link" to="/login">
            会员登录
          </RouterLink>
        </nav>
      </div>
    </header>

    <main class="portal-main portal-container">
      <section class="portal-hero">
        <h1 class="portal-hero-title">
          虚拟密钥安全交付平台
        </h1>
        <p class="portal-hero-subtitle">
          浏览商品 · 下单支付 · 即时取码，全流程安全可控
        </p>
      </section>

      <section class="portal-section">
        <h2 class="portal-section-title">
          商品目录
        </h2>
        <div class="portal-empty">
          <p class="portal-empty-text">
            商品目录建设中
          </p>
          <p class="portal-empty-hint">
            在售商品审核上架后将在此陈列
          </p>
        </div>
      </section>
    </main>

    <footer class="portal-footer">
      <p class="portal-footer-text">
        © 2026 KeyRelay · 备案号占位
      </p>
    </footer>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'Home' })
</script>
