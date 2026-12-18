/// <reference types="vitest/config" />
// Vite 构建与 Vitest 测试配置：@ 路径别名、门户独立端口 5181 与 /api 后端代理
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // Tailwind CSS v4（CSS-first 配置，见 src/styles/ui.css）负责布局与视觉体系（UI/UX 重构设计 §2）
  plugins: [vue(), tailwindcss()],
  // 生产以 /portal/ 子路径挂在同一站点下（与运营站 web 同域部署，见 deploy/nginx 站点示例）；
  // 开发态直连 5181 时同样带该前缀（http://localhost:5181/portal/），与生产路径形态保持一致
  base: '/portal/',
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    // 5181：与运营站 web（5180）并存，strictPort 占用时立即失败而非跳号，
    // 避免静默漂移到其他端口后代理定位 / 联调错乱
    port: 5181,
    strictPort: true,
    proxy: {
      // 开发环境下将 /api 请求代理到后端服务，规避跨域（与 web 代理目标一致）
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
  // Vitest 单元测试：jsdom 环境支持路由与组件用例（用例显式 import from 'vitest'）
  test: {
    environment: 'jsdom',
    include: ['src/**/*.spec.ts'],
  },
})
