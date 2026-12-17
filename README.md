<div align="center">

# KeyRelay · 虚拟密钥商城

**成品卡密浏览购买 · 支付交付 · 取码售后**

NestJS 11 · TypeORM · PostgreSQL ｜ Vue 3 · Pinia · Element Plus

[快速开始](#快速开始) · [仓库结构](#仓库结构) · [部署](#部署) · [开发文档](docs/) · [许可证](#许可证)

</div>

---

## 项目简介

KeyRelay 是**虚拟密钥（成品卡密）商城**：供应商批量导入卡密，平台审核定价上架，采购人浏览下单支付后从本人订单即时取码，售后走工单与人工退款核对。核心约束是**安全交付**——卡密以带认证的加密存储、HMAC 指纹跨商品去重，明文只在取码接口按订单归属鉴权返回，不落列表、日志与导出。

工程底座 fork 自企业级全栈框架（n-1）并已完成独立化改造（M0）：独立业务库（默认 `keyrelay`）、独立迁移链、纯运营站 + 门户两前端、断开原 AppHub 一切依赖。开发路线与业务设计见 [docs/虚拟密钥商城/独立开发规划.md](docs/虚拟密钥商城/独立开发规划.md)。

## 仓库结构

```text
keyrelay/
├── server/                   # 后端服务（NestJS 11 + TypeORM + PostgreSQL）
│   ├── src/
│   │   ├── common/           # 横切设施：拦截器 / 过滤器 / 守卫 / 中间件 / 签名 / 限流 / 审计 / 错误码
│   │   ├── config/           # 环境配置工厂（业务代码不直接读 process.env）
│   │   ├── migrations/       # 数据库迁移（唯一建表通道，含系统底座与种子数据）
│   │   ├── modules/
│   │   │   ├── system/       # 认证授权与系统管理九域（底座保留）
│   │   │   ├── member/       # 会员 / 凭证 / 双令牌 / 登录锁定（门户注册登录与管理端）
│   │   │   ├── shop/         # 商城业务（M1 起：供货 / 目录 / 库存 / 订单 / 售后，规划中）
│   │   │   └── payment/      # 支付（M2/M3 起：渠道适配 / 回调 / 交付，规划中）
│   │   ├── app.module.ts     # 根模块：配置 + 数据库 + 全局 Guard 链装配
│   │   └── main.ts           # 应用入口：全局管道 / Swagger / 启动
│   ├── test/                 # 后端 API e2e（supertest，DataSource 打桩，无需真实库）
│   └── .env.example          # 环境变量模板
├── web/                      # 运营站（平台员工：审核 / 交易查询 / 对账；Vue 3 + Element Plus）
│   └── src/
│       ├── api/              # axios 实例与接口封装（token 注入 / 401 接管 / 签名）
│       ├── components/       # 通用组件（ApphubTable 表格封装 / RowActions 操作列收纳 / 字典与品牌组件）
│       ├── layouts/          # 主布局（顶栏 / 侧栏 / 标签栏 / 内容卡片）
│       ├── router/           # 路由按域拆分 + 登录守卫
│       ├── stores/           # Pinia 状态（外观 / 多标签 / 认证 / 字典）
│       └── views/            # 页面：运营工作台 / 系统管理 / 个人中心（商城管理页 M1 起扩展）
├── portal/                   # 商城门户（采购人 / 供应商；Vue 3 轻量 C 端骨架）
│   └── src/
│       ├── router/           # 首页与会员登录两条路由
│       └── views/            # 首页（品牌 + 商品目录占位）/ 登录页（M1 接真实接口）
├── e2e/                      # 浏览器端到端测试（Playwright；web 5180 + portal 5181 双站点）
│   └── tests/                # 门户站点 / 登录链路 / 布局与多标签 / 系统管理 / 个人中心
├── deploy/                   # 部署资产：发布包打包与部署脚本、server.env 模板、nginx 站点与网关示例、Docker Compose
├── docs/                     # 开发文档（架构 / 指南 / 前端 / 虚拟密钥商城 / 决策 ADR / 接入手册）
├── rules/                    # AI 工作规则（base.md 最高优先级）
├── scripts/                  # 工程化脚本（构建发布、提交信息校验等）
├── Dockerfile                # 备选部署方案：单镜像多阶段构建（后端 + 两站点 + nginx）
└── pnpm-workspace.yaml       # monorepo 工作区配置（server / web / portal / e2e）
```

## 环境要求

| 依赖 | 版本 | 说明 |
| --- | --- | --- |
| Node.js | ≥ 20 | 前后端构建运行基础 |
| pnpm | ≥ 9 | 包管理器（`npm i -g pnpm`） |
| PostgreSQL | 16+ | 独立业务库（默认库名 `keyrelay`），连接信息在 `server/.env` 配置 |

短信 / 邮件验证码通道为**按需配置**：本地开发未配置时走打码日志通道，其余功能不受影响（生产缺配置启动 fail-fast）。

## 快速开始

```bash
# 1. 克隆仓库
git clone <仓库地址> && cd keyrelay

# 2. 安装依赖（同时安装 Git 提交钩子）
pnpm install

# 3. 准备后端环境变量（按本机 PostgreSQL 实际连接信息修改；库与账号默认 keyrelay）
cp server/.env.example server/.env    # Windows: copy server\.env.example server\.env

# 4. 建库并执行迁移（唯一建表通道：底座表 + 种子数据与初始账号）
createdb keyrelay
pnpm --filter server migration:run

# 5. 并行启动后端与两个前端站点
pnpm dev
```

### 访问入口

| 入口 | 地址 | 使用人 |
| --- | --- | --- |
| 运营站（web） | http://localhost:5180 | 平台员工 |
| 商城门户（portal） | http://localhost:5181/portal/ | 访客 / 采购人 / 供应商 |
| 后端 API | http://localhost:3000/api | — |
| 健康检查 | http://localhost:3000/api/health | — |
| Swagger 接口文档 | http://localhost:3000/api-docs | — |

> 运营站内置管理员账号 **admin / admin123**（种子迁移创建，初始口令可由参数 `system.user.init-password` → 环境变量 → 默认值三级兜底；仅见于开发者文档，登录页不展示）。**对外部署后请第一时间在个人中心修改初始口令。**

## 常用命令

在仓库根目录执行（必须使用 pnpm）：

| 命令 | 说明 |
| --- | --- |
| `pnpm install` | 安装全部依赖（并自动安装 Git 提交钩子） |
| `pnpm dev` | 并行启动后端 + 两站点（server / web / portal） |
| `pnpm dev:server` / `pnpm dev:web` / `pnpm --filter portal run dev` | 单独启动某一端 |
| `pnpm build` | 构建后端与两站点产物 |
| `pnpm check` | **一键自检**：lint + 类型检查 + 单元测试 + 后端 API e2e（完成的定义） |
| `pnpm test` | 单元测试（server Jest / web Vitest / portal Vitest） |
| `pnpm test:e2e` | 后端 API e2e（无需真实数据库） |
| `pnpm test:e2e:web` | 浏览器端到端测试（Playwright，自动拉起后端与两站点；无数据库环境自动回退为仅前端，全链路用例跳过） |
| `pnpm --filter server migration:run` | 执行数据库迁移（另有 `migration:generate` 生成、`migration:revert` 回退） |
| `pnpm lint` / `pnpm type-check` | ESLint 检查并自动修复 / vue-tsc 类型检查 |

运行单个测试文件：`pnpm --filter server test -- app.controller`

## 部署

生产部署主方案为 **tar.gz 发布包直部署**：`/opt/keyrelay` 下由 **pm2** 常驻后端进程、全局 **nginx** 提供两站点静态资源（运营站在根路径、门户在 `/portal/` 子路径）与反向代理，`deploy/release.sh` 完成「解包 → 覆盖 → 迁移 → 重启 → 健康探测」。

- 构建入口：`sh scripts/build-release.sh`（产物 `release/keyrelay-release-<时间戳>.tar.gz`）
- 备选方案（单镜像 node + nginx）：`Dockerfile`，两方案共用同一份 `server.env`
- 部署模板与站点示例：[deploy/](deploy/)（`server.env.example` / `nginx-site.conf.example` / `nginx-gateway.conf.example` / `docker-compose.yml`）

## 开发指南

### 新增业务模块

后端模块按领域放 `server/src/modules/<领域>/`，可用 `pnpm --filter server exec nest g resource modules/<领域>` 生成骨架；实体继承 `BaseEntity`、错误码按模块段登记、权限点在模块 `permissions.ts` 登记并于 `onModuleInit` 接入聚合注册表。商城业务模块（shop / payment）按规划文档 §5 的表与路由草案落地。

**建表一律走迁移**（`DB_SYNC` 默认关闭）：实体变更后 `migration:generate` 生成迁移，`migration:run` 落库；带条件索引等 generate 检测盲区须手写迁移。

### 新增前端页面

- 运营站页面放 `web/src/views/`，路由在 `web/src/router/modules/` 按域拆分注册（**route name 一律 PascalCase**，是 keep-alive 缓存键契约）；列表表格一律用 `ApphubTable`，业务组件只消费 `--apphub-*` 设计 token、不硬编码色值
- 门户页面放 `portal/src/views/`，样式用 `--portal-*` 局部 token（独立 C 端风格，不复用运营站 token）

### 提交信息与门禁

提交信息格式 `【动作】模块 - 内容概述`（动作：新增 / 修改 / 修复 / 移除 / 重构 / 优化 等）。`pnpm install` 时由 lefthook 安装钩子：pre-commit 对暂存代码文件自动 ESLint 修复并重新暂存；commit-msg 校验格式（合并类提交自动放行）。

## 测试与验证基线

- **单元测试**：server Jest / web 与 portal Vitest，与源码同目录（`*.spec.ts`），按风险分级取舍（横切设施要求高分支覆盖）
- **后端 API e2e**：`server/test/`，supertest + DataSource 打桩，验证装配与 HTTP 语义
- **浏览器 e2e**：`e2e/tests/`，Playwright 双站点（web + portal）；全链路用例依赖真实后端，无库环境自动跳过

当前基线：`pnpm check` 全绿（server 单测 346 + 后端 e2e 48〔含真实 PostgreSQL 交易演练七场景〕），浏览器 e2e 双站点用例常跑、全链路用例有库环境执行。改动是否完成以 `pnpm check` 全绿为准。

## 开发文档

文档集中维护在 [docs/](docs/)（索引见 [docs/README.md](docs/README.md)），全部中文撰写，按模块与功能分类。业务设计主文档：

- [独立开发规划](docs/虚拟密钥商城/独立开发规划.md) —— 独立化范围、业务形态、交易链路、数据与接口草案、里程碑与验收
- 底座通用设计（架构 / 权限 / 响应与异常 / 请求签名等）见 `docs/架构设计.md` 与 `docs/指南/`

业务开发遵循**文档先行**：先在 `docs/` 对应目录写设计文档，再写代码；实现偏离设计时先更新文档。

## AI 工作规则

[rules/](rules/) 目录是 AI 辅助开发的规则集，生成代码必须遵循：

- [base.md](rules/base.md) —— 最高优先级：文档先行、完成定义（`pnpm check`）、提交信息规范、代码文件头部注释、MIT 许可
- [code-style.md](rules/code-style.md) —— 无分号、单引号、2 空格缩进、import 分组排序、后端统一 Nest `Logger`，由 ESLint 自动强制
- [testing.md](rules/testing.md) —— 风险驱动的测试分层取舍（何时写 / 写在哪层 / 写到什么程度）
- [branding.md](rules/branding.md) —— 品牌化只在前端 UI 层面，框架代码前缀与注释不替换（含与上游同步时的冲突处理约定）

## 交付状态

| 阶段 | 内容 | 状态 |
| --- | --- | --- |
| M0 | 工程隔离：独立仓库 / 配置 / 迁移链，剥离 AppHub 旧业务，portal 门户骨架，两站点品牌化 | ✅（2026-12-17） |
| M1 | 会员与供货：门户真实登录、入驻申请、后台审核定价、商品录入、卡密加密导入上架（AES-256-GCM + HMAC 指纹去重） | ✅（2026-12-17） |
| M2 | 模拟交易：目录 / 下单事务（SKIP LOCKED 选码）/ 模拟支付 / 取码（no-store）/ 超时释放 / 异常列表，交易演练七场景自动化（真实 PG 并发） | ✅（2026-12-17） |
| M3 | 真实支付与售后：微信 Native + 支付宝当面付适配、回调验签、查单退避、工单退款核对、对账导出；**真实渠道联调待商户资质** | ✅（代码就绪，联调待资质） |
| M4 | 上线演练：备份恢复演练脚本、上线核对清单、回滚与降级预案；**试卖待域名与收款主体** | ✅（资产就绪，试卖待外部条件） |

## 许可证

本项目以 [MIT 许可证](LICENSE)开源，许可证全文见仓库根目录 [LICENSE](LICENSE)。
