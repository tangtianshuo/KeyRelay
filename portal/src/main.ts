/*
 * 作者: Void
 * 创建: 2026-12-17
 *
 * 描述: 门户应用入口：装配 Pinia 与路由并挂载根组件（C 端轻量骨架，无全局组件库依赖）
 */

import { createPinia } from 'pinia'
import { createApp } from 'vue'

import '@/styles/main.css'
import '@/styles/ui.css'

import App from './App.vue'
import router from './router'

const app = createApp(App)

app.use(createPinia())
app.use(router)

app.mount('#app')
