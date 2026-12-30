# 第五阶段 · 操作入口与错误恢复

2026-12-26 · [交互对比册](index.html) · [控件尺寸](targets.csv) · [第四阶段](../pm-navigation-four/README.md) · [设计规范](../../design.md)

28 个页面与条件状态，56 组前后对比。桌面 1440 × 900，手机 390 × 844。左边为修改前，右边为修改后。对比册提供原图和下载。另附 1280 与 320 两种宽度下的修改后画面。

## 逐项核对

| 范围   | 页面或状态         | 取证方式           | 1440                         | 390                         | 补充画面                                                                | 核对结果                                                                                    |
| ------ | ------------------ | ------------------ | ---------------------------- | --------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| [x] R6 | 工作区任务         | PM 任务页          | [桌面](issues-1440.png)      | [手机](issues-390.png)      | [1280](states/issues-1280.png) · [320](states/issues-320.png)           | 重新读取交付和重连会话各有独立按钮，连接详情可展开。两次操作都只发出读取请求。              |
| [x] R6 | 项目任务           | PM 任务页          | [桌面](project-1440.png)     | [手机](project-390.png)     | [1280](states/project-1280.png) · [320](states/project-320.png)         | 重新读取交付状态或会话后仍在当前项目列表，失败后按钮恢复可用。                              |
| [x] R6 | 任务看板           | PM 任务页          | [桌面](board-1440.png)       | [手机](board-390.png)       | [1280](states/board-1280.png) · [320](states/board-320.png)             | 手机展开会话提醒后可直接重连。未执行任务，也没有改变看板分组。                              |
| [x] R6 | 待审阅变更读取失败 | PM 任务页          | [桌面](attention-1440.png)   | [手机](attention-390.png)   | [1280](states/attention-1280.png) · [320](states/attention-320.png)     | 待审阅变更读取失败时单独重试。恢复后原地显示审阅标记，不提交审阅结论。                      |
| [x] R7 | 工作台验收标准     | PM 组件            | [桌面](criteria-1440.png)    | [手机](criteria-390.png)    | [1280](states/criteria-1280.png) · [320](states/criteria-320.png)       | 最新正式提交显示标识和修订状态。点击后按完整提交编号打开依据。                              |
| [x] R7 | 成果关联索引       | PM 组件            | [桌面](trace-1440.png)       | [手机](trace-390.png)       | [1280](states/trace-1280.png) · [320](states/trace-320.png)             | 文件、历史成果、发布者和测试结果使用不同图标。文件链接保留版本编号，历史成果打开指定的 v2。 |
| [x] R7 | 工作台工具栏       | PM 工作台          | [桌面](tools-1440.png)       | [手机](tools-390.png)       | [1280](states/tools-1280.png) · [320](states/tools-320.png)             | 点击交付总览退出工具模式，保留原有路由处理。                                                |
| [x] R7 | 工作台前置任务     | PM 组件            | [桌面](blocked-1440.png)     | [手机](blocked-390.png)     | [1280](states/blocked-1280.png) · [320](states/blocked-320.png)         | 前置任务分别显示编号。核对了两个按钮各自打开的任务。                                        |
| [x] R7 | 成果版本变更       | PM 组件            | [桌面](compare-1440.png)     | [手机](compare-390.png)     | [1280](states/compare-1280.png) · [320](states/compare-320.png)         | 核对观察原件和打开上版原文分开操作。从 v2 返回同一成果的 v1。                               |
| [x] R7 | 验收问题接续       | PM 组件            | [桌面](handoff-1440.png)     | [手机](handoff-390.png)     | [1280](states/handoff-1280.png) · [320](states/handoff-320.png)         | 查看背景、复制接续链接和核对全部标准分开操作。复制内容保留指定的版本和问题编号。            |
| [x] R7 | 补测历史           | PM 组件            | [桌面](retest-1440.png)      | [手机](retest-390.png)      | [1280](states/retest-1280.png) · [320](states/retest-320.png)           | 补测来源显示标题和版本，可分别进入对应成果与原评论。                                        |
| [x] R7 | 变更分析           | PM 组件            | [桌面](changes-1440.png)     | [手机](changes-390.png)     | [1280](states/changes-1280.png) · [320](states/changes-320.png)         | 修改想法并重新分析保留已填内容，再次分析不会提交方案。                                      |
| [x] R7 | 待核对变更         | PM 组件            | [桌面](observed-1440.png)    | [手机](observed-390.png)    | [1280](states/observed-1280.png) · [320](states/observed-320.png)       | 按失败来源重试待审阅变更或历史列表，不重复保存原文。                                        |
| [x] R8 | Agent 上下文       | Agent 组件         | [桌面](context-1440.png)     | [手机](context-390.png)     | [1280](states/context-1280.png) · [320](states/context-320.png)         | 上下文来源可展开，复用只加入草稿。引用不可访问时不再提供复用。                              |
| [x] R8 | Agent 保存评论     | Agent 组件         | [桌面](comment-1440.png)     | [手机](comment-390.png)     | [1280](states/comment-1280.png) · [320](states/comment-320.png)         | 保存评论有处理中提示。失败时保留输入，保存成功只更新本条草稿。                              |
| [x] R8 | Agent 引文原件     | Agent 组件         | [桌面](source-1440.png)      | [手机](source-390.png)      | [1280](states/source-1280.png) · [320](states/source-320.png)           | 打开来源前重新核验。核验失败不打开文件，通过后定位原始文件。                                |
| [x] R8 | Agent 相关会话     | Agent 组件         | [桌面](threads-1440.png)     | [手机](threads-390.png)     | [1280](states/threads-1280.png) · [320](states/threads-320.png)         | 父会话与分叉会话整行可点，自动化定义保留链接。核对了三个不同目的地。                        |
| [x] R8 | Agent 快捷键       | Agent 组件         | [桌面](keys-1440.png)        | [手机](keys-390.png)        | [1280](states/keys-1280.png) · [320](states/keys-320.png)               | 更改快捷键和恢复默认都有按钮。验证了取消录制、修改、重载和恢复默认。                        |
| [x] R8 | 自动化执行方式     | Agent 组件         | [桌面](automation-1440.png)  | [手机](automation-390.png)  | [1280](states/automation-1280.png) · [320](states/automation-320.png)   | 读取目录失败时可重试。改用直接模型只解除当前配置的 Agent 选择，没有执行自动化。             |
| [x] R8 | 嵌入外观           | 同源嵌入页         | [桌面](appearance-1440.png)  | [手机](appearance-390.png)  | [1280](states/appearance-1280.png) · [320](states/appearance-320.png)   | 按钮明确说明在 Paseo 中更改主题与字体。点击后发送 appearance 设置事件。                     |
| [x] R8 | 嵌入语言           | 同源嵌入页         | [桌面](language-1440.png)    | [手机](language-390.png)    | [1280](states/language-1280.png) · [320](states/language-320.png)       | 按钮明确说明在 Paseo 中更改界面语言。点击后发送 general 设置事件。                          |
| [x] R8 | 嵌入操作偏好       | 同源嵌入页         | [桌面](preferences-1440.png) | [手机](preferences-390.png) | [1280](states/preferences-1280.png) · [320](states/preferences-320.png) | 侧栏和主题入口分别发送 sidebar 和 appearance 事件，不触发偏好保存。                         |
| [x] R8 | 宿主项目脚本       | Paseo Web 项目设置 | [桌面](scripts-1440.png)     | [手机](scripts-390.png)     | [1280](states/scripts-1280.png) · [320](states/scripts-320.png)         | 新增脚本复用工具栏按钮，桌面 28 × 28，手机 44 × 44。取消编辑后脚本列表保持不变。            |
| [x] R7 | 调整变更方案       | PM 组件            | [桌面](decision-1440.png)    | [手机](decision-390.png)    | [1280](states/decision-1280.png) · [320](states/decision-320.png)       | 以选中的方案为基础另起草稿，不提交决定。                                                    |
| [x] R7 | 记录变更效果       | PM 组件            | [桌面](note-1440.png)        | [手机](note-390.png)        | [1280](states/note-1280.png) · [320](states/note-320.png)               | 仅记录保留原有语义，不把观察记为验证通过。                                                  |
| [x] R7 | 回放变更           | PM 组件            | [桌面](replay-1440.png)      | [手机](replay-390.png)      | [1280](states/replay-1280.png) · [320](states/replay-320.png)           | 从回放打开当前变更，按原变更编号定位。                                                      |
| [x] R7 | 对照方案           | PM 组件            | [桌面](plans-1440.png)       | [手机](plans-390.png)       | [1280](states/plans-1280.png) · [320](states/plans-320.png)             | 将当前预览带入审阅，不直接采用或发布。                                                      |
| [x] R7 | 整理故事候选       | PM 组件            | [桌面](curate-1440.png)      | [手机](curate-390.png)      | [1280](states/curate-1280.png) · [320](states/curate-320.png)           | 放弃候选后回到来源选择，不写入知识库。                                                      |

## 设计与验证

- 任务列表复用 PM 的 `Button`，由 `TaskRecoveryAction` 区分交付、会话和待审阅变更。手机端原本 18px 高的重连与详情入口均已达到 44px。展开看板提醒后可单独操作。延迟返回后模拟读取失败，确认处理中禁止重复点击，失败后允许再试。
- 重读交付只访问 `task-deliveries/signals`，重连会话只重新订阅 `collaboration/task-sessions/events`。待审阅变更沿用 `POST change-history/attention` 的批量读取约定。未调用执行、重发、审批或写入任务的接口。
- 工作台的 `EvidenceRow` 使用公共按钮样式。文件与原文保留链接语义，切换面板使用按钮。接续链接保留成果、版本和问题编号。正文、文档来源与站外链接继续使用原有导航。
- Agent 复用 `Button` 和 `buttonVariants`。检查了评论保存失败重试、引用权限变化、快捷键重载和恢复默认。会话与持久化仍沿用 Agent Chat 的保存方式，本轮未调整持久化设计。
- `PaseoSettingsButton` 发送原有 `pm:settings` 事件，另回归代码主题入口。宿主脚本使用 `ToolbarButton`，保留 `scripts-add-button` 和无障碍名称。通过键盘和触屏打开编辑框，输入后取消，脚本列表不变。

## 截图与平台范围

- 使用 Chrome 138，缩放比例 1。任务、工作台工具栏和三项嵌入设置使用 PM Web 构建与隔离数据库。设置页使用同源 iframe 捕获宿主事件。脚本使用 8081 的真实 Paseo Web 页面与临时测试守护进程，项目名后缀由测试生成。截图使用测试数据。
- 表内标为「组件」的场景使用业务源码与原样式，按需注入固定版本、权限状态、查询结果和回调。检查组件发出的参数与界面反馈。未向真实项目提交评论、发消息、运行模型或发布故事。两端截图使用相同的场景数据与展开状态。
- 触屏为 Chrome 模拟。没有验证 iOS、Android 原生客户端或 Electron。控件尺寸来自操作时的实际边界，尺寸表不含未操作的正文或导航。图册切换和原图链接已在 1440、390、320 三种宽度遍历，56 张对比图均已逐像素核对原图。
- 16 个测试文件共 144 条测试通过。PM Web 与 Agent Web 通过类型检查、变更文件 lint 和构建。Paseo 的类型检查和 lint 通过。脚本新增与取消在修改前通过两种宽度，修改后通过四种宽度。

## 入口与版本

独立 PM 和 Paseo 嵌入 PM 使用各自已发布的前端基线。构建只叠加各基线已有场景的改动，保留并行更新和旧哈希资源。任务与嵌入设置的截图以本轮开始时的嵌入基线为准。后续公共版本切换后，在更新后的两套构建上再次执行任务列表、工具栏和嵌入设置的双端操作检查。

| 入口                   | 模块                | 核对                         |
| ---------------------- | ------------------- | ---------------------------- |
| 3224 `/pm/`            | `index-Bb6hYGx1.js` | 入口、资源及未登录页         |
| 3225 与 8081 `/pm/`    | `index-D3m9JraO.js` | 入口、资源及未登录页         |
| 3224 与 3225 `/agent/` | `index-DlBubSJV.js` | 入口、聊天界面及资源来源清单 |
| 8081 宿主项目设置      | Expo 开发入口       | 隔离宿主的完整项目设置路由   |

独立 PM 当前没有列表交付徽章和新版工作台前置任务、验收标准组件，相关画面使用嵌入版或对应源码组件。补测历史由独立 PM 提供。验收问题接续及复制链接只在当前开发源码组件中验证，两套已发布的前端基线均缺少该分支。公共入口检查未使用正式项目数据，也未重启主守护进程。
