# P2 · 其余页面

[逐页对照图册](index.html) · [生产路由检查](routes.json) · [上一篇的 P1 图册](../p1-daily/index.html)

2026-12-25 在 Linux Chrome 验证 11 项，覆盖 17 个 PM 页面标识及 Paseo 宿主。106 个界面状态各有桌面和手机两种宽度，共 212 张对照图。左边改前，右边改后。图册支持按页面、英文标识和设置子页搜索，支持单图、并排和滑动对照。表格内的数字链接直达原尺寸对照图。

## 逐项操作

| 清单                 | 验证内容                                                                                                                                                                                                  | 补充截图                                                                                                                                                                                             |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R01 首页与引导       | 查看首次配置四个步骤，走到令牌确认。已初始化时进入普通登录。登录后从项目的树视图进入引导，点击继续上次工作，回到同一项目和树视图。默认启动偏好保持独立。                                                  | [首次设置](setup-390.webp) · [引导](workspace-onboarding-1440.webp)                                                                                                                                  |
| R02 注册与邀请       | 填写资料和密码，进入注册确认。过期邀请提示重新索取。当前账号不一致时按钮禁用，无接受请求。模拟接受成功并登录后校验目标工作区 URL。                                                                        | [过期](invite-expired-390.webp) · [账号不同](cases/invite-other-1440.webp) · [接受结果](cases/invite-result-1440.webp)                                                                               |
| R03 账号安全         | 进入会话管理。模拟邮箱确认过程和成功结果。链接被拒绝或丢失后可回到账号安全重新申请。用失效的找回密码链接重新进入申请页，再模拟有效链接和重置成功。                                                        | [验证中](cases/mail-pending-390.webp) · [成功](cases/mail-success-390.webp) · [拒绝](cases/mail-rejected-1440.webp) · [失效](cases/recovery-expired-390.webp) · [重置成功](cases/recovered-390.webp) |
| R04 保存视图         | 限定周报项目后保存视图，临时切到知识检索，再重新加载。已保存的项目范围恢复。另检查项目创建表单的名称与目标。                                                                                              | [重新打开](cases/view-reopen-1440.webp)                                                                                                                                                              |
| R05 成员与团队       | 打开已有账号授权、邀请记录、团队和工作量。给隔离账号授予项目及目录读取能力，确认目录显示只读，管理操作不可用。未配置 SMTP 的入口说明原因。                                                                | [项目授权](cases/grant-390.webp) · [邀请记录](cases/invites-390.webp) · [只读成员](cases/reader-members-1440.webp)                                                                                   |
| R06 白板             | 窄屏横滑选择工具，添加文字便签，放大至 125%，刷新后核对内容和缩放。存储按账号、工作区和项目区分，只保存在当前浏览器。                                                                                     | [便签与缩放](cases/white-note-390.webp)                                                                                                                                                              |
| R07 路线图           | 在测试项目保存并发布三节点计划，从首个节点生成一条无日期任务。排期列出 1 个里程碑和 9 项任务。筛出未排期项，打开详情，后退后保留筛选并聚焦原行。                                                          | [未排期](cases/unscheduled-1440.webp)                                                                                                                                                                |
| R08 画布             | 打开第二个节点，关闭详情，刷新仍为选中状态。核对 110% 缩放和水平位置。新增节点后状态从已发布改为未保存草稿。没有触发构建或远程发布。                                                                      | [草稿](cases/canvas-draft-390.webp) · [返回画布](zoom-390.webp)                                                                                                                                      |
| R09 文件、活动和事件 | 上传两版同名 Markdown。打开 v1，刷新仍显示 v1，再回到最新版本。核对活动详情、刷新和返回焦点。切断并恢复浏览器网络，检查离线提示和实时同步。滚动议程并打开末尾任务。                                       | [旧版](cases/v1-390.webp) · [活动详情](cases/activity-detail-1440.webp) · [断线](cases/events-offline-390.webp) · [末行](cases/events-bottom-390.webp)                                               |
| R10 工作区设置       | 逐一打开设置默认入口、目录中的 62 个子页和 5 个管理编辑器，两种宽度均有对照。按中文及英文搜索，清空无匹配结果，使用键盘进入快捷键页，手机切换到资料和诊断。更改时间格式并刷新，检查只读账号的共享标签页。 | [设置搜索](cases/search-settings-390.webp) · [保存后重载](cases/saved-setting-1440.webp) · [只读设置](cases/readonly-1440.webp)                                                                      |
| R11 宿主             | 打开项目选择器、新建工作区、会话导入、历史搜索、计划创建表单、主机项目筛选和详情。桌面从通用设置回到工作区，手机返回设置目录。打开源码和 Git 差异，在测试终端运行 `git diff --stat`。保留原有快捷键绑定。 | [工作区](host-workspace-1440.webp) · [终端](host-terminal-390.webp) · [编辑器](host-editor-1440.webp) · [差异](host-diff-390.webp)                                                                   |

## 版本、环境与边界

- 截图来自中文浅色界面，桌面为 1440 × 900，手机为 390 × 844 的 Chrome 视口，100% 缩放。下表另附 12 张英文深色窄屏图。部分原有功能说明仍显示中文。登录、目录和日期均使用测试项目。相对时间、自动生成的标识及项目图标可能不同。
- 改前和改后分别基于同一轮 Paseo `9059becaf`、PM `2cf92662` 工作树，包含本地改动。PM 使用 Vite 生产构建与真实页面路由。Paseo 使用 Expo Web 导出、临时测试主机和本地 Git 样例。主图的项目数据来自隔离 PostgreSQL。账号、切换身份、设置持久化和邀请操作均未写入实际业务工作区。
- 初始配置可用状态、邀请检查与接受回执、验证码和密码恢复回执由隔离响应驱动。只验证前端状态和跳转，未发送真实邮件，未重置真实密码。真实 Agent API、外部模型、第三方代码托管、Electron、Android 和 iOS 真机均未验证。画布和部分集成页保留了 Agent 服务不可用的提示。会话与持久化暂沿用 Agent Chat 的保存方式，统一设计尚未收口。
- PM Web 类型检查、变更文件 ESLint 和 69 项定向测试通过。Paseo 根目录类型检查、lint、契约和插件检查、9 项主机项目页测试、40 项翻译检查通过。两轮限定到 17 个 PM 入口的浏览器路由检查全部通过，无跳过。未运行全量测试。设置页的逐项打开验证可达性和布局，写入、只读及重载选取代表操作检查。
- 上一版本的 955 个静态文件均逐字节匹配。更新本机 PM 时只叠加本轮源码，保留旧哈希文件和其他并行工作。通过 3225 及 8081 的 `/pm/` 核对新入口 `index-Y0qmdnAh.js`、样式和未登录页面。独立的 3224 未监听。未重启后端，没有更新外部环境。

## 按页面查看

### 登录与引导

| 清单 | 页面或状态                                                                                  | 桌面                                            | 手机                                          | 英文深色手机                           |
| ---- | ------------------------------------------------------------------------------------------- | ----------------------------------------------- | --------------------------------------------- | -------------------------------------- |
| R01  | [登录与首次设置 · 登录](index.html#home/home/1440)                                          | [1440](home-1440.webp)                          | [390](home-390.webp)                          | [查看](dark/home-390.webp)             |
| R01  | [登录与首次设置 · 首次设置](index.html#home/setup/1440)                                     | [1440](setup-1440.webp)                         | [390](setup-390.webp)                         | —                                      |
| R01  | [登录与首次设置 · 工作区选择](index.html#home/picker/1440)                                  | [1440](picker-1440.webp)                        | [390](picker-390.webp)                        | —                                      |
| R01  | [首次使用引导](index.html#workspace-onboarding/workspace-onboarding/1440)                   | [1440](workspace-onboarding-1440.webp)          | [390](workspace-onboarding-390.webp)          | —                                      |
| R02  | [注册账号](index.html#register/register/1440)                                               | [1440](register-1440.webp)                      | [390](register-390.webp)                      | [查看](dark/register-390.webp)         |
| R02  | [工作区邀请 · 邀请详情](index.html#invitation-accept/invite/1440)                           | [1440](invite-1440.webp)                        | [390](invite-390.webp)                        | —                                      |
| R02  | [工作区邀请 · 过期邀请](index.html#invitation-accept/invite-expired/1440)                   | [1440](invite-expired-1440.webp)                | [390](invite-expired-390.webp)                | —                                      |
| R02  | [工作区邀请 · 不完整链接](index.html#invitation-accept/invitation-accept/1440)              | [1440](invitation-accept-1440.webp)             | [390](invitation-accept-390.webp)             | —                                      |
| R03  | [账号安全](index.html#account-security/account-security/1440)                               | [1440](account-security-1440.webp)              | [390](account-security-390.webp)              | [查看](dark/account-security-390.webp) |
| R03  | [找回密码](index.html#account-recovery/account-recovery/1440)                               | [1440](account-recovery-1440.webp)              | [390](account-recovery-390.webp)              | [查看](dark/account-recovery-390.webp) |
| R03  | [验证恢复邮箱](index.html#account-verify-recovery-email/account-verify-recovery-email/1440) | [1440](account-verify-recovery-email-1440.webp) | [390](account-verify-recovery-email-390.webp) | —                                      |

### 工作区

| 清单 | 页面或状态                                                               | 桌面                                   | 手机                                 | 英文深色手机                               |
| ---- | ------------------------------------------------------------------------ | -------------------------------------- | ------------------------------------ | ------------------------------------------ |
| R04  | [保存视图 · 列表](index.html#workspace-views/workspace-views/1440)       | [1440](workspace-views-1440.webp)      | [390](workspace-views-390.webp)      | [查看](dark/workspace-views-390.webp)      |
| R04  | [保存视图 · 保存查询](index.html#workspace-views/save-view/1440)         | [1440](save-view-1440.webp)            | [390](save-view-390.webp)            | —                                          |
| R04  | [保存视图 · 新建项目](index.html#workspace-views/project-new/1440)       | [1440](project-new-1440.webp)          | [390](project-new-390.webp)          | —                                          |
| R05  | [成员与团队 · 成员](index.html#workspace-members/workspace-members/1440) | [1440](workspace-members-1440.webp)    | [390](workspace-members-390.webp)    | [查看](dark/workspace-members-390.webp)    |
| R05  | [成员与团队 · 团队](index.html#workspace-members/teams/1440)             | [1440](teams-1440.webp)                | [390](teams-390.webp)                | —                                          |
| R05  | [成员与团队 · 工作量](index.html#workspace-members/workload/1440)        | [1440](workload-1440.webp)             | [390](workload-390.webp)             | —                                          |
| R06  | [个人白板](index.html#workspace-whiteboard/workspace-whiteboard/1440)    | [1440](workspace-whiteboard-1440.webp) | [390](workspace-whiteboard-390.webp) | [查看](dark/workspace-whiteboard-390.webp) |

### 项目

| 清单 | 页面或状态                                                                         | 桌面                                     | 手机                                   | 英文深色手机                                 |
| ---- | ---------------------------------------------------------------------------------- | ---------------------------------------- | -------------------------------------- | -------------------------------------------- |
| R07  | [项目路线图 · 进入路线图](index.html#project-roadmap/project-roadmap/1440)         | [1440](project-roadmap-1440.webp)        | [390](project-roadmap-390.webp)        | [查看](dark/project-roadmap-390.webp)        |
| R07  | [项目路线图 · 交付与验收](index.html#project-roadmap/delivery/1440)                | [1440](delivery-1440.webp)               | [390](delivery-390.webp)               | —                                            |
| R08  | [路线图画布 · 画布](index.html#project-roadmap-canvas/project-roadmap-canvas/1440) | [1440](project-roadmap-canvas-1440.webp) | [390](project-roadmap-canvas-390.webp) | [查看](dark/project-roadmap-canvas-390.webp) |
| R08  | [路线图画布 · 节点详情](index.html#project-roadmap-canvas/node/1440)               | [1440](node-1440.webp)                   | [390](node-390.webp)                   | —                                            |
| R08  | [路线图画布 · 返回画布](index.html#project-roadmap-canvas/zoom/1440)               | [1440](zoom-1440.webp)                   | [390](zoom-390.webp)                   | —                                            |
| R09  | [项目文件 · 文件列表](index.html#project-files/project-files/1440)                 | [1440](project-files-1440.webp)          | [390](project-files-390.webp)          | —                                            |
| R09  | [项目文件 · 版本历史](index.html#project-files/file-preview/1440)                  | [1440](file-preview-1440.webp)           | [390](file-preview-390.webp)           | —                                            |
| R09  | [项目活动](index.html#project-activity/project-activity/1440)                      | [1440](project-activity-1440.webp)       | [390](project-activity-390.webp)       | —                                            |
| R09  | [任务日程](index.html#project-events/project-events/1440)                          | [1440](project-events-1440.webp)         | [390](project-events-390.webp)         | —                                            |

### 工作区设置

| 清单 | 页面或状态                                                                                        | 桌面                                        | 手机                                      | 英文深色手机                         |
| ---- | ------------------------------------------------------------------------------------------------- | ------------------------------------------- | ----------------------------------------- | ------------------------------------ |
| R10  | [设置入口](index.html#workspace-settings/workspace-settings/1440)                                 | [1440](workspace-settings-1440.webp)        | [390](workspace-settings-390.webp)        | —                                    |
| R10  | [个人 · 操作偏好](index.html#settings-personal/set-preferences/1440)                              | [1440](set-preferences-1440.webp)           | [390](set-preferences-390.webp)           | —                                    |
| R10  | [个人 · 外观](index.html#settings-personal/set-appearance/1440)                                   | [1440](set-appearance-1440.webp)            | [390](set-appearance-390.webp)            | [查看](dark/set-appearance-390.webp) |
| R10  | [个人 · 语言与拼写](index.html#settings-personal/set-language/1440)                               | [1440](set-language-1440.webp)              | [390](set-language-390.webp)              | —                                    |
| R10  | [个人 · 日期与时间](index.html#settings-personal/set-datetime/1440)                               | [1440](set-datetime-1440.webp)              | [390](set-datetime-390.webp)              | [查看](dark/set-datetime-390.webp)   |
| R10  | [个人 · 键盘快捷键](index.html#settings-personal/set-shortcuts/1440)                              | [1440](set-shortcuts-1440.webp)             | [390](set-shortcuts-390.webp)             | —                                    |
| R10  | [个人 · 设计系统](index.html#settings-personal/set-design-system/1440)                            | [1440](set-design-system-1440.webp)         | [390](set-design-system-390.webp)         | —                                    |
| R10  | [个人 · 个人资料](index.html#settings-personal/set-profile/1440)                                  | [1440](set-profile-1440.webp)               | [390](set-profile-390.webp)               | [查看](dark/set-profile-390.webp)    |
| R10  | [通知 · 通知概览](index.html#settings-notifications/set-notifications/1440)                       | [1440](set-notifications-1440.webp)         | [390](set-notifications-390.webp)         | —                                    |
| R10  | [通知 · 桌面通知](index.html#settings-notifications/set-notif-push/1440)                          | [1440](set-notif-push-1440.webp)            | [390](set-notif-push-390.webp)            | —                                    |
| R10  | [通知 · 邮件通知](index.html#settings-notifications/set-notif-email/1440)                         | [1440](set-notif-email-1440.webp)           | [390](set-notif-email-390.webp)           | —                                    |
| R10  | [通知 · 提及](index.html#settings-notifications/set-notif-mentions/1440)                          | [1440](set-notif-mentions-1440.webp)        | [390](set-notif-mentions-390.webp)        | —                                    |
| R10  | [通知 · 任务分配](index.html#settings-notifications/set-notif-assign/1440)                        | [1440](set-notif-assign-1440.webp)          | [390](set-notif-assign-390.webp)          | —                                    |
| R10  | [通知 · 优先通知](index.html#settings-notifications/set-notif-priority/1440)                      | [1440](set-notif-priority-1440.webp)        | [390](set-notif-priority-390.webp)        | —                                    |
| R10  | [通知 · 移动通知](index.html#settings-notifications/set-notif-mobile/1440)                        | [1440](set-notif-mobile-1440.webp)          | [390](set-notif-mobile-390.webp)          | —                                    |
| R10  | [通知 · Slack](index.html#settings-notifications/set-notif-slack/1440)                            | [1440](set-notif-slack-1440.webp)           | [390](set-notif-slack-390.webp)           | —                                    |
| R10  | [代码与评审](index.html#settings-code/set-code-reviews/1440)                                      | [1440](set-code-reviews-1440.webp)          | [390](set-code-reviews-390.webp)          | —                                    |
| R10  | [代码与评审 · 外部编码工具](index.html#settings-code/set-coding-tools/1440)                       | [1440](set-coding-tools-1440.webp)          | [390](set-coding-tools-390.webp)          | —                                    |
| R10  | [账号与访问 · 密码](index.html#settings-security/set-password/1440)                               | [1440](set-password-1440.webp)              | [390](set-password-390.webp)              | —                                    |
| R10  | [账号与访问 · 登录会话](index.html#settings-security/set-sessions/1440)                           | [1440](set-sessions-1440.webp)              | [390](set-sessions-390.webp)              | —                                    |
| R10  | [账号与访问 · 双因素认证](index.html#settings-security/set-two-factor/1440)                       | [1440](set-two-factor-1440.webp)            | [390](set-two-factor-390.webp)            | —                                    |
| R10  | [账号与访问 · 安全与访问](index.html#settings-security/set-security-access/1440)                  | [1440](set-security-access-1440.webp)       | [390](set-security-access-390.webp)       | —                                    |
| R10  | [账号与访问 · 已关联账号](index.html#settings-security/set-connected-accounts/1440)               | [1440](set-connected-accounts-1440.webp)    | [390](set-connected-accounts-390.webp)    | —                                    |
| R10  | [任务 · 任务标签](index.html#settings-issues/set-issue-labels/1440)                               | [1440](set-issue-labels-1440.webp)          | [390](set-issue-labels-390.webp)          | —                                    |
| R10  | [任务 · 任务模板](index.html#settings-issues/set-issue-templates/1440)                            | [1440](set-issue-templates-1440.webp)       | [390](set-issue-templates-390.webp)       | —                                    |
| R10  | [任务 · 服务时限 · SLA](index.html#settings-issues/set-slas/1440)                                 | [1440](set-slas-1440.webp)                  | [390](set-slas-390.webp)                  | —                                    |
| R10  | [项目](index.html#settings-projects/set-projects/1440)                                            | [1440](set-projects-1440.webp)              | [390](set-projects-390.webp)              | —                                    |
| R10  | [项目 · 项目标签](index.html#settings-projects/set-project-labels/1440)                           | [1440](set-project-labels-1440.webp)        | [390](set-project-labels-390.webp)        | —                                    |
| R10  | [项目 · 项目模板](index.html#settings-projects/set-project-templates/1440)                        | [1440](set-project-templates-1440.webp)     | [390](set-project-templates-390.webp)     | —                                    |
| R10  | [项目 · 项目状态](index.html#settings-projects/set-project-statuses/1440)                         | [1440](set-project-statuses-1440.webp)      | [390](set-project-statuses-390.webp)      | —                                    |
| R10  | [项目 · 项目更新](index.html#settings-projects/set-project-updates/1440)                          | [1440](set-project-updates-1440.webp)       | [390](set-project-updates-390.webp)       | —                                    |
| R10  | [AI 与 Agent · Agent 扩展](index.html#settings-agent-extensions/set-agent/1440)                   | [1440](set-agent-1440.webp)                 | [390](set-agent-390.webp)                 | —                                    |
| R10  | [AI 与 Agent · Agent 个性化](index.html#settings-agent-extensions/set-agent-personalization/1440) | [1440](set-agent-personalization-1440.webp) | [390](set-agent-personalization-390.webp) | —                                    |
| R10  | [AI 与 Agent](index.html#settings-agent-extensions/set-ai-agents/1440)                            | [1440](set-ai-agents-1440.webp)             | [390](set-ai-agents-390.webp)             | —                                    |
| R10  | [AI 与 Agent · Agent 编程](index.html#settings-agent-extensions/set-agent-code/1440)              | [1440](set-agent-code-1440.webp)            | [390](set-agent-code-390.webp)            | —                                    |
| R10  | [功能 · 自动化](index.html#settings-features/set-automations/1440)                                | [1440](set-automations-1440.webp)           | [390](set-automations-390.webp)           | —                                    |
| R10  | [功能 · 战略计划](index.html#settings-features/set-initiatives/1440)                              | [1440](set-initiatives-1440.webp)           | [390](set-initiatives-390.webp)           | —                                    |
| R10  | [功能 · 文档模板](index.html#settings-features/set-documents/1440)                                | [1440](set-documents-1440.webp)             | [390](set-documents-390.webp)             | —                                    |
| R10  | [功能 · 客户请求](index.html#settings-features/set-customer-requests/1440)                        | [1440](set-customer-requests-1440.webp)     | [390](set-customer-requests-390.webp)     | —                                    |
| R10  | [功能 · 发布](index.html#settings-features/set-releases/1440)                                     | [1440](set-releases-1440.webp)              | [390](set-releases-390.webp)              | —                                    |
| R10  | [功能 · 动态摘要](index.html#settings-features/set-pulse/1440)                                    | [1440](set-pulse-1440.webp)                 | [390](set-pulse-390.webp)                 | —                                    |
| R10  | [功能 · 需求收集](index.html#settings-features/set-asks/1440)                                     | [1440](set-asks-1440.webp)                  | [390](set-asks-390.webp)                  | —                                    |
| R10  | [功能 · 自定义表情](index.html#settings-features/set-emojis/1440)                                 | [1440](set-emojis-1440.webp)                | [390](set-emojis-390.webp)                | —                                    |
| R10  | [集成 · 集成目录](index.html#settings-integrations/set-plugins/1440)                              | [1440](set-plugins-1440.webp)               | [390](set-plugins-390.webp)               | —                                    |
| R10  | [集成 · 邮件](index.html#settings-integrations/set-integration-email/1440)                        | [1440](set-integration-email-1440.webp)     | [390](set-integration-email-390.webp)     | —                                    |
| R10  | [集成 · Webhook](index.html#settings-integrations/set-integration-webhook/1440)                   | [1440](set-integration-webhook-1440.webp)   | [390](set-integration-webhook-390.webp)   | —                                    |
| R10  | [集成 · 即时通讯](index.html#settings-integrations/set-im/1440)                                   | [1440](set-im-1440.webp)                    | [390](set-im-390.webp)                    | —                                    |
| R10  | [集成 · GitHub](index.html#settings-integrations/set-github/1440)                                 | [1440](set-github-1440.webp)                | [390](set-github-390.webp)                | —                                    |
| R10  | [工作区管理 · 工作区资料](index.html#settings-workspace/set-workspace/1440)                       | [1440](set-workspace-1440.webp)             | [390](set-workspace-390.webp)             | —                                    |
| R10  | [工作区管理 · 团队](index.html#settings-workspace/set-teams/1440)                                 | [1440](set-teams-1440.webp)                 | [390](set-teams-390.webp)                 | —                                    |
| R10  | [工作区管理 · 成员](index.html#settings-workspace/set-members/1440)                               | [1440](set-members-1440.webp)               | [390](set-members-390.webp)               | —                                    |
| R10  | [工作区管理 · 权限](index.html#settings-workspace/set-permissions/1440)                           | [1440](set-permissions-1440.webp)           | [390](set-permissions-390.webp)           | —                                    |
| R10  | [工作区管理 · 设置概览](index.html#settings-workspace/set-general/1440)                           | [1440](set-general-1440.webp)               | [390](set-general-390.webp)               | —                                    |
| R10  | [工作区安全](index.html#settings-admin/set-workspace-security/1440)                               | [1440](set-workspace-security-1440.webp)    | [390](set-workspace-security-390.webp)    | —                                    |
| R10  | [开发者与应用 · MCP 连接器](index.html#settings-developer/set-mcp-connectors/1440)                | [1440](set-mcp-connectors-1440.webp)        | [390](set-mcp-connectors-390.webp)        | —                                    |
| R10  | [开发者与应用 · API](index.html#settings-developer/set-api/1440)                                  | [1440](set-api-1440.webp)                   | [390](set-api-390.webp)                   | —                                    |
| R10  | [开发者与应用 · 已授权应用](index.html#settings-developer/set-applications/1440)                  | [1440](set-applications-1440.webp)          | [390](set-applications-390.webp)          | —                                    |
| R10  | [计费与用量 · 套餐与用量](index.html#settings-billing/set-plans/1440)                             | [1440](set-plans-1440.webp)                 | [390](set-plans-390.webp)                 | —                                    |
| R10  | [计费与用量 · 账单服务](index.html#settings-billing/set-billing/1440)                             | [1440](set-billing-1440.webp)               | [390](set-billing-390.webp)               | —                                    |
| R10  | [计费与用量 · 发票](index.html#settings-billing/set-invoices/1440)                                | [1440](set-invoices-1440.webp)              | [390](set-invoices-390.webp)              | —                                    |
| R10  | [计费与用量 · 用量与限额](index.html#settings-billing/set-usage-limits/1440)                      | [1440](set-usage-limits-1440.webp)          | [390](set-usage-limits-390.webp)          | —                                    |
| R10  | [数据 · 导入与导出](index.html#settings-data/set-import-export/1440)                              | [1440](set-import-export-1440.webp)         | [390](set-import-export-390.webp)         | —                                    |
| R10  | [我的团队 · 团队设置](index.html#settings-team/set-team/1440)                                     | [1440](set-team-1440.webp)                  | [390](set-team-390.webp)                  | —                                    |
| R10  | [管理编辑器 · 页面布局](index.html#settings-advanced/edit-preferences/1440)                       | [1440](edit-preferences-1440.webp)          | [390](edit-preferences-390.webp)          | —                                    |
| R10  | [管理编辑器 · 工作流与字段](index.html#settings-advanced/edit-configuration/1440)                 | [1440](edit-configuration-1440.webp)        | [390](edit-configuration-390.webp)        | —                                    |
| R10  | [管理编辑器 · 本地项目存储](index.html#settings-advanced/edit-local-storage/1440)                 | [1440](edit-local-storage-1440.webp)        | [390](edit-local-storage-390.webp)        | —                                    |
| R10  | [管理编辑器 · 协议迁移](index.html#settings-advanced/edit-migrations/1440)                        | [1440](edit-migrations-1440.webp)           | [390](edit-migrations-390.webp)           | —                                    |
| R10  | [管理编辑器 · 诊断](index.html#settings-advanced/edit-diagnostics/1440)                           | [1440](edit-diagnostics-1440.webp)          | [390](edit-diagnostics-390.webp)          | —                                    |

### Paseo 宿主

| 清单 | 页面或状态                                                      | 桌面                             | 手机                           | 英文深色手机 |
| ---- | --------------------------------------------------------------- | -------------------------------- | ------------------------------ | ------------ |
| R11  | [打开项目](index.html#host-open/host-open/1440)                 | [1440](host-open-1440.webp)      | [390](host-open-390.webp)      | —            |
| R11  | [新建工作区](index.html#host-new/host-new/1440)                 | [1440](host-new-1440.webp)       | [390](host-new-390.webp)       | —            |
| R11  | [会话历史](index.html#host-history/host-history/1440)           | [1440](host-history-1440.webp)   | [390](host-history-390.webp)   | —            |
| R11  | [工作区与标签](index.html#host-workspace/host-workspace/1440)   | [1440](host-workspace-1440.webp) | [390](host-workspace-390.webp) | —            |
| R11  | [计划任务](index.html#host-schedules/host-schedules/1440)       | [1440](host-schedules-1440.webp) | [390](host-schedules-390.webp) | —            |
| R11  | [主机项目](index.html#host-projects/host-projects/1440)         | [1440](host-projects-1440.webp)  | [390](host-projects-390.webp)  | —            |
| R11  | [宿主设置](index.html#host-settings/host-settings/1440)         | [1440](host-settings-1440.webp)  | [390](host-settings-390.webp)  | —            |
| R11  | [终端](index.html#host-terminal/host-terminal/1440)             | [1440](host-terminal-1440.webp)  | [390](host-terminal-390.webp)  | —            |
| R11  | [文件与差异 · 文件目录](index.html#host-files/host-files/1440)  | [1440](host-files-1440.webp)     | [390](host-files-390.webp)     | —            |
| R11  | [文件与差异 · 打开文件](index.html#host-files/host-editor/1440) | [1440](host-editor-1440.webp)    | [390](host-editor-390.webp)    | —            |
| R11  | [文件与差异 · 代码差异](index.html#host-files/host-diff/1440)   | [1440](host-diff-1440.webp)      | [390](host-diff-390.webp)      | —            |
