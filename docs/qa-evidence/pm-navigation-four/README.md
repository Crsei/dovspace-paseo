# 第四阶段 · 业务页面入口

2026-12-26 · [六页对比图册](index.html) · [导航控件尺寸](targets.csv) · [第三阶段](../pm-settings-three/README.md) · [设计规范](../../design.md)

中文浅色主题，桌面 1440 × 900，手机 390 × 844，缩放 100%。左侧为修改前，右侧为修改后。图册可以切换页面和设备、单独打开原图或下载对比图。6 页共 12 组主图，首页另有 4 组补充对比。

## R5 页面核对

| 完成     | 页面         | 桌面对比                    | 手机对比                  | 英文深色复查                                                                          |
| -------- | ------------ | --------------------------- | ------------------------- | ------------------------------------------------------------------------------------- |
| [x] R5.1 | 首页         | [1440](home-1440.png)       | [390](home-390.png)       | [1280](states/home-en-dark-1280.png) · [320](states/home-en-dark-320.png)             |
| [x] R5.2 | 项目概览     | [1440](overview-1440.png)   | [390](overview-390.png)   | [1280](states/overview-en-dark-1280.png) · [320](states/overview-en-dark-320.png)     |
| [x] R5.3 | 项目路线图   | [1440](roadmap-1440.png)    | [390](roadmap-390.png)    | [1280](states/roadmap-en-dark-1280.png) · [320](states/roadmap-en-dark-320.png)       |
| [x] R5.4 | 产品画布     | [1440](canvas-1440.png)     | [390](canvas-390.png)     | [1280](states/canvas-en-dark-1280.png) · [320](states/canvas-en-dark-320.png)         |
| [x] R5.5 | 工作区引导   | [1440](onboarding-1440.png) | [390](onboarding-390.png) | [1280](states/onboarding-en-dark-1280.png) · [320](states/onboarding-en-dark-320.png) |
| [x] R5.6 | 恢复邮箱验证 | [1440](verify-1440.png)     | [390](verify-390.png)     | [1280](states/verify-en-dark-1280.png) · [320](states/verify-en-dark-320.png)         |

首页补充对比包括开始使用清单的[桌面](home-1440-setup.png)与[手机](home-390-setup.png)，以及日历和活动区域的[桌面](home-1440-more.png)与[手机](home-390-more.png)。

## 交互复查

- 项目内 `PageLink` 组合现有 `Button` 和 React Router 的 `Link`。普通跳转保留真实地址，站内返回使用左箭头，新开 PM 标签页保留新窗口与外部箭头。桌面导航控件高度至少 28px，手机至少 44px。表格记录本轮组件在正文中的实测尺寸，侧栏和正文引用不计入。
- 首页使用 `NavigationGroup` 和 `NavigationRow` 展示开始使用清单。实测打开任务、会话、项目、日历、逾期任务、活动与设置引导，分别检查返回路径。
- 概览中的查看任务、交付总览和路线图为独立入口。保留进度数字和风险筛选，实测筛选缺少验收标准的任务、清除筛选、打开交付总览和路线图。
- 路线图和画布保留原有本机草稿机制，复用工作区视图状态与确认弹窗。实测里程碑筛选、取消离开、保留草稿后离开、返回第二个问题、恢复文字与选中节点。多节点样例分别以 110% 和 90% 缩放，核对往返后的画布滚动位置。没有向项目提交草稿、生成计划任务或启动构建。
- 工作区引导显示将保存进度的工作区名称，区分使用和切换。两轮先打开产品画布，再进引导，核对继续上次工作的地址和选择其他工作区的跳转。未变更正式工作区。
- 恢复邮箱验证复查缺少令牌的路径。前往账号安全为主要入口，页面说明如何重新申请。检查进入、跳转和返回的请求，未发出确认或重发请求。未使用真实邮件或验证令牌。

| 交互状态             | 桌面                                         | 手机                                       |
| -------------------- | -------------------------------------------- | ------------------------------------------ |
| 项目概览筛选         | [1440](states/overview-filter-1440.png)      | [390](states/overview-filter-390.png)      |
| 离开前确认           | [1440](states/roadmap-draft-1440.png)        | [390](states/roadmap-draft-390.png)        |
| 返回后恢复文字与问题 | [1440](states/roadmap-restored-1440.png)     | [390](states/roadmap-restored-390.png)     |
| 路线图选中节点和缩放 | [1440](states/roadmap-nodes-1440.png)        | [390](states/roadmap-nodes-390.png)        |
| 产品画布节点和缩放   | [1440](states/roadmap-canvas-nodes-1440.png) | [390](states/roadmap-canvas-nodes-390.png) |

## 版本与范围

- 截图使用本机 3225 和 8081 提供的 PM 前端，修改前 `index-BgxQXu6w.js`，修改后 `index-BIPxh1ZN.js`。独立 PM 3224 从 `index-mxrt6FYB.js` 更新到 `index-B9bwkmfB.js`。基线分别核对 965 和 962 个原版构建文件，两套发布包各应用本轮 19 个文件的差异，保留各自原有的页面和服务能力。已检查三个端口的新旧资源及登录页，未重启服务。
- 登录后通过正式 PM 路由连接隔离 PostgreSQL、API、Worker 与 Markdown 数据。Linux Chrome 138 在两套发布包及开发构建上分别走查六页，主图使用同一个隔离工作区。补充的深色和草稿场景使用 3225 构建。手机为 Chrome 触屏模拟。未测试 Electron、真机、真实 Agent 审阅与运行。截图中的执行服务提示来自隔离环境。
- 两套发布包的类型检查、修改文件 ESLint 与生产构建均通过。首页、概览、项目排期、路线图、首次使用与账号恢复共 49 项定向测试通过。16 组对比图均逐像素核对原图，图册在 1440、390、320px 下分别打开全部图片并核对原图链接。
