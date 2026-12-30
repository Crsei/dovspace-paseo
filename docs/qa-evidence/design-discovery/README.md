# Dovspace 页面走查 · 从第一次使用到独立核对

[回到改造任务 A16–A34](../../dovspace-tasks.md#按设计哲学改造页面) · [设计原则与目标图册](../../dovspace-design-principles.md) · [现有界面规范](../../design.md)

2026-12-26，沿用跨月周报检查三个时刻。第一次能否直接开始，接手时能否判断该做什么，深入核对后能否回到原处。以下是改造前的观察，实施和验收只在[原清单](../../dovspace-tasks.md)维护。

## 复看三条路径

1. **同一项工作有几个待办？** [首页](workspace-home-1440.png)的「需要你处理」列了同一任务的待答和失败，「继续会话」是另一条授权请求。进入[工作台队列](work-queue-1440.png)，找到同一任务并[展开四个来源](signals-390.png)。待答、待授权、失败和 CI 各有去向。首页按执行分列，交付提醒按任务合并。样例中的授权未标为需要本人响应，不能把四个来源都计为本人的待办。
2. **最早到期的项目完成了多少？** 在[全部项目](projects-1440.png)切到列表。桌面可直接排序，手机从「筛选」找到[截止日期](project-sort-390.png)。[只选字段后的列表](sorted-390.png)按日期从晚到早，最早的「周报导出」在最下方，完成量 0/3。关闭筛选后看不出排序字段和方向。图册里的 2/8 是另一组演示数据。
3. **这次修好了吗？** [任务详情](project-entity-390.png)可见四条标准和四个编号。另从该次发布链接打开「核对结果」，[第 2 条](check-390.png)直接对照页面两天和 CSV 一天。应把这条线索带回标准旁，保留查看原件的路径。这里只点开记录，没有提交评论、启动返工或执行正式审核。

## 页面与任务对照

按[页面注册表](../../../packages/pm-integration/src/pages.ts)列出全部 42 个 ID。相同组件的入口合在一行。右列指向新增项或原有待办，保留已通过的范围。

| 页面入口                                                                          | 本次观察及需保留的能力                                                                                                                                                                   | 清单归属                                |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `home`、`register`、`invitation-accept`                                           | 登录、分步注册和邀请核对各有入口。缺少邀请参数会要求重开原邮件，不能把登录等同于接受邀请                                                                                                 | A19                                     |
| `account-security`、`account-recovery`、`account-verify-recovery-email`           | 安全页分密码与会话。未登录验证页提示保留当前页面。[找回密码](account-recovery-390.png)先承诺发送，再说明邮件未开放                                                                       | A19                                     |
| `workspace-onboarding`、`workspace-home`、`workspace-dashboard`                   | 引导可保存或跳过。首页先选建项目或任务，概览另按个人创建、分配与关注组织，还显示工时。样例有 18 条任务，个人分配数为 0，两者范围不同                                                     | A16、A17、A19                           |
| `projects`、`project`、`project-overview`                                         | 已有列表、排序、字段偏好。项目入口在本次样例落到看板，概览有目标、阶段与风险。保留按偏好进入及从风险查任务                                                                               | A20、A21，原 Projects 性能              |
| `workspace-issues`、`project-issues`、`project-board`                             | [窄屏切换器](views-menu-390.png)把六个去向和七种任务视图混排。两种宽度均能从列表选日历。[窄屏看板](project-board-390.png)首列显示待办，另一列才有等回复的任务                            | A5、A6、A21–A23                         |
| `workspace-views`                                                                 | [保存视图](workspace-views-390.png)默认混列多类对象，列头及类型含英文内部名称。[树形图](view-tree-390.png)有英文操作说明，关系图节点显示原始状态码                                       | A22                                     |
| `workspace-issue-new`、`project-issue-new`                                        | [项目内新建](project-issue-new-1440.png)已预选项目，工作区入口可恢复创建草稿。复用标题、示例和展开的高级属性，保留无需 Agent 的手工创建                                                  | A16                                     |
| `workspace-entity`、`project-entity`                                              | 两处都能看标准、会话和成果。交付入口分散在提示条、标准下方和成果区，窄屏先看到编号                                                                                                       | A7、A8、A24                             |
| `workspace-documents`、`project-documents`                                        | 工作区已有文档时仍把外部文件夹设置放在列表上方。[项目知识库](project-documents-390.png)同时出现来源、目录、类型与筛选，已区分草稿和生效                                                  | A25                                     |
| `project-workbench`、`project-story`、`project-displays`                          | 新浏览器进待处理，先读故事再进工作台会[恢复上次纪要](project-workbench-390.png)。成果库直达最近发布。保留三种意图及指定版本优先级                                                        | 原交付总览、工作面板、故事板与放映，A24 |
| `project-roadmap`、`project-roadmap-canvas`                                       | 路线图能列出三项未排期任务。[空画布](project-roadmap-canvas-390.png)已有构建、进度、布局与验收操作，示例在下方。隔离环境缺少真实构建状态                                                 | A23、A28                                |
| `project-files`、`project-activity`、`project-events`                             | [文件卡](project-files-390.png)重复名称和上传人。活动里有原始事件类型和长标识。[任务日程](project-events-390.png)直接列出无日期任务，[日历](view-calendar-390.png)在同样数据下显示空月格 | A23、A26、A27                           |
| `workspace-notifications`、`workspace-delivery-alerts`、`project-delivery-alerts` | 样例有一条未读提及。两级交付提醒均为一项任务、四个来源。保留不同范围、回原请求和暂缓，注意未读与待处理的区别                                                                             | A17，原 PM 收件箱、R5、R9               |
| `workspace-members`、`workspace-whiteboard`                                       | 邮件关闭仍能查看邀请记录、向已有账号授权。成员页还同时提供团队、工作量与权限入口。[空白板](workspace-whiteboard-390.png)重复提供添加工具，已说明只保存在本浏览器                         | A29、A31                                |
| `workspace-settings`、`workspace-settings-page`                                   | 逐一打开设置目录和管理分区。19 个子页的页面文字含「部署草案」，包括通知、AI、自动化和权限。已有分组和搜索，优先区分查看、导出与真实生效                                                  | A11、A30，原共享组件                    |
| `workspace-integrations`、`project-integrations`                                  | 工作区从全部授权项目开始，项目入口预选了周报项目。隔离状态显示 11/41 项，包含无法保存新凭据的提示，目录数量不能表示已连通数量                                                            | 原 PM 集成目录、R11，A33                |
| `workspace-agent`、`agent`、`connect-agent`                                       | 旧地址带工作区转入 Agent Web。模拟 503 时，[访问页](agent-390.png)同时提示填令牌和重新连接，[外部授权页](connect-agent-390.png)只给出 HTTP 错误、重查和撤销入口                          | A18，原 A3、R7                          |

## 宿主、助手与宣传站

- **Paseo 和目录插件。** 对照当前入口代码与[宿主历史截图](../p2-pages/README.md)。打开目录、新建执行工作区、历史、主机项目和设置与 PM 的项目列表含义不同。首次使用与接续见 A32，后台标签、终端、文件、差异、阅读详略和设置预览沿用 A2、A7、A9–A11。计划任务和项目规则的适用范围见 A33。
- **Bots。** 复看[侧栏与项目成员](../bots-collaboration/sidebar/README.md)、[编程交接](../bots-collaboration/coding/README.md)、[风险返工](../bots-collaboration/watch-rework.png)，对照群聊输入与接收人计算。保留同栏切换和草稿隔离。接收对象、是否执行、风险回执与个人已读分别在原单聊和群聊、Bots 待我处理、PM 收件箱验收。
- **宣传站。** 本次在两种宽度打开本地静态产物的首页、开始使用、桌面、下载、费用与安全。首屏以团队评估和返工示例为主，首次安装和已有账号在开始使用页才分流。桌面与下载均提示安装包未开放。参见[原六页对照](../marketing/README.md)和 A34。

## 怎么复核

2026-12-26，Linux、Node 24.21.0、Chrome 138.0.7204.92、简体中文、浅色、Asia/Shanghai。Paseo 基于 `e878fcc22`，相邻 PM 基于 `6b8cb61e`，两者含工作树改动。临时构建的入口 HTML 摘要前缀为 PM `380c01ebba5c`、Agent Web `fa60966c458c`。图中均为隔离样例。

1. 用 [Projects 数据夹具](../../../scripts/pm/projects-fixture.mjs)的临时 PostgreSQL 16、Worker 和 API，生成 6 个项目，每个项目 3 项任务。沿用[协作样例](../../../scripts/pm/verify-collaboration.mjs)的三个会话和 CI 事件，配合[周报样例](../../../scripts/pm/weekly-fixture.mjs)的首次失败发布、纪要和提及。不运行真实模型。会话详情没有接入真实主机，首页「无权查看」不能用于判断实际项目权限。
2. 在独立 PM 的 1440 × 900 和 390 × 844 浏览器视口打开 39 个 PM 入口。另看表格、时间线、树、日历、关系图和指定发布。桌面按 `Web/features/pm/service/settings/settings-catalog.ts` 打开 62 个子页和 5 个管理分区，查阅页面文字。路径前缀见[仓库分工](../../dovspace-tasks.md#去哪里改)。入口盘点采用浏览器路由切换，只有上文明确列出的操作做了点击核对。设置保存、邮件和真实授权未重测。
3. 另在两种宽度打开三个 Agent 入口。临时服务按网关规则转发连接地址，Agent 与外部授权服务返回受控的 503。只观察跳转和失败恢复入口，不代表已验证正常登录、连接、模型调用或运行面板。

未访问真实项目数据，未重测宿主与 Bots 的完整运行流程、Electron、iOS、Android 真机和外部服务。尚未做用户计时、可发现率或改后复测。
