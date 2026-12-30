# Dovspace 开发者手册

[项目分工](#项目分工) · [Skill、CLI 与 API](#skillcli-与-api) · [Paseo 开发](#paseo-开发) · [验证与发布](#验证与发布) · [维护和版本](#维护和版本)

第一次参与开发，先查[代码在哪个仓库](../dovspace-tasks.md#去哪里改)，再按[本地开发指南](../development.md#running-the-dev-server)准备环境。要了解当前进度和未验收项，查看[开发任务清单](../dovspace-tasks.md)。

要验证跨设备登录与本地模式，先[启动独立账号服务](../../services/account/README.md)，再对照[统一账号计划](../dovspace-account-plan.md)和[验证范围](../qa-evidence/dovspace-account/README.md)。PM 登录、主机连接和插件授权见[身份与权限](authentication.md)。

## 项目分工

| 模块                                                               | 负责什么                                                             | 继续阅读                                                                                                                              |
| ------------------------------------------------------------------ | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| [Bots 助手](bots.md)                                               | 私聊时向专业助手提问，群聊时分工，从原消息跟踪问题、返工和风险       | [技术架构路线图](bots-architecture.md) · [派发与工作卡](bots.md#从讨论到返工) · [协作实证](../bots-collaboration.md)                  |
| [Paseo 与 Agent](../agent-lifecycle.md)                            | 连接执行主机，管理 Agent 会话、工具请求和运行状态                    | [主机架构](../architecture.md) · [权限](../permissions.md)                                                                            |
| [项目管理（PM）](../pm-integration.md)                             | 管理成员授权、项目、任务修订、成果和正式审核。Paseo 负责嵌入 PM 页面 | [页面接入](../pm-integration.md#same-origin-embed) · [插件与自动化](../pm-plugin-automation-plan.md)                                  |
| [PM 项目页面改造计划](../projects-refactor-plan.md)                | 比较同名项目、就地预览任务，从概览定位受阻任务和前置项               | [分阶段验收](../projects-refactor-plan.md#验收清单) · [已有走查](../qa-evidence/weekly-planning/README.md)                            |
| [项目桌面](../qa-evidence/project-desk/README.md)                  | 配置时钟、快讯与专注计时，查看会话模型、交付和自动化                 | [注册组件](../qa-evidence/project-desk/README.md#注册组件) · [验证记录](../qa-evidence/project-desk/README.md#个人组件与标签验证记录) |
| [Inbox 收件箱](usage-checklist.md#r9-派工与处理收件箱)             | 从个人通知找到原评论，从交付提醒回到待处理的请求                     | [阅读与回复设计计划](../inbox-design-plan.md) · [回查交付版本](../workbench.md#从提醒回到原版)                                        |
| [Workbench 工作台](../workbench.md)                                | 通过目录插件交接执行，在 PM 工作台对照交付版本、证据和验收标准       | [发起执行](../workbench.md#从任务到-agent-执行) · [回传与恢复](../workbench.md#回传与恢复)                                            |
| [Storyboard 故事板](../storyboard-refactor.md)                     | 按用户场景追溯需求变化、产品取舍和对应成果                           | [产品地图](../storyboard-refactor.md#sb-02--产品地图与个人集合) · [项目回顾](../workbench.md#讲解与项目回顾)                          |
| [Intelligent UI](../../public-docs/skills.md#interactive-displays) | 在会话中展示可交互的内容                                             | [内置插件与快照同步](../plugins.md#built-in-plugins)                                                                                  |

## Skill、CLI 与 API

用[跨月周报](workflows.md)练习从阅读需求到复核成果，或按下表查找具体命令和字段。

| 你要做的事                                      | 从这里开始                          | 查具体定义                                                                                                                                                       |
| ----------------------------------------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 给 Agent 一项明确的工作                         | [选择 Skill](skills.md)             | [分发来源与版本](reference/skills.md)                                                                                                                            |
| 通过 Python、JSON 或 MCP 建项目、分配任务和交付 | [Dovspace Agent SDK](agent-sdk.md)  | [可分发包快速接入](../../python/README.md) · [权限诊断](authentication.md#核对-agent-与-mcp-的写入权限) · [正式验证](../qa-evidence/pm-agent-sdk/live-access.md) |
| 确认某项能力有哪些入口                          | [能力对照表](capability-mapping.md) | [PM 工具与所需权限](reference/pm-tools.md)                                                                                                                       |
| 在终端读写任务或写脚本                          | [CLI 使用指南](cli.md)              | [完整命令帮助](reference/cli-options.md)                                                                                                                         |
| 把项目数据接入自己的应用                        | [PM HTTP API](pm-api.md)            | [操作、参数与状态码](reference/pm-operations.md)                                                                                                                 |
| 管理执行目录、会话和 Run                        | [Agent HTTP API](agent-api.md)      | [已注册路由](reference/agent-routes.md)                                                                                                                          |
| 从简报走到成果复核                              | [跨月周报演练](workflows.md)        | [可运行示例](examples/README.md)                                                                                                                                 |
| 处理登录、冲突、断线和超时                      | [身份与权限](authentication.md)     | [排错与恢复](troubleshooting.md)                                                                                                                                 |

### 第一次使用

在 `dovspace-paseo` 根目录运行。代码示例使用 Node 24.21.0。手册将相邻的 `../project-management-agent-v4` 简写为 `PM/`。两仓分别安装各自的依赖，PM 使用 pnpm 11，Paseo 使用 npm。阅读本目录中的参考表无需启动服务。

先看一个只读工具的输入和它对应的 HTTP 操作。下面三条命令均不需要登录。

```bash
npm run pm:work -- --help
node docs/developer/examples/inspect.mjs tool pm_task_brief
node docs/developer/examples/inspect.mjs api taskBrief
```

如果本机可运行 Docker，用 `npm run pm:docs:example` 创建一次性演练环境。脚本比较同一任务的三份简报，写入一条测试进度并按原请求查证。操作真实项目前，先完成[身份核对](authentication.md)。

### 分清入口

- **Skill** 提供执行步骤、输出要求和停止条件。可以只分析已有材料。读写项目还需要调用者有权使用的工具。
- **PM 工具** 如 `pm_task_brief` 接收结构化参数。CLI 和集成方既可以使用工具，也可以调用 PM 的专用业务接口。
- **Agent 服务** 管理会话、Provider 和执行。PM 管理项目权限、任务修订与交付事实。根据[回执](workflows.md#从成果回查执行)核对两端记录。
- 使用 Paseo 管理主机、终端或编程 Agent 时，查阅 [Paseo CLI](../../public-docs/cli.zh-CN.md)、[编排技能](../../public-docs/skills.zh-CN.md)和 [SDK](../../public-docs/sdk/reference.zh-CN.md)。

## Paseo 开发

规划按钮、页签、面板和交付预览的操作反馈，见[组件动效实施计划](../component-motion-plan.md)。其中列出已有动效、浏览器抽测和各端复验方法。

| 开发任务               | 指南                                                                                                                                                                                                                 |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 理解产品和界面         | [产品原则](../product.md) · [Dovspace 设计哲学](../dovspace-design-principles.md) · [界面术语](../glossary.md) · [设计](../design.md) · [PM 主题对齐](../refactors/pm-style-alignment.md)                            |
| 修改页面、导航和通知   | [Expo Router](../expo-router.md) · [移动面板](../mobile-panels.md) · [文件侧栏](../explorer-sidebar.md) · [文件图标](../file-icons.md) · [通知](../notifications.md)                                                 |
| 开发跨端控件           | [Unistyles](../unistyles.md) · [表单](../forms.md) · [悬停](../hover.md) · [浮层](../floating-panels.md) · [菜单](../menus.md) · [快捷键](../keyboard-shortcuts.md)                                                  |
| 调整会话显示           | [时间线同步](../timeline-sync.md) · [流式性能](../agent-stream-performance.md) · [展开与收起](../agent-stream-disclosure.md) · [Markdown](../markdown-renderer.md) · [原生文本选择](../native-text-selection.md)     |
| 调试终端               | [工作进程](../terminal-worker.md) · [活动状态](../terminal-activity.md) · [渲染](../terminal-rendering.md) · [延迟](../terminal-performance.md)                                                                      |
| 接入插件和模型提供方   | [插件开发](../plugins.md) · [Provider](../providers.md) · [自定义 Provider](../custom-providers.md) · [OpenCode 事件](../opencode-global-event-baseline.md) · [代码托管](../forge-providers.md)                      |
| 修改守护进程和通信协议 | [数据模型](../data-model.md) · [文件监听](../file-observation.md) · [协议兼容](../protocol-compatibility.md) · [消息校验](../protocol-validation.md) · [RPC 命名](../rpc-namespacing.md)                             |
| 排查远程访问           | [主机连接](../connected-hosts.md) · [服务代理](../service-proxy.md) · [Hub](../hub.md) · [Hub 安全](../../public-docs/hub/security.md) · [Relay 安全](../relay-endpoint-security.md) · [威胁模型](../../SECURITY.md) |
| 更新翻译               | [应用](../i18n.md) · [网站](../website-i18n.md)                                                                                                                                                                      |

## 验证与发布

从写计划到复验，沿用[统一验收标准](acceptance.md)。先套用[任务模板](acceptance.md#可复制的任务模板)，再按[交付类型](acceptance.md#按交付类型选检查)选择检查。[完整样例](examples/acceptance.md)涵盖失败反例、版本对照、人工评审和资源成本。

从登录到正式审核的走查结果见[64 项主线修复复测](../qa-evidence/usage-mainline/retest/README.md)。可对照[首次实测](../qa-evidence/usage-mainline/README.md)查看每项变化、验收证据及受阻条件。

- **提交改动前**，按[编码规范](../coding-standards.md)和[本地测试范围](../testing.md#running-tests-locally)检查改动。用[隔离主机](../ad-hoc-daemon-testing.md)复现会话问题，用[主机日志](../development.md#daemon-logs)排查失败。
- **核对使用流程时**，从[完整使用流程核查清单](usage-checklist.md)逐项检查注册、Agent 对话、PM、GitHub、Bots、自动化和 Workbench 验收。按 [QA 指南](../qa.md)记录版本、操作和未测平台。按需查看 [PM 联调](../pm-integration.md#verification)、[移动端测试](../mobile-testing.md)和 [Electron 截图](../browser-capture-harness.md)。
- **准备发布时**，查看 [Android 构建](../android.md)、[Docker](../docker.md)和[发布流程](../release.md)。[PM 体验路线图](../pm-experience-roadmap.md)和[任务功能对照](../better-paseo-tasks-vs-pm.md)用于规划，交付状态以[验收记录](../dovspace-tasks.md#开发进度)为准。

## 维护和版本

新增专题时，在本页对应栏目添加链接。操作指南、设计计划和验收记录各自维护，跨页引用原文。

Skill、CLI 与 API 的 `reference/` 从当前两仓生成，反映工作区代码。实际部署还要比对 `/openapi.json`、`/agent/api/runtime` 和当前账号的可用工具。历史验收见[任务清单](../dovspace-tasks.md#项目-skillcli-与-api)。

1. 只在可信的 PM 签出中运行生成器。它会加载本地 PM 代码、读取 CLI 帮助和 Hono 路由，不需要启动主机或登录。可用 `PM_REPO` 指定参考表和示例读取的目录。`pm:work` 固定使用相邻仓库。
2. PM 维护者在 PM 根目录运行 `pnpm contracts:check` 和 `pnpm check:docs`。更新公开接口时同步维护 `docs/architecture/pm-api.md` 的附录。检查会匹配方法、路径和 operationId。
3. 若 PM 的公开契约已变，先按[契约刷新步骤](../pm-integration.md#refresh-the-contract)对齐已提交的来源及宿主适配器。
4. 在 Paseo 根目录运行 `npm run pm:docs:sync`，审阅五份参考表的差异，更新受影响的中文说明和例子，再运行 `npm run pm:docs:check`。检查只读，核对参考表、手册内的相对链接、Skill 覆盖、工具名和引用的接口，发现过期内容时返回非零。业务参数或恢复流程改变时重跑演练。

PM 详细指南位于 `PM/docs/guides/cli.md`、`PM/docs/guides/agent-chat.md`，分发说明位于 `PM/plugins/dovspace-pm/README.md`。本仓库的集成配置和已验证范围见 [PM 接入指南](../pm-integration.md)。
