# 通知、安全与任务入口

2026-12-26 · [逐页对比图册](index.html) · [设计规范](../../design.md) · [PM 集成](../../pm-integration.md)

对比图左侧为修改前，右侧为修改后。桌面 1440 × 900，手机 390 × 844。图册可打开原图。两轮使用同一批隔离样例、账号、项目和任务，中文浅色、100% 缩放。手机为 Chrome 触屏模拟。

## 三个样板

| 页面          | 桌面对比                       | 手机对比                     | 英文深色                                                                                    |
| ------------- | ------------------------------ | ---------------------------- | ------------------------------------------------------------------------------------------- |
| R1 通知概览   | [1440](notifications-1440.png) | [390](notifications-390.png) | [1280](states/notifications-en-dark-1280.png) · [320](states/notifications-en-dark-320.png) |
| R3 安全与访问 | [1440](security-1440.png)      | [390](security-390.png)      | [1280](states/security-en-dark-1280.png) · [320](states/security-en-dark-320.png)           |
| R2 任务详情   | [1440](task-1440.png)          | [390](task-390.png)          | [1280](states/task-en-dark-1280.png) · [320](states/task-en-dark-320.png)                   |

PM Web 新增 `features/pm/components/NavigationRow.tsx`。用 `NavigationGroup` 标注整组用途，用 `NavigationRow` 包住图标、标题、可选状态和方向箭头。每行只有一个目的地。内部页面保留 Link，站外页面使用独立窗口和外链图标。开关与操作按钮放在导航行之外。文字较长时状态移到标题下方。保留正文链接及其余设置页现有的 `SettingLink`。

- [x] **R1 通知概览。** 六个入口的外框高度从 20px 增加到 48px。实测点击桌面通知的行首、空白、状态和箭头，键盘 Enter 进入同一页面。逐一打开其余渠道、优先类别和个人收件箱。五个设置入口在浏览器后退后均恢复原行焦点和位置。另在隔离账号切换优先收件箱、刷新并恢复原值。
- [x] **R3 安全与访问。** 三个登录设置、两个应用设置和一个 GitHub 入口分成两组。站内入口均实测打开与后退。核对了 GitHub 站点、目标地址和新窗口属性。未访问第三方账号，也未修改密码或授权。
- [x] **R2 任务详情。** 主操作使用现有 Button 和 DropdownMenu。任务成果导航保留任务与版本。交付核对、开发依据、知识动态、知识候选按一次 Esc 关闭，焦点回到原按钮或更多菜单。打开评论框自动聚焦，输入后刷新评论列表仍保留草稿。未发布评论。另在隔离任务中发布两份成果，选择较早发布的 v2，打开成果详情后核对历史版本和正文，再从任务进入核对验收。

| 操作         | 桌面                              | 手机                             |
| ------------ | --------------------------------- | -------------------------------- |
| 任务更多操作 | [菜单](states/menu-1440.png)      | [菜单](states/menu-390.png)      |
| 交付核对     | [面板](states/delivery-1440.png)  | [面板](states/delivery-390.png)  |
| 知识候选     | [面板](states/knowledge-1440.png) | [面板](states/knowledge-390.png) |
| 添加评论     | [草稿](states/comment-1440.png)   | [草稿](states/comment-390.png)   |
| 选择指定成果 | [任务](states/picked-1440.png)    | [任务](states/picked-390.png)    |
| 核对历史版本 | [工作台](states/version-1440.png) | [工作台](states/version-390.png) |

## 版本与验证范围

- Paseo `9059becaf`、PM `6b8cb61e` 上的工作树含本地变更。三个页面由相邻 PM 仓库的 `apps/web/src/features/pm` 提供。主图使用本机 Paseo 原前端 `index-Y0qmdnAh.js` 与新版 `index-DoZS2WqF.js`，改前 956 个文件与上一版发布包逐一匹配。独立 PM 以 `index-CdhPAiat.js` 为基线，更新到 `index-COhbVtp8.js`。两个发布包分别叠加本次 14 个文件的变动，保留两端既有功能差异。独立 PM 原版本未提供同一交付核对入口，其余三个面板已复测。
- Linux Chrome 138.0.7204.92 通过 PM 正式页面路由访问隔离的 PostgreSQL、Worker、API 和 Markdown 工作区，基于 `scripts/pm/projects-fixture.mjs`。未写入正式工作区。英文深色复查布局和点击范围。业务操作未连接真实 Agent、代码托管、CI 和邮件服务。截图中的服务不可用提示对应隔离环境。未测试 Electron 和 iOS、Android 真机。
- PM Web 类型检查、修改文件 ESLint、Vite 生产构建和 23 项定向测试通过。测试涉及 `project-displays-model`、`task-review-model` 和 `task-brief-presentation`。Paseo 根目录 `npm run typecheck`、`npm run lint` 通过。
- 本机 3224、3225 和 8081 的 `/pm/` 已验证新入口、主脚本、样式和未登录页面。旧版哈希资源仍然可访问。未重启服务。会话与持久化仍沿用 Agent Chat 的现有实现，统一设计尚未收口。
