# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 最高优先级规则

**[rules/base.md](rules/base.md) 是本仓库最高优先级的 AI 工作规则，任何任务开始前先遵循该文件。**

规则文件经 `@` 导入语法随本文件自动注入上下文（会话启动即全文生效，无需主动读取；`base.md` 优先级最高）：

@rules/base.md
@rules/code-style.md
@rules/testing.md
@rules/branding.md

## 项目现状

KeyRelay 是**虚拟密钥（成品卡密）商城**，fork 自 AppHub 应用管理平台（底座框架 n-1）并于 2026-12-17 完成 **M0 工程隔离 + M1 供货 / M2 交易 / M3 支付与售后全量交付**（M4 部署资产就绪，真实渠道联调待商户资质、试卖待域名与收款主体）。业务文档链：[独立开发规划](docs/虚拟密钥商城/独立开发规划.md)（里程碑总纲）→ [商城核心设计](docs/虚拟密钥商城/商城核心设计.md)（领域模型 / 接口契约 / 交易流程，**业务开发以此为准**）→ [上线运行手册](docs/虚拟密钥商城/上线运行手册.md)。

**结构**：一个后端 + 两个前端 + 一套浏览器验收——

- `server/`（NestJS 11 + TypeORM + PostgreSQL）：系统底座（认证 / 用户 / 角色 / 部门 / 岗位 / 字典 / 参数 / 操作日志 / 登录日志九域 + 全局 Guard 链「签名 → JWT 认证 → 权限」+ 权限注册表 + 统一响应 / 异常 / 审计 / 限流 / 签名）+ 会员域（凭证五类型 / 双令牌 / 防爆破锁定 / 验证码通道 / 管理端，网页会话无应用维度）+ **shop 商城模块**（供应商 / 商品 / 批次 / 卡密 / 订单 / 工单六域，错误码段 007）+ **payment 支付模块**（渠道适配层：mock 演练 + 微信 Native + 支付宝当面付，回调 / 查单退避 / 每小时 sweep 兜底，错误码段 008）。卡密 AES-256-GCM 加密（`KEYRELAY_KEY_ENC_KEY`）+ HMAC-SHA256 指纹去重（`KEYRELAY_KEY_FINGERPRINT_KEY`），双钥分离、生产 fail-fast；下单在 PG 事务内 `FOR UPDATE SKIP LOCKED` 选码预留，支付核对与交付同事务，超时关单仅「渠道确认未付」才释放
- `web/`（运营站，端口 5180）：平台员工用——运营工作台（待办占位卡）+ 商城管理五页（入驻审核 / 商品审核定价 / 订单查询 / 支付异常 / 售后工单，权限点 `shop:*`）+ 系统管理八页 + 个人中心
- `portal/`（商城门户，端口 5181，生产挂 `/portal/` 子路径）：采购人 / 供应商用——会员注册登录（真实接口 + 刷新重放）、商品目录 / 详情 / 下单 / 支付结果轮询 / 取码（一键复制）/ 我的订单 / 售后工单 / 供应商工作台（入驻 / 商品 / 卡密导入）；C 端轻量骨架（`--portal-*` token，无 UI 库）
- `e2e/`（Playwright）：双站点（web 5180 + portal 5181）浏览器验收；全链路用例依赖真实后端，无库环境自动跳过

**会员域精简要点**（相对 AppHub 时代）：去应用维度——令牌载荷只剩 `sub`、refresh token 不绑应用、登录锁定与登录日志维度为 `(credentialType, identifier)`、会员无 `registeredAppId`；开放接口从「AppKey + HMAC 签名」改为普通网页会话（`/api/member/auth/*`，@Public 免管理端 JWT，用户态接口挂 `MemberAuthGuard`）；NOVA、introspect 订阅段、会员身份端口已删除。

**关键约定**：种子账号 admin / admin123（初始口令经参数 `system.user.init-password` → env → admin123 三级兜底；仅见于 README 等开发者文档，登录页不展示，对外部署后应立即在个人中心改密）；**迁移为唯一建表通道**（本地 `.env` 的 `DB_SYNC` 已关，生产强制关闭并告警）；独立业务库默认名 `keyrelay`（configuration 有防回归测试断言模板与默认值不得指向 `apphub`）；前端端口 5180（web）/ 5181（portal）均 `strictPort`；`@nestjs/jwt` 锁 **11.x**（12 为 ESM-only，Jest CJS 不兼容）；member JWT 密钥经 `MEMBER_JWT_SECRET` 配置（生产启动 fail-fast 校验非默认值）；短信 / 邮件通道经 `SMS_*` / `MAIL_*` 配置（生产缺配置启动 fail-fast，非生产降级 log 通道）。

**验证基线**：`pnpm check` 全绿（server 单测 346 + 后端 e2e 48——含真实 PostgreSQL **交易演练七场景**〔并发抢码 / 迟到回调 / 流水占用 / 退款不回库等，无库自动跳过〕）。

## 语言约定

**全局使用中文思考和对话**：与用户的交流、思考过程一律使用中文。

所有文档、代码注释、接口描述、提交信息均使用**中文**撰写。

## 项目概述

KeyRelay：**虚拟密钥商城**——供应商导入卡密、平台审核定价上架、采购人下单支付取码、售后工单与对账。基于企业级全栈框架底座（n-1）二次开发，工程规范延续底座的 vibe coding first 范式。pnpm workspace 单仓库（monorepo）：

- `server/` —— NestJS 11 + TypeORM + PostgreSQL 后端 API
- `web/` —— Vue 3 + Pinia + Element Plus 运营站 SPA
- `portal/` —— Vue 3 商城门户（C 端轻量骨架，独立于运营站的布局与 token 体系）
- `e2e/` —— Playwright 浏览器端到端测试（页面 → Vite 代理 → 后端 API 全链路验收）
- `docs/` —— 中文开发文档
- `rules/` —— AI 工作规则（base.md 最高优先级）
- `scripts/` —— 工程化脚本

## 常用命令

在仓库根目录执行（必须使用 pnpm，不要用 npm/yarn）：

| 命令 | 作用 |
| --- | --- |
| `pnpm install` | 安装全部依赖（自动安装 lefthook 提交钩子） |
| `pnpm dev` | 并行启动后端 + 两站点（server / web / portal） |
| `pnpm dev:server` / `pnpm dev:web` / `pnpm --filter portal run dev` | 单独启动后端（watch）/ 运营站 / 门户 |
| `pnpm build` | 构建后端与两站点 |
| `pnpm test` | 单元测试（server Jest / web Vitest / portal Vitest） |
| `pnpm test:e2e` | 后端 e2e 测试（无需真实数据库，DataSource 已打桩） |
| `pnpm test:e2e:web` | 浏览器端到端测试（Playwright，条件 webServer 自动拉起后端与两站点、复用本机 Chrome/Edge；无库环境自动回退为仅前端，全链路用例跳过；`E2E_BROWSER=msedge` 可切 Edge） |
| `pnpm --filter server migration:run` | 数据库迁移：执行未跑的迁移（另有 `migration:generate -- src/migrations/<名称>` 生成、`migration:revert` 回退） |
| `pnpm check` | 一键自检：lint + 类型检查 + 单测 + 后端 e2e（完成定义，见 rules/base.md） |
| `pnpm lint` | 各子包 ESLint 检查并修复 |
| `pnpm type-check` | 前端 vue-tsc 类型检查（web + portal） |

VS Code 调试：`.vscode/launch.json` 提供一键配置（仅前端 / 仅后端 / 前后端同步）。后端为 `launch` 模式直接以调试方式运行 `pnpm --filter server run dev:debug`，停止调试即终止进程；前端调试主体是浏览器页面，Vite 经 `preLaunchTask` 后台启动、`postDebugTask` 随会话终止。

## 架构

### 整体

- 前后端同仓库、独立构建，pnpm workspace 管理（server / web / portal / e2e 四子包）
- 端口约定：后端 **3000**（全局路由前缀 `/api`，Swagger 在 `/api-docs`）、运营站 **5180**、门户 **5181**（均 `strictPort`，占用即失败）；PostgreSQL **独立部署**（独立业务库默认名 `keyrelay`，连接信息经 `server/.env` 配置）
- 请求链路：浏览器 → Vite 代理 → NestJS Controller → Service → TypeORM Repository → PostgreSQL

### 工程化设施

- **提交门禁**（lefthook，钩子随 `pnpm install` 自动安装）：pre-commit 对暂存代码文件自动修复格式——server 走 ESLint 修复并重新暂存，web 走 lint-staged（ESLint 修复 + CSS prettier）；commit-msg 校验提交信息格式 **`【动作】模块 - 内容概述`**（动作两字为主：新增 / 修改 / 修复 / 移除 / 重构 / 优化；模块如 `server` / `web` / `portal` / `e2e` / `文档` / `工程化` / 业务模块名）
- **编辑器一致性**：`.editorconfig`（缩进 / 换行 / 文件末尾）+ `.vscode/settings.json`（保存即 ESLint 自动修复、LF 统一）
- **测试分层**：单元测试（server Jest / web·portal Vitest，`*.spec.ts` 与源码同目录）→ 后端 API e2e（`server/test/`，supertest，DataSource 打桩）→ 浏览器全链路 e2e（`e2e/`，Playwright）；**写不写、写到什么程度按风险分级取舍，不逐文件配 spec**，细则见 [rules/testing.md](rules/testing.md)
- **完成定义**：改动完成的标志是根目录 `pnpm check` 全绿（详见 [rules/base.md](rules/base.md)）

### 后端（server/）

- **配置**：环境变量（`.env`，模板 `.env.example`）→ `src/config/configuration.ts` 汇总 → `ConfigService` 读取。业务代码**不直接读 `process.env`**；`configuration.spec.ts` 守护「默认值与模板不得指向历史 apphub 库」的隔离契约
- **数据库**：`TypeOrmModule.forRootAsync` 装配；`autoLoadEntities: true` —— 新实体只需在业务模块中 `forFeature([...])` 注册；业务实体**一律继承** `common/orm/base.entity.ts` 的 `BaseEntity`（uuid 主键 + 审计字段自动填充 + 软删，ADR-004）；表 / 列名蛇形小写（`SnakeNamingStrategy`）；`DB_SYNC=true`（仅开发）自动同步表结构，**生产强制关闭并告警**，建表与升级走 `migration:run`（实体为 schema 唯一事实源，见 [docs/决策/ADR-005](docs/决策/ADR-005-数据库迁移策略.md)）。迁移链为 KeyRelay 独立八段：uuid 扩展 → system 底座表 → 种子 → system 扩展表 + 字典种子 → 精简版 member 表 → shop 四表 → 交易四表
- **业务模块**：按领域放 `server/src/modules/<领域>/`，生成骨架：`pnpm --filter server exec nest g resource modules/<领域>`；现有 `system`（底座）/ `member`（会员）/ `shop`（商城六域）/ `payment`（渠道适配）四模块；shop 与 payment 的装配解耦：OrderService 由 ShopModule 导出、PaymentModule 引入，渠道注册表经 ModuleRef 懒解析（避免循环依赖）
- **全局设施**（main.ts）：路由前缀 `/api`、ValidationPipe（transform + whitelist + forbidNonWhitelisted）、CORS、Swagger（`SWAGGER_ENABLED` 控制）
- **横切中间件**（`common/middleware/`，经 AppModule 的 NestModule 注册，e2e 自动继承）：请求上下文（每请求开启 AsyncLocalStorage 域，供审计填充读取操作人）→ 安全响应头（全部响应注入 6 个防御头）→ 请求访问日志（`/api` 业务接口输出一行：方法 / 路径 / 状态码 / 业务 code / 耗时；业务 code 由拦截器与异常过滤器回填到 request）
- **认证与权限**（`modules/system/`，详见 [权限设计](docs/指南/权限设计.md)）：全局 Guard 链 **签名 → JWT 认证 → 权限**（APP_GUARD 数组顺序）；`@Public()` 豁免 JWT、`@SkipSignature()` 豁免签名；接口挂 `@RequirePermissions(...权限点常量)`（OR 语义）；无状态 JWT（Bearer + 逐请求查库存在性校验，ADR-003）；权限点注册表为**多模块聚合**——新模块在模块自己的 `permissions.ts` 登记清单、模块 `onModuleInit` 中 `registerModule` 接入（首段 = 模块名，启动期 fail-fast），错误码常量在 `error-codes.ts` 登记（模块段唯一，现行分段：通用 000 / system 001 / member 004 / shop 007 / payment 008）
- **错误码**：九位分段体系（模块 / 子域 / 序号各 3 位，`ErrorCode` 常量为唯一出处，通用段见 `common/errors/error-code.ts`；`BusinessError` 默认未分类业务码 999），详见 [统一响应与异常处理设计](docs/指南/统一响应与异常处理设计.md)
- **测试**：Jest。单元测试与源码同目录（`*.spec.ts`）；e2e 在 `test/`，通过 `overrideProvider(getDataSourceToken())` 打桩跳过真实数据库

### 前端（web/ 运营站 与 portal/ 门户）

- **运营站 `web/`**：主布局 `src/layouts/default/`（顶栏 / 侧栏 / 标签栏 / 内容卡片）+ 槽位注册表；页面 = 运营工作台（`/home`，四张待办占位卡）+ 系统管理八页 + 个人中心；`--apphub-*` 设计 token 明暗双套 + 992px 断点自动收起；**列表表格一律用 `src/components/ApphubTable/`**（vxe-table v4 薄封装，列宽 / 列序拖拽按路由持久化）
- **门户 `portal/`**：C 端轻量骨架（Pinia + vue-router，无 Element Plus），样式走 `--portal-*` 局部 token，不消费运营站的布局系统与 `--apphub-*` token；Vite `base: '/portal/'`（生产子路径挂载，开发态同前缀）
- **API 调用统一走各自站点的 axios 实例**（web：`src/api/http.ts`；portal 的 HTTP 封装随 M1 接登录接口时建立），组件内不直接创建 axios；token 自动注入，401 清令牌，业务错误 reject `ApiError`（携分段 code）
- **状态按领域拆分至 `src/stores/`**；路由在 `src/router/index.ts` 静态注册（业务模块拆 `router/modules/` 文件后合并），守卫做登录态校验 + `meta.permission` 无权直链跳 404；菜单由 Layout 子路由树**按权限过滤**生成（ADR-001）；页内按钮粒度用 `v-hasPermi` 指令；**路由 name 一律 PascalCase**（keep-alive 缓存键契约）
- `@` 别名指向 `src/`；TypeScript 项目引用结构（自写 tsconfig.app / tsconfig.node），类型检查用 `vue-tsc --build`
- 单元测试用 Vitest（jsdom 环境 + `@vue/test-utils` 支持组件测试；配置内嵌 `vite.config.ts` 的 `test` 字段，用例与源码同目录 `*.spec.ts`）

### 代码规范

**风格细则见 [rules/code-style.md](rules/code-style.md)，由 ESLint（`@stylistic` + `import-x`）强制，改完代码运行 `pnpm lint` 自动修复。** 要点：结尾无分号、字符串单引号、2 空格缩进、import 分组排序、多行保留尾逗号；**后端日志必须用 Nest `Logger`**（`console.*` 被 lint 禁止）；前端开发期允许 `console.warn`/`console.error`。

- ESLint 9 扁平配置：server 为 typescript-eslint 类型感知检查；web / portal 为 eslint-plugin-vue + typescript-eslint
- 修改文件时保留原头部注释中的作者与创建时间，不据为己有
