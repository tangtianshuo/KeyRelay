# KeyRelay 前端 UI/UX 重构设计（Tailwind + InspiraUI 风格动效体系）

> 2026-12-18 · 设计文档 · 两端视觉体系全面重构：Tailwind CSS 负责布局与视觉体系，InspiraUI 风格动效组件（自研实现，复制源码模式）负责交互组件，Motion（motion-v）负责动画能力。范围与决策经评审：**两端全面重构 + 明暗双主题**。

## 1. 背景与目标

现状两端视觉体系分裂且表达力有限：web 运营站为 Element Plus 深度集成（底座同源），portal 为手写 `--portal-*` 浅色 token。目标：

1. **统一技术栈**：两端布局与视觉统一为 Tailwind CSS（utility-first），交互动效组件统一为 InspiraUI 风格的自研组件集（复制源码模式，便于定制与 upstream 隔离），动画统一为 motion-v
2. **明暗双主题**：全页面覆盖，class 切换策略（`html.dark`），CSS variables 承载语义色
3. **Element Plus 退出**：web 端所有页面视觉层换新体系；复杂交互控件以轻量自研替代，无法一步替代的控件列迁移清单（§7）

## 2. 技术选型

| 层 | 选型 | 说明 |
| --- | --- | --- |
| 布局与视觉 | **Tailwind CSS v4**（`@tailwindcss/vite`） | CSS-first 配置（`@theme`），语义色挂 CSS variables 实现明暗切换 |
| 交互组件 | **自研 InspiraUI 风格组件集**（`src/components/ui/`） | 复制源码模式（非 npm 依赖），shadcn-vue 风格 API；`cn()` = clsx + tailwind-merge |
| 动画 | **motion-v**（Motion for Vue） | 入场 stagger、hover 弹性、抽屉/弹窗过渡、数字滚动 |
| 图标 | lucide-vue-next | 线性图标体系（与 InspiraUI 生态一致） |

web 端 Tailwind 关闭 Preflight（`@layer` 按需引入），避免 reset 冲击遗留 Element Plus 控件的过渡期样式。

## 3. 设计 Token（明暗双主题）

语义色 CSS variables（`:root` 明色 / `.dark` 暗色），Tailwind `@theme` 映射为 `bg-*`/`text-*`/`border-*` 工具类：

| 语义 | 明色 | 暗色 | 用途 |
| --- | --- | --- | --- |
| `--ui-bg` / `--ui-bg-card` | 白 / 浅灰 | 深灰 / 近黑 | 页面与卡片底 |
| `--ui-fg` / `--ui-fg-muted` | 近黑 / 灰 | 近白 / 灰 | 主 / 次文本 |
| `--ui-primary` | 蓝（web 沿用既有主色） | 亮蓝 | 品牌动作 |
| `--ui-border` / `--ui-ring` | 浅灰 | 深灰 | 边框与焦点环 |
| `--ui-success` / `--ui-warning` / `--ui-danger` | 语义三色 | 同 | 状态 |

portal 既有 `--portal-*` 与 web 既有 `--apphub-*` 变量**保留不动**（branding 规则：存量一致、不扩大替换），新体系并行生效，页面逐页切换后旧变量随页面废弃自然消亡。

## 4. 自研组件集（两端复用，`src/components/ui/`）

| 组件 | 说明 |
| --- | --- |
| `UiButton` | 变体：primary / secondary / ghost / danger；动效：shimmer 高光扫过（primary）、按压缩放 |
| `UiCard` | 圆角卡片 + hover 升起；可选 `spotlight`（鼠标跟随光斑，InspiraUI 招牌效果） |
| `UiInput` / `UiSelect` / `UiSwitch` / `UiCheckbox` | 表单控件，焦点环动效 |
| `UiBadge` | 状态徽章（成功 / 警告 / 危险 / 信息） |
| `UiDialog` | 弹窗（motion-v 进出场：缩放 + 淡入，遮罩模糊） |
| `UiDrawer` | 侧滑抽屉（滑入过渡） |
| `UiTable` | 轻量语义表格（排序 / 空态 / 行 hover）；web 列表页替换 Element table |
| `UiPagination` | 分页 |
| `UiMessage` | 全局 toast（顶部滑入，success / error / warning） |
| `UiTabs` | 页签（底部指示条滑动动画） |

## 5. 动效清单（`src/components/effects/`）

| 效果 | 用途 |
| --- | --- |
| `FadeIn` / `FadeInGroup`（stagger 交错） | 页面区块与列表入场 |
| `BorderBeam` | 重点卡片边框光束旋转（报价卡 / 工作台核心卡） |
| `ShimmerButton` | 主 CTA（提交询价 / 登录） |
| `NumberTicker` | 关键数字滚动（大厅报价数 / 折扣大字） |
| 页面切换过渡 | router-view 过渡（淡入 + 轻微上移） |
| 骨架屏 | 列表加载态 |

## 6. 页面范围

### 6.1 portal（全面重构，分两批）

壳：PortalHeader（sticky 毛玻璃 + 明暗切换）+ toast 宿主 + 路由过渡。

- **第一批（本次）**：登录 / 注册采购 / 供应商注册（表单样板）、首页（hero + BorderBeam + NumberTicker）、报价大厅（spotlight 卡 + stagger 入场 + 询价弹层）、我的询价（交付信息展开）、供应商工作台（资料 / 报价管理）
- **第二批（交易链路，逻辑密集保号过渡）**：商品详情（本次已切）、结算、支付结果（轮询 / 倒计时）、我的订单、售后工单——保留旧 `portal-*` 样式类运行（main.css 未删），第二批替换时同步适配 e2e 选择器

### 6.2 web（全面重构，分两批）

- **第一批（本次）**：基础设施（Tailwind 关 Preflight 过渡接入 + 语义 token 明暗 + cn 工具 + ui 组件集 + 动效组件）、登录页（BorderBeam 门面动效升级、Element Plus 退出）、全局 toast 宿主（UiMessage 替代 ElMessage 的基础设施就绪）
- **第二批（主布局与页面，Element Plus 逐步退出）**：主布局（侧栏 / 顶栏 / 标签栏 Tailwind 化）、运营工作台、商城五页、系统管理八页、个人中心——各页视觉层换新体系，Element Plus 复杂控件（日期选择等）按 §7 清单退出；退完后卸载依赖

## 7. Element Plus 退出清单

本次替换：Button / Card / Table / Tag / Dialog / Drawer / Pagination / Message / Tabs / Form 控件（Input / Select / Radio / Checkbox / Switch）。**迁移清单（后续退出）**：`el-date-picker`（先以原生 `input[type=date]` 过渡）、`el-upload`（涉及页面上传时自研）。依赖卸载待清单清空后执行。

## 8. 验收

1. `pnpm check` 全绿：两站点 lint / 类型 / 单测适配新 DOM 结构（选择器断言随组件替换同步更新）
2. 浏览器 e2e 30 例全过（断言同步适配新组件结构）
3. 明暗切换全页面无破相（手动核对清单进本页附录迭代）
4. 交互功能零回退：登录 / 注册双入口 / 大厅筛选询价 / 工作台报价维护 / 运营全流程

## 9. 实施顺序

基础设施（依赖 + token + 组件集 + 动效）→ portal 样板页（大厅 + 首页，确立模式）→ portal 其余页面 → web 主布局 + 样板页（询价跟进）→ web 其余页面 → 测试与 e2e 适配 → 全量验证。
