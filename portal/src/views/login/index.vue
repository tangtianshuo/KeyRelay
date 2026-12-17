<!--
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 会员登录页占位：账号 / 密码表单纯 UI 骨架，不接后端接口（登录接口随 M1 会员模块接入）
-->
<template>
  <div class="portal-login">
    <RouterLink class="portal-brand portal-login-brand" to="/">
      KeyRelay
    </RouterLink>

    <form class="portal-login-card" @submit.prevent="handleLogin">
      <h1 class="portal-login-title">
        会员登录
      </h1>

      <div class="portal-field">
        <label class="portal-field-label" for="login-account">账号</label>
        <input
          id="login-account"
          v-model="account"
          class="portal-input"
          type="text"
          autocomplete="username"
          placeholder="手机号 / 邮箱 / 用户名"
        >
      </div>

      <div class="portal-field">
        <label class="portal-field-label" for="login-password">密码</label>
        <input
          id="login-password"
          v-model="password"
          class="portal-input"
          type="password"
          autocomplete="current-password"
          placeholder="请输入密码"
        >
      </div>

      <button class="portal-button portal-button-block" type="submit">
        登录
      </button>
      <p class="portal-login-hint">
        登录能力将随 M1 会员模块接入，当前为页面占位
      </p>
    </form>

    <p class="portal-login-footer">
      © 2026 KeyRelay · 备案号占位
    </p>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'

defineOptions({ name: 'Login' })

const account = ref('')
const password = ref('')

// M0 纯 UI 占位：提交不发起请求，仅提示接入计划
function handleLogin() {
  console.warn('登录接口 M1 接入')
}
</script>
