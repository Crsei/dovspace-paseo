# 第二阶段 · 设置页入口

2026-12-26 · [逐页对比图册](index.html) · [第一阶段样板](../pm-action-samples/README.md) · [设计规范](../../design.md)

主图左侧为修改前，右侧为修改后。桌面 1440 × 900，手机 390 × 844。两轮使用同一个隔离账号、工作区和项目，中文浅色主题，缩放 100%。长页面滚动到同一功能区域。图册可以切换设备和截图区域，也可以单独打开原图。

## R4 逐项核对

R4 沿用本次入口盘点的编号。共 15 页、30 组主对比，另有 8 组下半页对比。已逐像素核对 38 张对比图中的左右区域，内容与各自的浏览器原图一致。

| 页面                   | 桌面对比                               | 手机对比                             | 下半页对比                                                                             | 英文深色复查                                                                                                |
| ---------------------- | -------------------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| [x] R4.1 已关联账号    | [1440](connected-accounts-1440.png)    | [390](connected-accounts-390.png)    | [桌面](connected-accounts-1440-detail.png) · [手机](connected-accounts-390-detail.png) | [1280](states/connected-accounts-en-dark-1280.png) · [320](states/connected-accounts-en-dark-320.png)       |
| [x] R4.2 已授权应用    | [1440](applications-1440.png)          | [390](applications-390.png)          | [桌面](applications-1440-detail.png) · [手机](applications-390-detail.png)             | [1280](states/applications-en-dark-1280.png) · [320](states/applications-en-dark-320.png)                   |
| [x] R4.3 GitHub        | [1440](github-1440.png)                | [390](github-390.png)                | —                                                                                      | [1280](states/github-en-dark-1280.png) · [320](states/github-en-dark-320.png)                               |
| [x] R4.4 AI 与 Agent   | [1440](ai-agents-1440.png)             | [390](ai-agents-390.png)             | —                                                                                      | [1280](states/ai-agents-en-dark-1280.png) · [320](states/ai-agents-en-dark-320.png)                         |
| [x] R4.5 自动化        | [1440](automations-1440.png)           | [390](automations-390.png)           | —                                                                                      | [1280](states/automations-en-dark-1280.png) · [320](states/automations-en-dark-320.png)                     |
| [x] R4.6 API           | [1440](api-1440.png)                   | [390](api-390.png)                   | [桌面](api-1440-detail.png) · [手机](api-390-detail.png)                               | [1280](states/api-en-dark-1280.png) · [320](states/api-en-dark-320.png)                                     |
| [x] R4.7 MCP 连接器    | [1440](mcp-connectors-1440.png)        | [390](mcp-connectors-390.png)        | [桌面](mcp-connectors-1440-detail.png) · [手机](mcp-connectors-390-detail.png)         | [1280](states/mcp-connectors-en-dark-1280.png) · [320](states/mcp-connectors-en-dark-320.png)               |
| [x] R4.8 代码与评审    | [1440](code-reviews-1440.png)          | [390](code-reviews-390.png)          | —                                                                                      | [1280](states/code-reviews-en-dark-1280.png) · [320](states/code-reviews-en-dark-320.png)                   |
| [x] R4.9 Agent 编程    | [1440](agent-code-1440.png)            | [390](agent-code-390.png)            | —                                                                                      | [1280](states/agent-code-en-dark-1280.png) · [320](states/agent-code-en-dark-320.png)                       |
| [x] R4.10 Agent 个性化 | [1440](agent-personalization-1440.png) | [390](agent-personalization-390.png) | —                                                                                      | [1280](states/agent-personalization-en-dark-1280.png) · [320](states/agent-personalization-en-dark-320.png) |
| [x] R4.11 成员         | [1440](members-1440.png)               | [390](members-390.png)               | —                                                                                      | [1280](states/members-en-dark-1280.png) · [320](states/members-en-dark-320.png)                             |
| [x] R4.12 团队         | [1440](teams-1440.png)                 | [390](teams-390.png)                 | —                                                                                      | [1280](states/teams-en-dark-1280.png) · [320](states/teams-en-dark-320.png)                                 |
| [x] R4.13 项目         | [1440](projects-1440.png)              | [390](projects-390.png)              | —                                                                                      | [1280](states/projects-en-dark-1280.png) · [320](states/projects-en-dark-320.png)                           |
| [x] R4.14 权限         | [1440](permissions-1440.png)           | [390](permissions-390.png)           | —                                                                                      | [1280](states/permissions-en-dark-1280.png) · [320](states/permissions-en-dark-320.png)                     |
| [x] R4.15 用量与限额   | [1440](usage-limits-1440.png)          | [390](usage-limits-390.png)          | —                                                                                      | [1280](states/usage-limits-en-dark-1280.png) · [320](states/usage-limits-en-dark-320.png)                   |

## 统一的入口规则

- 继续使用 `NavigationGroup`、`NavigationRow` 与 `Button`。`SettingsNavigation` 提供标题和说明，`SettingsLinkRow` 复用当前工作区与设置页标识。每行只对应一个去向。中文桌面和手机各测到 68 条分组导航行，含重复出现的公共入口，行高均为 48px。英文 320px 下长文本允许换行，没有整页横向溢出。
- 已关联账号与已授权应用区分个人绑定、工作区策略和第三方授权。服务名与动作一起显示，斜箭头标明站外去向。检查 GitHub、Slack、Google Calendar 和 Notion 的不同链接名称、键盘焦点与新窗口属性。GitHub 页面单独保留刷新、连接配置和评审入口。
- 自动化的管理、运行历史和 Git 同步与连接配置分组。核对跨到 Agent 的工作区参数与返回地址，打开自动化设置未观察到执行或命令请求。AI 与 Agent 的执行身份使用 `/agent/agents`，用量入口继续传递原来的返回状态。
- API、MCP、代码评审与 Agent 设置把配置、权限和表单操作分开。测试非法地址提示、有效评审链接、本机连接器添加和移除。未访问第三方账号。
- 成员、团队、项目保留表格里的姓名和数量入口。筛选与选中项目使用工作区已有的状态保存机制。项目资料与归档确认分开。权限页保留只读开关，用量页单列 AI 用量与订阅结算。
- 在 13 页分别用桌面键盘和手机触控进入一个关联设置页，返回后检查焦点。另从权限页进入成员目录，从项目页进入第二个项目的 Markdown 后返回。只打开归档确认并取消。

## 交互与只读状态

| 检查项                             | 桌面                                         | 手机                                       |
| ---------------------------------- | -------------------------------------------- | ------------------------------------------ |
| 成员搜索和筛选返回后仍保留         | [1440](states/members-filtered-1440.png)     | [390](states/members-filtered-390.png)     |
| 团队搜索和已归档筛选返回后仍保留   | [1440](states/teams-filtered-1440.png)       | [390](states/teams-filtered-390.png)       |
| 返回时保留第二个项目               | [1440](states/projects-selected-1440.png)    | [390](states/projects-selected-390.png)    |
| 归档确认，已取消                   | [1440](states/projects-confirm-1440.png)     | [390](states/projects-confirm-390.png)     |
| 有效拉取请求生成站外按钮与复制操作 | [1440](states/code-reviews-review-1440.png)  | [390](states/code-reviews-review-390.png)  |
| 本机连接器样例，已移除             | [1440](states/mcp-connectors-added-1440.png) | [390](states/mcp-connectors-added-390.png) |
| 受限成员仅能查看自身权限           | [1440](states/members-readonly-1440.png)     | [390](states/members-readonly-390.png)     |
| 权限开关只读                       | [1440](states/permissions-readonly-1440.png) | [390](states/permissions-readonly-390.png) |
| 缺少编辑和归档权限                 | [1440](states/projects-readonly-1440.png)    | [390](states/projects-readonly-390.png)    |

最后三项来自开发工作树。在隔离浏览器里将工作区列表响应的能力收窄到 `domain.read`，检查界面可见性和禁用状态。没有改变服务端权限。开发工作树有尚未发布的管理员面板，成员和权限页隐藏了面板内重复的文字跳转。两个本机发布包沿用各自原有的管理员与项目操作功能。

## 构建和验证边界

- 相邻 PM 仓库的 `apps/web/src/features/pm` 承载这些页面。两个发布包分别在原版本上叠加本轮 10 个文件的差异，保留其他功能差异。未将开发工作树中的额外面板与其他并行修改打包发布。
- 对比图对应 Paseo 本机 3225 和 8081 的 PM 页面，入口由 `index-DoZS2WqF.js` 更新至 `index-Bjt-Gk9v.js`。独立 PM 3224 由 `index-COhbVtp8.js` 更新至 `index-C4Hali1L.js`。3 个端口的 `/pm/`、新旧入口资源、最新样式和登录页均已复查。没有重启服务。
- 登录后的截图与交互来自 Linux Chrome 138 的正式 PM 页面路由，配合 `scripts/pm/projects-fixture.mjs` 提供的隔离 PostgreSQL、API、Worker 与 Markdown 数据。主图和深色复查使用 Paseo 发布包，另复测了独立 PM 发布包与开发构建的 15 页。手机为 Chrome 触屏模拟。没有写入正式工作区，未测试真实邮件、外部授权、Agent 执行、Electron 或 iOS、Android 真机。
- 两个发布包的类型检查、修改文件 ESLint、Vite 生产构建通过。开发工作树的修改文件 ESLint 和 Vite 构建通过。`catalog-automations` 与 `settings-csv` 共 5 项定向测试通过。图册在 1440、390、320px 三档宽度逐项打开全部 38 组截图并检查原图路径。
- Paseo 根目录 `npm run typecheck` 通过。`npm run lint` 在并行开发的 `scripts/pm/verify-collaboration.mjs` 中报告变量遮蔽和未使用的变量。PM 开发工作树的全量类型检查在 `workbench/Scenarios.tsx:110` 报告 `item.createdAt` 可能为空。用修改前的设置页代码复核，同一处仍报错。
