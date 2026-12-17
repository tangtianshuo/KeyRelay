// 环境类型声明：Vite 客户端类型与门户自定义 VITE_ 环境变量的类型补充（M1 接入后端接口时按需登记）
/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** API 基础路径（开发环境经 Vite 代理转发到后端，缺省走同源 /api） */
  readonly VITE_API_BASE_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
