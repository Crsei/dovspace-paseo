# Better Paseo Tasks 面板源码清单与 PM 任务页差异

**Better Paseo 的一张卡是一个 Paseo Agent 会话（或只读的 Provider 子 Agent）；PM 的一张卡是一个有稳定 ID 和版本的 Markdown 工作项。** 两者都能画成看板，但不能互换状态、读写接口或完成语义。

- **Better Paseo**：以同级仓库 `../better-paseo` 的 `cf97c28f093e` 源码为准，参考 [Tasks 看板需求](../../better-paseo/docs/tasks-board.md) 和[设计说明](../../better-paseo/docs/design.md#board-surfaces)。需求文档早于部分后续实现，遇到冲突以源码为准。
- **PM**：以同级仓库 `../project-management-agent-v4` 的实际工作树为准（HEAD `d3b0fe7d3d1b`，有本地修改）。主依据是 [PM 页面、文档与当前能力](../../project-management-agent-v4/docs/guides/project-management.md) 和[已采纳的 Markdown ADR](../../project-management-agent-v4/docs/architecture/adr/0003-markdown-core.md)，交付与状态联动参考 [代码交付](../../project-management-agent-v4/docs/guides/task-code-delivery.md)、[任务工作流](../../project-management-agent-v4/docs/guides/task-workflows.md)和[节点状态联动](../../project-management-agent-v4/docs/guides/workflow-task-state.md)。历史 `domain-design/workflows.md` 不作为现行状态机。Paseo 侧入口与边界见 [PM integration](pm-integration.md)。
- **归档原型**：[本地入口](../designs/better-paseo-tasks/index.html) · [Doop 画布](http://localhost:4300/c/hEao8I6jJc?frame=uh6suW3j1_)。用浏览器打开本地 HTML 即可离线查看 7 个场景及 8 个跳转；无需启动 Doop。原型不提交答案、不修改任务，也不调用真实 Agent。

如需从原插件重新采集，在仓库根运行 `npx --no-install tsx designs/better-paseo-tasks/capture/fixture.mts`，按终端输出启动 Expo Web 并打开 Tasks。用独立的 Chromium 调试会话摆好场景后，运行 `node designs/better-paseo-tasks/capture/snapshot.mjs http://127.0.0.1:9222 tasks-desktop`。脚本将原始 HTML 和 PNG 写到 `.dev/better-paseo-task-captures/`，不会覆盖此归档或更新 Doop。

## 1. Better Paseo：逐文件清单

文件路径相对于 Better Paseo 仓库根。专属清单覆盖 `client/tasks/` 全部 148 个文件、`server/tasks/` 全部 12 个文件、`server/tasks-chunk.ts` 和 3 个 `shared/*task*` 契约，共 **164 个文件**；另列目录外的直接接入、功能契约、生成脚本和可核对的测试。不递归列出通用 Markdown、手势、图标、主题、SDK 等依赖；不把资源图、锁文件或安装构建产物算作源码。

查入口从 `index.client.tsx` → `client/tasks/contribute.tsx` → `client/tasks/chunk/entry.ts` 开始。查卡片为什么进某列，看 `client/tasks/agent-state-bucket.ts` 与 `client/tasks/data/index.ts`；查交互入口，看 `client/tasks/board/use-board.ts`；查宿主能力和写操作，看 `server/tasks/register.ts` 与共享 RPC。

聊天时间线的 `client/components/task-list.tsx`、`client/components/task-activity-row.tsx`、`client/state/task-overrides.ts` 是**会话内清单**界面，不是此处的全局 Tasks 面板。面板读取会话 todo 时复用解析/状态层，用自己的 `todo-row.tsx` 展示。

### 目录外接入、共用功能与构建

| 文件                                   | 设计职责                                                                                   |
| -------------------------------------- | ------------------------------------------------------------------------------------------ |
| `index.client.tsx`                     | 插件启动时注册 Tasks 与统一设置，卸载时清理贡献；聊天增强关闭不禁用看板。                  |
| `index.server.ts`                      | 在插件服务端统一注册 Tasks、轮次用量及共享能力。                                           |
| `paseo-plugin.json`                    | 插件安装契约：要求 Paseo `>=0.14.0`，安装/升级时调用分包构建。                             |
| `package.json`                         | 声明插件 SDK 依赖，提供客户端分包和 Hermes 验证脚本入口。                                  |
| `client/settings-screen.ts`            | 向宿主注册 Better Paseo 设置屏，按需挂载分包内的统一设置并处理语言变化。                   |
| `client/settings-page.tsx`             | 组合聊天、Tasks 看板和版本页签；Tasks 页签接入 `TasksSettingsPanel`。                      |
| `client/settings-tab.ts`               | 管理统一设置页签；让禁用看板的“打开设置”直达 Tasks 页签。                                  |
| `client/settings-controls.tsx`         | 统一聊天和看板设置的开关、分段、分组、恢复操作与预览框。                                   |
| `client/i18n/settings-page-strings.ts` | 为统一设置、共享菜单与更新设置提供中英界面文案。                                           |
| `client/model-settings-controls.tsx`   | 通用 Provider、模型、思考等级选择控件，供自动标题设置页使用。                              |
| `client/settings-prompt-editor.tsx`    | 共用提示词编辑弹层，供自动标题等设置编辑长文本。                                           |
| `client/state/startup-settled.ts`      | 提供首条聊天行和浏览器空闲的调度信号，把 Tasks 分包的计划加载移出启动关键路径。            |
| `client/state/todo-timeline.ts`        | 从会话时间线识别最新 todo 快照及任务状态，供卡片读取清单与计数。                           |
| `client/state/footer-model.ts`         | 复用会话页的 Provider、模型和思考等级显示规则，避免同一模型在两处异名。                    |
| `client/tools/user-questions.ts`       | 归一化 Provider 的提问工具数据，供 Tasks 问题表单复用。                                    |
| `shared/title-generation.ts`           | 定义自动标题设置、默认提示、helper 标识、候选模型、语言同步与标题更新/撤销 RPC。           |
| `shared/conversation-search.ts`        | 定义 `tasks.conversation-search` 的查询、分页游标、命中摘录与会话不可读错误分类。          |
| `shared/turn-usage-rpc.ts`             | 定义轮次计量结构和 `turns.last` 批量读取接口，看板据此显示上一轮耗时。                     |
| `server/turn-usage.ts`                 | 由轮次开始/结束事件记录时间、用量与错误，提供看板上一轮数据；没有历史记录时不伪造时长。    |
| `shared/model-catalog.ts`              | 定义模型/思考选项目录结构和选择推导，供标题设置使用。                                      |
| `server/model-catalog.ts`              | 从宿主 Provider 接口取得并规范化模型目录，供自动标题读取候选项。                           |
| `server/helper-restrictions.ts`        | 为自动标题等辅助 Agent 选择最小权限模式，约束工具与配置；不支持时不给辅助 Agent 提权运行。 |
| `server/hooks.ts`                      | 适配宿主新旧 hook 名与会话打开事件，供 Tasks 标记和自动标题订阅。                          |
| `server/plugin-data.ts`                | 确定插件数据目录，供停止标记、错误关闭、父子出处等存盘。                                   |
| `scripts/build-client.mjs`             | 安装时生成主包与 Tasks 分包；共享模块只保留一份实例，避免开关、会话和语言状态分叉。        |
| `scripts/build-client.d.mts`           | 声明分包构建脚本输出的类型，供构建验证使用。                                               |
| `scripts/check-hermes.mjs`             | 检查源码和安装产物的 Hermes 可执行性及分包导出、注册链路。                                 |
| `scripts/build-context-rings.mjs`      | 为原生上下文环生成内嵌位图；运行时不解码独立图片文件包。                                   |
| `.github/workflows/ci.yml`             | 在 CI 跑构建及 Hermes 检查，覆盖安装态 Tasks 分包。                                        |

### 客户端：入口、任务模型与设备偏好（21 文件）

| Better Paseo 路径                        | 设计职责                                                                                                                                               |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `client/tasks/contribute.tsx`            | 始终注册 `tasks` 页面；按启用状态注册侧栏、Command Center 和快捷键，复用上次筛选，打开时预取；启动读共享设置并向标题服务同步界面语言。                 |
| `client/tasks/agent-state-bucket.ts`     | 镜像宿主状态优先级，映射泳道与图标；新任务初始化算运行，恢复旧历史的初始化不算，已停稳但残留错误的任务仍判失败。                                       |
| `client/tasks/availability.ts`           | 按宿主共享批量可用性检查，定时刷新，把操作级阻断原因附到卡片并复用未变对象；供操作前复查。                                                             |
| `client/tasks/device-preferences.ts`     | 设置分层入口：新宿主走设备设置，旧宿主走 Web 本地存储或 Native AsyncStorage；新版 runtime 按代码版本共享，旧版共用 V3 记录；Web 预读镜像供启动快捷键。 |
| `client/tasks/device-runtime-version.ts` | 单独维护设备 store/adapter 的兼容版本，供全局键隔离不同版本 bundle 的闭包。                                                                            |
| `client/tasks/device-settings.ts`        | `tasks-device` 宿主设备 schema 与 hook bridge；迁移旧记录的缺失部分，串行按字段写，revision 冲突时重读合并，同时提供侧栏读写。                         |
| `client/tasks/device-store.ts`           | 定义本机字段、标题行数及快捷键；管理启动读、订阅、字段补丁、恢复与回滚，写共享设置时剥离本机覆盖项。                                                   |
| `client/tasks/hover-control.tsx`         | 基于标准 Pressable 封装悬停/按下背景，不让调用方分别实现交互反馈。                                                                                     |
| `client/tasks/hover-fill.ts`             | 用底色和前景色计算悬停、按下填充，默认态保留调用方指定底色。                                                                                           |
| `client/tasks/i18n.ts`                   | 将宿主及插件语言偏好解析为任务界面语言，提供订阅 hook 与语言状态重置。                                                                                 |
| `client/tasks/label-colors.ts`           | 把宿主标签颜色名映射为色值；无定义时按标签名确定性分配替代色。                                                                                         |
| `client/tasks/model.ts`                  | 定义五条泳道、状态图标语义、卡片关系、位置、计时、上下文、权限和筛选模型；集中判断能否打开 tab、是否真的在跑。                                         |
| `client/tasks/open-shortcut.ts`          | 管理 Web 全局按键与录入监听、平台识别和事件消费；多个宿主绑定时只调选定入口，录入期间不触发正常动作。                                                  |
| `client/tasks/question-form.ts`          | 将权限载荷解析成表单问题，编码单选、多选、自填及允许空值，阻止重复键、重复选项或 Codex 同步多选无法表达的逗号。                                        |
| `client/tasks/sample-cards.ts`           | 造包含权限、运行、失败、完成、归档及子任务关联的示例卡片，提供预览用 todo，不依赖真实 agent。                                                          |
| `client/tasks/sheet-motion.ts`           | 提供 sheet 动画状态与上下文，延迟提交更新到过渡结束；共享滚动尾部空间和可选卡片式底部操作区。                                                          |
| `client/tasks/shortcut-model.ts`         | 定义 `Mod+Shift+KeyY`，把物理按键和修饰键归一化，校验存储值并按平台生成显示文本。                                                                      |
| `client/tasks/subagent-type.ts`          | 解析 provider 子任务的类型、图标、模型和思考等级；剥离 token 尾缀，不能可靠解释时保留原文。                                                            |
| `client/tasks/toolbar-metrics.ts`        | 集中声明任务工具栏的常规与紧凑尺寸，供相关布局复用。                                                                                                   |
| `client/tasks/type-ramp.ts`              | 纯字体设计表：对齐宿主字阶、行高，便于非组件逻辑引用。                                                                                                 |
| `client/tasks/typography.tsx`            | 提供任务字号缩放上下文、共用 Text、泳道标题与控件尺寸换算，以及平台等宽字体。                                                                          |

### 客户端：任务操作（6 文件）

| Better Paseo 路径                         | 设计职责                                                                                                                      |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `client/tasks/actions/archive-scope.ts`   | 分页读含后台的活动 agent 后构建父子索引；仅归档自身时先分离直接子任务，整树归档时按子先父顺序执行，累计部分进度。             |
| `client/tasks/actions/index.ts`           | 生成权限按钮、问题快捷回答并去重提交；统筹停止确认与验证、手动停止标记、已读/未读、归档和取消归档的能力门控、等待及失败提示。 |
| `client/tasks/actions/question-dialog.ts` | 管理当前问题弹窗和草稿；按请求键在同宿主不同入口间共享草稿、待提交及已提交状态。                                              |
| `client/tasks/actions/stop-targets.ts`    | 识别可展示的直接活跃子任务；真正停止时递归经过空闲父节点，只收可停止的 Paseo agent 并去重，排除 provider 子任务。             |
| `client/tasks/actions/submit-question.ts` | 发送前复查可用性、请求身份、表单可表达性与草稿完整性，然后通过权限 API 发送答案，避免已失效或重复回答。                       |
| `client/tasks/actions/title-update.ts`    | 按宿主保留标题生成任务，支持手动启动及跟随自动任务；实时 reply chunk 触发状态更新，轮询兜底，提供预览和撤销状态。             |

### 客户端：分包运行与加载（8 文件）

| Better Paseo 路径                            | 设计职责                                                                                                        |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `client/tasks/chunk/entry.ts`                | 导出看板、侧栏、预取、设置面板和完整设置页；集中装入各任务数据 RPC loader，并在卸载时清理。                     |
| `client/tasks/chunk/load.tsx`                | 包装懒加载入口，由 external store 订阅 chunk 就绪；设置、看板和侧栏在代码未就绪时各用相应占位。                 |
| `client/tasks/chunk/remote-chunk.ts`         | 用 RPC 按构建 ID 获取成品 chunk，缓存源码并在新连接的共享模块上下文求值；合并并发请求，安排延后加载与有限重试。 |
| `client/tasks/chunk/remote.ts`               | 安装版替换源码入口，注入构建 ID、共享模块、宿主 require 和启动完成调度器。                                      |
| `client/tasks/chunk/shared.d.ts`             | 声明构建产物注入的 `bc-tasks-shared` 模块路径表类型。                                                           |
| `client/tasks/chunk/sidebar-placeholder.tsx` | chunk 下载期间保留可用的侧栏入口和当前页语义，使用户无需等计数代码加载即可打开。                                |
| `client/tasks/chunk/source.ts`               | 源码/测试版静态导入 chunk，保持相同接口但无需请求调度；安装构建替换此实现。                                     |
| `client/tasks/chunk/types.ts`                | 从真实 chunk 入口推导公开接口，主包和远程加载器共用类型。                                                       |

### 客户端：看板数据、详情与搜索（13 文件）

| Better Paseo 路径                           | 设计职责                                                                                                                                                                    |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `client/tasks/data/error-dismissals.ts`     | 为错误提示懒取已隐藏记录；按任务、错误文本和发生时间识别旧错误，持久化隐藏后通知订阅者，新错误仍可见。                                                                      |
| `client/tasks/data/first-prompt.ts`         | 由会话时间线开头读取首条 `user_message`，每宿主缓存与去重；区分自动与手动加载、无消息与错误，首条为空也不拿后续消息替代。                                                   |
| `client/tasks/data/index.ts`                | 每宿主合并实时状态/待查看、历史分页及工作区、项目、标签、provider 数据；归列、建父子索引、算计数，附轮次及读/未读标记，并处理订阅切换、重连、手动刷新、筛选与历史搜索分页。 |
| `client/tasks/data/last-human-message.ts`   | 从尾部反向分页读取最近一条用户消息，第一条与最后一条为同一条时返回专门状态，供详情省略重复节。                                                                              |
| `client/tasks/data/last-message.ts`         | 读取最后回复并按轮次版本缓存；实时模式订阅、合并新消息片段及处理重连，避免每次流式更新都重新拉取完整历史。                                                                  |
| `client/tasks/data/question-context.ts`     | 用工具调用 ID/名称从尾部时间线关联仍待答问题与此前的说明文字，供弹窗或详情展示，避免与已呈现的回复重复。                                                                    |
| `client/tasks/data/search-conversations.ts` | 全会话模式按查询维护候选队列、分页游标和每卡一段摘要；200 ms 防抖、最多两个并发、可暂停/重试，丢弃过时请求，不搜索已关闭等不可读会话。                                      |
| `client/tasks/data/search-first-prompts.ts` | 默认搜索按当前候选读取首条消息，与详情共享缓存；限制并发、避免唤醒已关闭任务，支持覆盖状态订阅和按卡重试。                                                                  |
| `client/tasks/data/search-hits.ts`          | 对字段计算匹配区间和可显示摘要，分别处理路径、分支、标签与项目面包屑截断，并排序卡面/详情命中。                                                                             |
| `client/tasks/data/search.ts`               | 缓存含隐藏字段的任务元数据，含原始/缩短路径、PR、provider、模型等；每个查询词必须在元数据或当前模式的消息文本中命中。                                                       |
| `client/tasks/data/session-tokens.ts`       | 仅为被保留的会话订阅者共享累计 token 的缓存和 5 秒轮询，最后一个订阅解除后停止轮询。                                                                                        |
| `client/tasks/data/subagent-timeline.ts`    | 按父任务和 provider 子任务 ID 读取详情的首条提示与最后回复，运行时每 15 秒刷新；首条提示缓存也供搜索读。                                                                    |
| `client/tasks/data/todo-summary.ts`         | 读取最近的结构化 todo 或计划工具输出（解析 Markdown 列表/勾选项），反查最多 25×40 条；订阅更新，重连重读，共享 watcher。                                                    |

### 客户端：设置及示例预览（7 文件）

| Better Paseo 路径                            | 设计职责                                                                                                     |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `client/tasks/settings/board-preview.tsx`    | 用静态样本和真实卡片渲染迷你看板；宽屏横滚、手机单泳道切换、归档列随开关变化，无真实任务订阅和操作。         |
| `client/tasks/settings/field-preview.tsx`    | 在卡片字段控制旁用样本展示有效字段与标题截断；与完整看板预览共用卡片设置。                                   |
| `client/tasks/settings/open-shortcut.tsx`    | 快捷键设置行处理开始/退出录入、按键显示、清除和恢复默认；未就绪不允许编辑。                                  |
| `client/tasks/settings/strings.ts`           | 集中中英文设置标签、分组说明、错误/恢复文案和选项名。                                                        |
| `client/tasks/settings/tasks-panel.tsx`      | 组装启用、归档列、桌面/移动端预览、密度/字段、自动标题、看板、侧栏和快捷键分组，以及按模块/整页恢复入口。    |
| `client/tasks/settings/title-generation.tsx` | 独立编辑自动标题策略，按 provider 缓存并共享模型目录的读取状态，显示可选 provider/模型等设置及冲突反馈。     |
| `client/tasks/settings/use-tasks-form.ts`    | 组合宿主 revision 保存和本机偏好保存、冲突后重载；同步入口开关与启用提示；分组或全量恢复保留不在该范围的值。 |

### 服务端：宿主能力与持久化（13 文件）

| Better Paseo 路径                      | 设计职责                                                                                                                              |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `server/tasks-chunk.ts`                | 源码检出的 chunk 槽为空；安装版由构建注入 `{id, code}` 供 RPC 查询。                                                                  |
| `server/tasks/availability.ts`         | 在宿主解析真实任务目录及工作区状态，批量读取恢复能力、provider 和模型目录，为各操作返回具体阻断原因。                                 |
| `server/tasks/codex-subagent-facts.ts` | 宿主未附事实行时，按 Codex provider 配置选择启动参数，队列补读子线程模型与 effort；宿主自带事实优先，不借用父任务参数。               |
| `server/tasks/codex-thread-reader.ts`  | 惰性复用并回收 Codex app-server，经 JSON-RPC `thread/read` 读取不含 turns 的子线程配置，限制并发与响应，错误日志不透传原始服务输出。  |
| `server/tasks/conversation-search.ts`  | 一次 RPC 只读取一页本任务或 provider 子任务 timeline，在用户、助手和 reasoning 行找摘要；验证游标连续性，不留服务端会话缓存。         |
| `server/tasks/error-dismissals.ts`     | 延迟校验加载 `tasks-error-dismissals.json`，按 agent 保留最近隐藏项，串行通过临时文件 rename 持久化。                                 |
| `server/tasks/icon-color.ts`           | 从项目图标的 PNG 像素/SVG 颜色提取主题色，考虑有色像素占比，限制采样并缓存结果。                                                      |
| `server/tasks/parent-origins.ts`       | 跟踪归档前的父子标签，归档后分时复查以推断是谁触发分离；校验并持久化出处，给客户端版本化读取。                                        |
| `server/tasks/provider-subagents.ts`   | 建立宿主 daemon 连接并种子读取/跟随更新，持有版本化 provider 子任务注册表；结束后保留七天，按需补 Codex 事实。                        |
| `server/tasks/register.ts`             | 注册宿主设置、hook 和任务 RPC；选择匹配 CLI，执行停止及取消归档，桥接 daemon 的读/未读、重命名、图标/标签、子任务时间线和工作区恢复。 |
| `server/tasks/session-tokens.ts`       | 增量解析 provider 会话 JSONL：Claude 按消息去重并包含子会话，Codex 取 rollout 最近的累计 token 事件。                                 |
| `server/tasks/stop-marks.ts`           | 同一有界磁盘记录实现手动停止、已读、未读时间戳，按 30 天与条数淘汰，并提供写入/清除/查询。                                            |
| `server/tasks/title-generation.ts`     | 从首轮或近期会话取标题素材，启动 helper 获取标题并流式跟踪；自动模式仅覆盖检查过的标题，等待动画窗口后保存并清理 helper。             |

### 共享：数据契约（3 文件）

| Better Paseo 路径             | 设计职责                                                                                                                    |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `shared/task-availability.ts` | 统一不可用原因、操作级阻断映射和最多 100 个 agent ID 的批量检查契约，不让客户端指定待检查文件路径。                         |
| `shared/tasks-rpc.ts`         | 统一错误隐藏、能力、停止、已读/未读、归档恢复、重命名、子任务/父来源、会话 tokens、分包、标签及图标的 RPC 输入输出 schema。 |
| `shared/tasks-settings.ts`    | 定义按宿主保存的 Tasks schema、版本迁移与逐字段默认值；集中密度预设、手机精简字段、标签上限、历史时间窗及其派生逻辑。       |

### 看板布局与交互

| 路径                                        | 设计                                                                                                                                                                    |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `client/tasks/board/board-menus.tsx`        | 将排序方向、列宽、项目/工作区/Agent/标签选项及已选筛选组合装配成通用菜单数据；项目项带图标、路径和选中状态。                                                            |
| `client/tasks/board/board-parts.tsx`        | 共享时间分段按钮、骨架、分页和计数控件；`CardCell` 绑定泳道测量、进场动画、新任务轮廓和可见卡片的项目图标加载。                                                         |
| `client/tasks/board/board-screen.tsx`       | Tasks 插件页面入口；等待启动设置或读取失败后再自行读取，关闭时显示引导并不读取任务；重连时可用上一次快照先绘制，并按宿主尺寸装配手机或宽版看板。                        |
| `client/tasks/board/board-sheet.tsx`        | 宽版看板在狭窄窗口使用的详情底板；半高/全高停靠点、拖动释放、进退场及 Android 底部导航条留白；动画期间保持内容测量稳定。                                                |
| `client/tasks/board/board-style.ts`         | 从宿主主题推导看板颜色和描边；Web 用内阴影模拟半像素边线，原生用边框，并统一进场、换列和缩放时序。                                                                      |
| `client/tasks/board/breathing.ts`           | 骨架共用 1.2 秒透明度呼吸循环；提供延时高亮脉冲，隐藏时停止骨架，减少动态效果时高亮改为短暂静态色。                                                                     |
| `client/tasks/board/carry.ts`               | 按主机保存设置、会话和最后就绪快照；通过快照版本、卡片形状及请求选项筛选可复用数据，重连时由实时数据接替。                                                              |
| `client/tasks/board/collapsed-arrivals.tsx` | 维护按列订阅的折叠列到达记录，将跨列飞入折叠列的卡片变成列内短暂标记。                                                                                                  |
| `client/tasks/board/desktop-board.tsx`      | 可横滚多列、可折叠泳道和分页列表；依宽度切换内嵌/浮动/底部详情，可拖侧栏宽度，Web 支持键盘导航；首绘优先可见列，原生批量卡片变化可延后屏外列。                          |
| `client/tasks/board/details-sidebar.tsx`    | 未选卡时显示可定位泳道的统计和筛选分组；选卡后读取卡片详情及父任务标题，装配消息/信息、操作及菜单，按宽高切换独立滚动、整栏滚动或双栏。                                 |
| `client/tasks/board/empty-state.tsx`        | 各端复用的虚线边框空态，包含图标、标题、提示、可选操作；窄列减少横向留白和标题字号。                                                                                    |
| `client/tasks/board/enabled.ts`             | 集中保存并订阅启动读取阶段、功能开关和按主机解析的设置，暴露设置/看板打开入口；非法设置不启用看板。                                                                     |
| `client/tasks/board/filter-bar.tsx`         | 宽版双层工具栏：搜索、居中总数、视图操作和快捷键，以及筛选、可清除/可编辑的已选项、排序、时间窗口；实测宽度决定标签、列宽选择及溢出菜单。                               |
| `client/tasks/board/filter-options.ts`      | 从任务、项目、工作区与标签生成带计数的分组选项；投影已选 chips、隐藏空组、合并同类选择，项目过滤展开为工作区集合，也支持按某张卡的一项属性筛选。                        |
| `client/tasks/board/filter-sheet.tsx`       | 触摸筛选内容：可折叠分组、工作区搜索、带计数的选项、开关与排序二级选择；搜索聚焦时保留足够滚动空间以避开软键盘。                                                        |
| `client/tasks/board/hidden-count.tsx`       | 把实际隐藏的卡片按泳道展示在可折叠面板中，支持清除筛选；另提供设置预览的示例卡片。                                                                                      |
| `client/tasks/board/label-fit.ts`           | 根据筛选工具栏实测布局做纯决策：先收起行内列宽，再缩掉按钮文字；恢复时留 12 点富余以防阈值抖动。                                                                        |
| `client/tasks/board/lane-motion-plan.ts`    | 对比前后卡片矩形、泳道和邻接关系，计算重排、跨列飞行、离场与可视性；根据可见锚点和内容边界修正列表滚动。                                                                |
| `client/tasks/board/lane-motion.tsx`        | 测量列表与卡位并执行动画计划；原生可短暂覆盖真实列表并用卡片副本执行飞行或淡出，Web 走实时测量和卡位动画；管理动画层与订阅。                                            |
| `client/tasks/board/lane-resize.tsx`        | 用户改变列宽/折叠才平滑调整外层裁切宽度，窗口变化直接调整；内部内容一次性按终点宽度布局，另提供进退场位移和替换淡入。                                                   |
| `client/tasks/board/lane-scrollbar.ts`      | Web 专用样式及滚动监听：给泳道和不同类型的详情滚动区定制细滑块、滚动显隐、悬停/按下颜色，按主题更新。                                                                   |
| `client/tasks/board/lane-width-mark.tsx`    | 用相同比例的圆角轮廓绘制窄、标准、宽三种列宽图标，装饰图形本身不参与点击和读屏。                                                                                        |
| `client/tasks/board/menu-model.ts`          | 通用级联菜单的纯模型：主题外观、行高和分段布局、词匹配、视口内面板大小/位置，以及键盘焦点与选择 reducer。                                                               |
| `client/tasks/board/menu.tsx`               | 渲染可搜索的锚定级联菜单，跟随窗口测量选择展开侧并约束高度；处理键盘、指针、触摸内联二级选项及拖滚。                                                                    |
| `client/tasks/board/navigation.ts`          | 键盘跨列/列内移动和打开/返回指令、手势翻页阈值与防误点、默认手机泳道、侧栏状态计数及折叠后列宽计算。                                                                    |
| `client/tasks/board/new-cards.ts`           | 按主机记录新任务、进入/未见/已见状态；基于近期创建时间、当前可见列和 60% 可见阈值触发列提示及卡片轮廓闪动。                                                             |
| `client/tasks/board/params.ts`              | 编解码插件路由筛选和排序，合并设备默认值；按主机会话记忆上次参数、列折叠和手机版滚动位置，传递一次性打开卡片/清筛选信号。                                               |
| `client/tasks/board/phone-board.tsx`        | 顶部状态 tabs 配单列分页；iOS/Android 用原生横向 pager 并与宿主抽屉手势协调，Web 自判左右滑；详情和筛选用底板，详情可在同列前后切卡。                                   |
| `client/tasks/board/phone-search.tsx`       | 手机工具栏的独立搜索编辑界面，连接输入、清除、搜索状态和覆盖控制，避免在常驻工具栏塞入长文本框。                                                                        |
| `client/tasks/board/prefetch.ts`            | 从侧栏悬停/触摸意图及命令入口预热看板数据；为误触意图设短暂租期、关闭后保温，供快速再打开。                                                                             |
| `client/tasks/board/project-icons.ts`       | 去重找出尚无图像的项目并在筛选列表展示时补取；实际按图标版本缓存、请求去重由数据层负责。                                                                                |
| `client/tasks/board/search-coverage.tsx`    | 将搜索覆盖状态渲染为加载/暂停/失败的标记和提示，并按手机或紧凑布局提供不同的放置方式。                                                                                  |
| `client/tasks/board/search-history.ts`      | 有查询时取得历史搜索所有权，仅在可见、未暂停且未阻塞时逐页读取历史；加载回调以当前查询身份为准，查询变化清理旧错误。                                                    |
| `client/tasks/board/search-loading.tsx`     | 搜索状态上下文和跨布局输入装饰：旋转图标、读屏播报、暂停/继续及全文搜索开关；将历史分页和内容覆盖状态传给工具栏。                                                       |
| `client/tasks/board/search.ts`              | 筛选选项搜索的独立规则：切词、忽略大小写，各词必须出现在合并后的可见行文案中；不是全看板任务搜索。                                                                      |
| `client/tasks/board/sidebar-entry.tsx`      | 控制侧栏 Tasks 行的出现和当前高亮，挂接预热；按配置显示未筛选的待输入/运行/待查看计数，并接隐藏任务说明。                                                               |
| `client/tasks/board/sidebar-model.ts`       | 详情内嵌/浮动/底板模式判定和宽度约束，计算底板停靠及拖动结果；维护信息/消息 tab、选卡返回栈、Esc 次序及宽度/开闭偏好。                                                  |
| `client/tasks/board/sort.ts`                | 定义九个全列排序键和双向选项，处理空值末置、本地化名字比较和路由编码；判断历史列是否仅对已加载项排序。                                                                  |
| `client/tasks/board/strings.ts`             | 看板中英文文案，包括泳道空态图标、筛选摘要和按名称/日期/数值/时长选取的排序方向词。                                                                                     |
| `client/tasks/board/tablet-toolbar.tsx`     | 单行紧凑宽版工具栏：按可用宽度让计数为搜索让位，保留关键开关；触摸子菜单在同面板内部深入。                                                                              |
| `client/tasks/board/update-indicator.ts`    | 按主机记忆插件更新标记，只在看板可见时轮询更新状态；结合 Agent 更新给工具栏提供统一标记。                                                                               |
| `client/tasks/board/use-board.ts`           | 看板控制器：合并活动/分页历史、归档和 provider 子卡，解析筛选/排序及首条消息或全文搜索状态；连接停止、权限、读/未读、归档、跳转等动作，尽量保持未变泳道和回调引用稳定。 |
| `client/tasks/board/visibility.ts`          | Web 用页面可见性和节点交叉检测，原生用 AppState；仅可见时每秒推动共享时钟，计时文本自己订阅，避免整板按秒重绘。                                                         |

### 卡片、详情和操作控件

| 路径                                           | 设计                                                                                                                                                                        |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `client/tasks/cards/action-buttons.tsx`        | 通用卡片操作按钮，组合外观、图标/文字、提示、忙碌及禁用态，并接入操作行的宽度测量和收字机制。                                                                               |
| `client/tasks/cards/action-pressable.tsx`      | 共用按压反馈原语：区分鼠标和手指，手指静止一段时间后才给反馈，滑动或宿主 pan 消除反馈；支持抬升或独立缩放动画。                                                             |
| `client/tasks/cards/action-row.tsx`            | 依据各按钮的自然文字和图标宽度决定是否只留图标，必须保留文案的选项可换行；避免 Android `flexWrap` 产生空白行。                                                              |
| `client/tasks/cards/action-style.ts`           | 操作按钮高度、颜色和轮廓语义，权限选项的外观及文案保留规则、停止确认图标和 Web 动画样式。                                                                                   |
| `client/tasks/cards/archived-tag.tsx`          | 为父任务选择归档或历史来源徽记，渲染图标、短名和提示，给关系行复用。                                                                                                        |
| `client/tasks/cards/availability-tag.tsx`      | 翻译任务不可用的原因，提供行内标签和卡片折角互动提示；Web 支持悬停、外点及 Esc 关闭，触屏可固定提示。                                                                       |
| `client/tasks/cards/brand-mark.tsx`            | Agent 品牌图形（含自绘 Pi）与多色/单色选择，计算品牌、分支及中性色 pills 以适配明暗主题。                                                                                   |
| `client/tasks/cards/card-hints.tsx`            | Web 卡片和工具栏共享提示层，延时显示，按卡片或看板边界定位；通过数据属性与按需读取的文案注册提示，不为每个标记挂一个浮层。                                                  |
| `client/tasks/cards/card-menu-popover.tsx`     | 按看板边界和窗口坐标锚定右键/长按浮出菜单，窄触屏内联二级选项，并避免原生覆盖层初次测量引起错位闪动。                                                                       |
| `client/tasks/cards/card-menu.tsx`             | 生成任务上下文菜单，按卡可执行能力和值是否存在显示操作；能按该卡 Agent、项目或工作区筛选并复制信息，连接级联菜单。                                                          |
| `client/tasks/cards/card-time.ts`              | 从当前轮、上一轮、等待和子任务工作状态推导卡片开始时间、运行/等待时长和结束相对时间，以及对应提示。                                                                         |
| `client/tasks/cards/child-mark.tsx`            | 为子任务元数据行合成品牌与状态标记，使用行背景及动画开关统一各卡片和详情的视觉。                                                                                            |
| `client/tasks/cards/clock.ts`                  | 可注入时间源的共享 tick 与订阅；消费组件可只选择显示值且仅在结果变化时绘制，亦可使用调用方提供的固定时间。                                                                  |
| `client/tasks/cards/context-ring-bitmaps.ts`   | 内嵌上下文圆环的位图素材，供跨平台环形图复用。                                                                                                                              |
| `client/tasks/cards/context-ring.tsx`          | 绘制上下文占用圆环，提供普通/警告/危险阈值及紧凑 Token 数量和费用格式。                                                                                                     |
| `client/tasks/cards/cut-card-surface.tsx`      | 分段绘制不可用卡片的切角表面，斜描边略过接缝以避免圆端留下缝隙。                                                                                                            |
| `client/tasks/cards/detail-cards.tsx`          | 装配详情抬头与动作、当前轮/许可/错误、属性、子任务、首条/最近消息、计划、用量和活动；区分固定 tab、滚动头及双栏，按桌面/触摸分别排动作并维护滚动边缘。                      |
| `client/tasks/cards/detail-charts.tsx`         | 详情计时主区、上下文/Token 组成色条、活动时间图及摘要块，装配触摸/悬停提示、分段颜色和数值样式。                                                                            |
| `client/tasks/cards/detail-chrome.ts`          | 小型外部状态仓保存 tab 是否吸顶、滚动边缘及视口尺寸；抬头/底部动作条可分别订阅自己的字段。                                                                                  |
| `client/tasks/cards/detail-collapse.ts`        | 记忆并订阅首条消息、属性、子任务、用量等详情分区折叠偏好；查询匹配分区临时展开，区别于用户持久选择。                                                                        |
| `client/tasks/cards/detail-model.ts`           | 纯模型决定不同状态的详情主区、分区次序与缺省折叠；计算上下文阈值、Token 组成、活动时间线和摘要，provider 子任务不虚构独立用量。                                             |
| `client/tasks/cards/detail-scrollbar.ts`       | 按详情滚动容器类型提供 Web gutter 和 DOM 样式标记，并用调整内边距的方式把原生 sheet 滚动条移到内容留白之外。                                                                |
| `client/tasks/cards/details-format.ts`         | 属性路径按宽度折行或中间省略，格式化 Git 状态；给子任务排序、做状态摘要及共同模型基准，单独格式化偏离基准的模型/能力与计时。                                                |
| `client/tasks/cards/error-action.ts`           | 从错误文本选择可给用户的后续操作提示，考虑是否已有重置时间；无对应提示则不提供。                                                                                            |
| `client/tasks/cards/folded-text.tsx`           | 测量多行文本实际高度，按行数限制标题或消息并显示展开、折叠和渐隐；首次测量前保持截断，处理 Android 额外字框留白。                                                           |
| `client/tasks/cards/format.ts`                 | 通用显示格式：精确/粗略时长、等待、相对时间、Token、费用、上下文和路径；解析 provider 错误的限额重置时间并保留无法可靠解析的原话。                                          |
| `client/tasks/cards/index.tsx`                 | 统一导出卡片、详情组件、样式 token、计时器、图标和纯格式函数供 board 等模块使用。                                                                                           |
| `client/tasks/cards/mode-icons.ts`             | 按 provider 和模式名匹配图标，另提供通用思考强度图标。                                                                                                                      |
| `client/tasks/cards/panel.ts`                  | 集中浮出面板和短提示的主题外观，包括边框、背景、圆角与阴影。                                                                                                                |
| `client/tasks/cards/plan-dialog.tsx`           | 连接卡片的「查看计划」按钮与计划弹窗，将计划内容与审批操作放在同一对话框。                                                                                                  |
| `client/tasks/cards/project-icon.tsx`          | 优先项目图像；无图时用确定性颜色和首字符生成徽标，身份键纳入主机/项目以区分不同来源。                                                                                       |
| `client/tasks/cards/question-context-note.tsx` | 显示问答背景说明，含加载骨架、失败状态、正文折叠和行内翻译；紧凑版使用更短的折叠行数。                                                                                      |
| `client/tasks/cards/question-dialog.tsx`       | 复用同一交互正文渲染问答弹窗和详情中的行内问答：按请求管理会话状态、渲染选项/自填输入与预览、提交答案和显示背景。                                                           |
| `client/tasks/cards/rename-dialog.tsx`         | 卡片重命名表单和保存过程，提供弹窗输入、确认/取消并反馈提交状态。                                                                                                           |
| `client/tasks/cards/search-highlight.tsx`      | 为卡片和详情中的命中词着色；按命中位置剪裁片段，给不同来源字段单独图标并聚合命中摘要。                                                                                      |
| `client/tasks/cards/status-icon.tsx`           | 待输入、运行、未读、失败、完成、归档和停止的状态标记；Web 与原生分别执行旋转动画，原生共用运行环动画，按需持有。                                                            |
| `client/tasks/cards/strings.ts`                | 卡片操作与详情的中英文文案，按权限类型给请求标题和分隔文案，并按状态汇总子任务。                                                                                            |
| `client/tasks/cards/subagent-label.tsx`        | 只读 provider 子任务的中英文来源小标签，供卡片共享。                                                                                                                        |
| `client/tasks/cards/subtask-panel.tsx`         | 父卡子任务列表的开合：原生通过 LayoutAnimation 缩放已有外壳，Web 保留零高外壳提供 CSS 过渡起点；静态模式不播放。                                                            |
| `client/tasks/cards/subtask-row.tsx`           | 可复用子任务行：状态/品牌、标题、计时、可用操作；测量内容列宽取舍可选元数据，计时 tick 不重新挂载测量节点。                                                                 |
| `client/tasks/cards/surface-lift.ts`           | 统一卡片、行、胶囊、按钮与工具栏的按压/悬停规则：根据输入类型和减少动态效果设描边、投影或缩放，处理不同平台的轮廓。                                                         |
| `client/tasks/cards/tag-mark.tsx`              | 自绘标签图标，孔洞使用背景色，方便悬停或筛选 chip 更换底色时复用。                                                                                                          |
| `client/tasks/cards/task-card.tsx`             | 主卡片：由字段设置和宽度组织状态、标题、元数据 pills、上下文、错误/请求/子任务及动作；Web 悬停/双击，触屏长按菜单；只读虚线子代理、不可用折角、计划任务票券分别有专用视觉。 |
| `client/tasks/cards/ticket-card-surface.tsx`   | 计划任务票券外观：头尾分开绘制，两侧开缺口并用细虚线相连，复用高亮、折角、描边参数。                                                                                        |
| `client/tasks/cards/title-loading.tsx`         | 自动标题生成扫光：Web 使用 CSS 渐变，原生用分片构造斜光带并驱动位移。                                                                                                       |
| `client/tasks/cards/title-reveal.ts`           | 流式自动标题逐段追赶目标字符串；非流式、禁用动画或目标不再延续时直接使用当前标题。                                                                                          |
| `client/tasks/cards/title-undo.tsx`            | 呈现自动标题恢复/撤销按钮，按触屏和指针环境设置交互与提示，并委托共享标题更新控制器执行。                                                                                   |
| `client/tasks/cards/todo-row.tsx`              | 渲染卡片或详情里的任务清单项，用统一状态标记、标题和紧凑行布局体现 Todo 进度。                                                                                              |
| `client/tasks/cards/tokens.ts`                 | 从宿主主题派生卡片外观、状态/操作色和 pills；缓存主题计算，提供对比度修正以在明暗配色下维持文字与图形可读。                                                                 |
| `client/tasks/cards/unread-icon.tsx`           | 自绘「标为未读」图标，供卡片及详情按钮共用。                                                                                                                                |

### 测试范围

以下 128 项包括测试、集成支撑与配置；[集成测试说明](../../better-paseo/test/integration/README.md)不计入代码文件。

### 单元与组件测试

| 文件                                                 | 设计验证重点 / 测试作用                                                                                                             |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `test/unit/build-client.test.ts`                     | 验证安装构建把 Tasks 拆成独立 chunk，共用模块只打包一次；核对共享导入、加载边界、产物编码及源码目录不落盘。                         |
| `test/unit/context-ring-bitmaps.test.ts`             | 解码卡片与子任务的 4× PNG 帧，逐像素验证顺时针圆弧、透明边距及抗锯齿，并限制图集尺寸。                                              |
| `test/unit/details-detent-model.test.ts`             | 直接断言 Tasks 抽屉半开 58%、全开留 8、拖拽/甩动阈值，并验证共享详情抽屉的吸附和回弹模型。                                          |
| `test/unit/native-markdown-prose.test.ts`            | 跨 iOS、Android、Web 验证 Tasks 搜索高亮可装饰 Markdown 正文、内联代码和代码块，不改源文本。                                        |
| `test/unit/session-tokens-hook.test.ts`              | 验证卡片打开即读及每 5 秒轮询、关闭停读、重开先用缓存、切卡不串数据；同 Agent 多卡共享轮询。                                        |
| `test/unit/session-tokens-server.test.ts`            | 验证读取 Claude 会话及子代理令牌、去重与增量追加；Codex 取最新累计值；不支持或未落盘返回空并可后查。                                |
| `test/unit/settings-screen.test.ts`                  | 直接验证 Tasks chunk 所在的共享设置页只注册一次，按宿主语言实时改名而不卸载页面，清理时解除注册。                                   |
| `test/unit/shortcut-platform.test.ts`                | 验证 Tasks 快捷键平台判断优先 `userAgentData.platform`、兼容 iPadOS 的 Mac UA，缺浏览器信息时不走 Mac 路径。                        |
| `test/unit/tasks-action-touch.test.tsx`              | 区分手指、触控板与无障碍点击；滚动、拖曳、取消不误触；覆盖不同平台按钮触区、反馈及减弱动效。                                        |
| `test/unit/tasks-actions.test.ts`                    | 验证权限按原请求提交、简答与打开会话的边界；停止能力、确认、子树目标和批处理；归档、恢复、已读的待处理、回查和失败。                |
| `test/unit/tasks-agent-state-bucket.test.ts`         | 对照协议状态优先级；验证权限、错误、未读和初始化如何映射看板泳道与图标，历史恢复不误标运行。                                        |
| `test/unit/tasks-archive-scope.test.ts`              | 验证归档遍历所有分页；仅归档父任务先拆直接子任务，整个树则从叶节点开始；错误中止并报告已完成操作。                                  |
| `test/unit/tasks-availability-batch.test.ts`         | 验证批量可用性与逐卡结果一致、按 Agent 最新工作区查找、尽早停止分页及跨主机隔离；检查失败可在后续重试。                             |
| `test/unit/tasks-availability-presentation.test.ts`  | 归档历史若可恢复不加警告角标；缺失工作区仍警告并阻止相应操作。                                                                      |
| `test/unit/tasks-availability-server.test.ts`        | 区分路径丢失、文件、不可访问、归档、断线和恢复失败；按能力及提供商分开限制改名、恢复、标题生成，批内复用恢复检查。                  |
| `test/unit/tasks-availability.test.tsx`              | 验证迟到响应不串主机、只更新变动卡、隐藏时暂停、激活时复检；重挂载先显示该客户端的缓存，断线恢复后重新可用。                        |
| `test/unit/tasks-background-children.test.ts`        | 后台子孙任务不独立出现在板上，却可让祖先保持运行；覆盖非首页父任务、旧消息、重连和后台工作区。                                      |
| `test/unit/tasks-board-enabled.test.ts`              | 验证启用设置决定侧栏、快捷键、命令和订阅注册；覆盖冷启动、开关清理、重连缓存和跨版本丢弃、宿主语言更新。                            |
| `test/unit/tasks-board-lag.test.tsx`                 | 验证移动视口外泳道大变化延迟、小变化立即传播；进入视口取得最新值，Web 不延迟。                                                      |
| `test/unit/tasks-board-menu.test.ts`                 | 验证筛选及排序级联菜单的分组、方向和搜索、键盘与悬停所有权、溢出锚定、触控滚动和入场动效。                                          |
| `test/unit/tasks-board-render.test.ts`               | 挂载整板验证泳道、筛选、搜索及详情布局，计划审批与问题对话框、标题写回失败、移动滚动和底部快捷操作。                                |
| `test/unit/tasks-board-sheet-inset.test.tsx`         | 验证底部抽屉在 iOS/Web 的设计边距、Android 系统底部 inset 及缺少读数时的手势栏保留。                                                |
| `test/unit/tasks-board-sort.test.ts`                 | 验证名称、时间、数量各方向排序，原始名称与回退值、缺失值、自然排序、默认顺序及 Done 只覆盖已加载页的提示。                          |
| `test/unit/tasks-board.test.ts`                      | 验证标题逐字显示期间仅留住目标卡位置，不隐去实时状态变化；覆盖筛选、父子可见性、泳道宽度和隐藏子任务计数。                          |
| `test/unit/tasks-card-action-layout.test.ts`         | 在不同宽度、语言、字号下验证按钮可放入卡内，处理快速答复、打开、归档、停止及问句的顺序和宽度复用。                                  |
| `test/unit/tasks-card-arrival.test.ts`               | 验证改名重排或跨泳道之后只强调到达卡，关闭动效时取消。                                                                              |
| `test/unit/tasks-card-hints.test.ts`                 | 验证提示锚点避开边缘、工具栏锚点规则，以及最后回合、更新时间、问题等待和子任务工作时长显示。                                        |
| `test/unit/tasks-card-menu-scroll.test.tsx`          | 验证两类触屏卡菜单使用原生滚动且命中区域完整；短菜单没有零高祖先吞掉触摸。                                                          |
| `test/unit/tasks-card-ticket.test.ts`                | 验证票券首尾、孔洞、缺角和角标在各选中/错误/焦点状态的呈现；多行标题不改变缺口位置。                                                |
| `test/unit/tasks-cards-web.test.ts`                  | 验证桌面卡片 hover、焦点、分割线和快捷按钮；按泳道在原位置提供归档/恢复等操作，并覆盖动作依赖边界。                                 |
| `test/unit/tasks-cards.test.ts`                      | 覆盖原生/共享卡片状态和缺角、路径及复制、模型和子代理徽记、文本区与文件链接，以及滑动后无菜单误触。                                 |
| `test/unit/tasks-carry.test.ts`                      | 验证跨重挂载保留的是经过 schema 校验的卡片数据与对应选项；旧字段兼容，另一版 bundle 的快照失效。                                    |
| `test/unit/tasks-chunk-schedule.test.ts`             | 验证入口启用后延迟预取、关闭可撤销；Command Center 或设置页可立即拉取并接管临时侧栏行。                                             |
| `test/unit/tasks-chunk.test.ts`                      | 验证分块只取一次，按 bundle 模块求值，重连可复用同版本代码；失败重试、立即与计划请求去重及取消。                                    |
| `test/unit/tasks-codex-subagent-facts.test.ts`       | 验证按宿主 Codex 配置启动 app-server 并取类型、模型和推理级别；宿主已有事实时不重复读，慢读取不阻塞首屏。                           |
| `test/unit/tasks-collapsed-arrivals.test.tsx`        | 验证折叠泳道统计新建及迁入，即使同时迁出；不计首屏与旧分页，作用域变化清空，适配暗色和减弱动效。                                    |
| `test/unit/tasks-conversation-search-server.test.ts` | 验证正文关键词与有界摘录、跨页游标，不搜索工具输入输出，不唤醒关闭会话；区分不可用和可重试失败。                                    |
| `test/unit/tasks-conversation-toggle.test.tsx`       | 验证纯图标仍具完整无障碍名称，全文开关默认关、增量启动，清空后释放结果。                                                            |
| `test/unit/tasks-data.test.ts`                       | 覆盖 Agent/工作区订阅、刷新接力和跨页历史；校验实时更新不被旧快照覆盖、归档时间窗不被后续更新延长。                                 |
| `test/unit/tasks-detail-columns.test.tsx`            | 覆盖详情列与标签布局、计划更新、正文翻译/复制和消息时间；独立滚动区、粘性标签及阅读位置恢复。                                       |
| `test/unit/tasks-detail-model.test.ts`               | 验证按状态排列详情与请求操作，时间戳 epoch 比较、令牌拆分及子任务摘要，未记录的回合结束不补造。                                     |
| `test/unit/tasks-detail-pills.test.tsx`              | 验证详情内各类徽记使用统一悬停填色。                                                                                                |
| `test/unit/tasks-detail-reads.test.tsx`              | 验证打开卡片读取首条提示、最后发送和最后回复；缓存空值、同步加载态及 epoch 变化引发重读。                                           |
| `test/unit/tasks-detail-title-fold.test.ts`          | 验证长标题五行渐隐并可展开，短标题无折叠控件，采用最近一次原生布局测量。                                                            |
| `test/unit/tasks-device-preferences.test.ts`         | 验证主机字段只迁移一次、设备隔离、共享设置不带设备字段、写失败回滚及延迟载入不覆盖重置。                                            |
| `test/unit/tasks-device-settings-host.test.ts`       | 验证旧版使用板内存储、新版使用设置 hook；不同宿主/插件版本并存，局部更新不覆盖其他看板刚改的字段。                                  |
| `test/unit/tasks-device-settings.test.ts`            | 验证从共享设置播种并一次性导入旧记录，编辑按修订串行保存，处理 hook 更新和首次载入前的快捷键临时值。                                |
| `test/unit/tasks-device-storage.test.ts`             | 验证原生 AsyncStorage、Web localStorage 重启持久化、schema 扩展更换旧运行时与旧版共享存储。                                         |
| `test/unit/tasks-empty-state.test.tsx`               | 验证分栏及整板空态在不同主题、界面字号和窄屏仍读得清；保留手机筛选入口。                                                            |
| `test/unit/tasks-error-action.test.ts`               | 验证已知提供商配额错误的本地化提示、重置时间与重试建议，不将未知字符串或裸状态码误诊。                                              |
| `test/unit/tasks-error-dismissals.test.ts`           | 验证仅保存指定 Agent 最近一次忽略错误；新错误或同错再次发生仍显示。                                                                 |
| `test/unit/tasks-fake-paseo.test.ts`                 | 验证假宿主的过滤、键集分页、订阅 ready 边界、背景排除、增删事件与重连快照；记录权限回应。                                           |
| `test/unit/tasks-filter-scrollbar.test.tsx`          | 验证筛选抽屉的分组、折叠、搜索与平台滚动条；清空筛选不清排序，页脚可关闭并进入设置。                                                |
| `test/unit/tasks-first-prompt.test.ts`               | 验证首条提示分页、搜索与详情共享缓存、取消恢复原读数并隔离迟到响应；现成结果不重复读。                                              |
| `test/unit/tasks-folded-text.test.tsx`               | 验证长文折叠不闪、短文不加折叠行，列宽及动画中变化后保持正确高度。                                                                  |
| `test/unit/tasks-icon-color.test.ts`                 | 验证 PNG 行滤波解码及 SVG 颜色提取；在黑白底上优先取足量彩色，无法解码时无颜色。                                                    |
| `test/unit/tasks-label-fit.test.ts`                  | 验证在文字与可用宽度临界点先缩泳道、再隐藏筛选标签；反向恢复保留余量，直接 resize 和换行也能重新判断。                              |
| `test/unit/tasks-lane-loading.test.tsx`              | 验证搜索空列表不在历史分页间跳闪、错误可见，初次历史等待与归档独立加载，memo 响应加载变动。                                         |
| `test/unit/tasks-lane-motion-cover.test.ts`          | 验证列表滚动时的重排位移与补偿、批量变化遮罩阈值，以及各平台独立动效值和驱动。                                                      |
| `test/unit/tasks-lane-motion.test.ts`                | 验证移动卡跨泳道飞行、邻居滑移、从视口外淡入、折叠泳道落点、滚动锚定和大批变化阈值。                                                |
| `test/unit/tasks-lane-oracle.test.ts`                | 验证独立对照器检测祖先运行状态、后台子任务是否按规定呈现、父子条目错位和多余卡片。                                                  |
| `test/unit/tasks-lane-scroll.test.tsx`               | 验证原生列表短时延迟、拖动或第二次切换取消/重设持有；正常滚动与 Web 无延迟。                                                        |
| `test/unit/tasks-last-human-message.test.ts`         | 从尾页回找人工文本并跳过机器信封或空白，保留序号；验证游标停滞、按版本保留缓存和触发刷新。                                          |
| `test/unit/tasks-last-message.test.ts`               | 验证从会话尾部取最近助手回复，投影保留序号及分段边界；共享读取、订阅 ready、重开刷新和新旧响应顺序。                                |
| `test/unit/tasks-new-cards.test.ts`                  | 验证不把首屏或旧记录计作新增，跟踪未见卡片与方向徽记，入场强调最多一次且保持列表引用稳定。                                          |
| `test/unit/tasks-open-shortcut.test.ts`              | 验证宿主选中隔离、物理组合键、重复及 IME 排除、录制暂停、解绑、清除重置和设备持久化。                                               |
| `test/unit/tasks-parent-origins.test.ts`             | 验证归档后幸存子任务的前父关系，包括离线需重读与事件乱序；手动拆分不误记，失败可查，版本未变返回空。                                |
| `test/unit/tasks-phone-search.test.tsx`              | 验证手机搜索栏先测量再展开、仅有内容时出现清除，退出可中途反转，减弱动效立即收敛。                                                  |
| `test/unit/tasks-prefetch.test.ts`                   | 验证悬停意图和命令入口触发看板预热；轻扫不启动、重复不叠加、失去意图后释放。                                                        |
| `test/unit/tasks-question-context.test.ts`           | 验证同步/异步问句从当前回合取此前计划或回复，不跨人类消息；缓存、重试及详情展示条件。                                               |
| `test/unit/tasks-question-dialog.test.tsx`           | 验证普通、Codex、OMP 等问题形态，原始标题和选择、必填、自定义及多选约束；分页、对话框和卡片共享草稿。                               |
| `test/unit/tasks-rename-server.test.ts`              | 验证对正确宿主写入去边缘空白后的标题；空值、回收目录、断线和超时被拒且连接关闭。                                                    |
| `test/unit/tasks-rename.test.tsx`                    | 验证手动标题编辑的布局、校验与提交；工作区不可用动态禁用，自动能力缺失不拦手动，提供商子代理只读。                                  |
| `test/unit/tasks-resume.test.ts`                     | 验证恢复历史不把已完成卡误判为运行；真实新回合才迁移，首次遇到初始化也保持历史状态。                                                |
| `test/unit/tasks-rolling-count.test.ts`              | 验证初始静止、连续滚动接续、完成清旧及作用域变化或减弱动效时直接显示。                                                              |
| `test/unit/tasks-round-button-size.test.tsx`         | 验证图标和圆按钮尺寸可独立设定，无外边线仍保留活动态及触控范围。                                                                    |
| `test/unit/tasks-search-conversations.test.ts`       | 验证轮询任务间公平推进且并发上限为二；暂停和恢复、切换词/关闭全文搜索清理，摘录和缓存有界。                                         |
| `test/unit/tasks-search-coverage.test.tsx`           | 验证搜索字段计数和历史状态、失败/重试、暂停/继续、短读取无闪烁及手机状态动效。                                                      |
| `test/unit/tasks-search-first-prompts.test.tsx`      | 验证首条消息与详情共享读取和空缓存，限制并发、支持历史续页，关闭时停队列；子代理仅在有可用父会话时读自身消息。                      |
| `test/unit/tasks-search-highlight.test.tsx`          | 验证标题、路径、分组及会话命中来源的显示；截断仍露出命中，搜索期间展开匹配组并在清除后恢复。                                        |
| `test/unit/tasks-search-history.test.tsx`            | 验证搜索期间遍历历史，结束恢复时间窗与普通游标；刷新、失败重试及取消后丢弃迟到分页。                                                |
| `test/unit/tasks-search-hits.test.ts`                | 验证展示字段和隐藏元数据的命中顺序、原大小写高亮、自然摘录及路径折叠不暴露原 home。                                                 |
| `test/unit/tasks-search-live-title.test.tsx`         | 验证卡片重命名后活动查询实时更新，不让较旧标题快照夺回结果。                                                                        |
| `test/unit/tasks-search-retry.test.ts`               | 验证已加载、进行中、失败/不可读计数，单卡重试和分页共用所有者关闭保护。                                                             |
| `test/unit/tasks-search.test.ts`                     | 验证标题改名、跨字段全词匹配和字面字符、原始/显示路径、首条消息与其他筛选并用；子任务可单独匹配。                                   |
| `test/unit/tasks-server.test.ts`                     | 覆盖 daemon CLI 能力与批量停止、空闲异步问题撤回、恢复归档、连接及参数错误，以及父归档来源追踪挂钩。                                |
| `test/unit/tasks-settings-page.test.ts`              | 覆盖设置页导航、开关与通知、设备快捷键录制、无效记录重置、宿主终端、翻译设置与聊天开关独立。                                        |
| `test/unit/tasks-settings-preview.test.ts`           | 验证示例泳道和卡片随布局、密度、字段开关即时变化，可复制样例；不访问真实板数据或后台。                                              |
| `test/unit/tasks-settings.test.ts`                   | 验证旧格式迁移、单字段不合法时局部回退、密度预设与自定义往返，以及标签数和时间窗换算。                                              |
| `test/unit/tasks-sidebar-model.test.ts`              | 验证详情侧栏 inline/浮层/底部抽屉切换迟滞、拖拽与 snap、手机/桌面宽度和返回栈，Esc 按优先顺序处理。                                 |
| `test/unit/tasks-sidebar-tips.test.tsx`              | 覆盖中英文详情操作提示、分组筛选、父子导航、标题加载/撤销、目录动作及键帽显示；悬停延迟后避边，滚动或按压即收起。                   |
| `test/unit/tasks-status-freshness-matrix.test.ts`    | 覆盖活动/历史初始化、运行、等待输入、失败、未读、完成、关闭、归档；另一列表的旧快照不逆转状态或制造重复卡。                         |
| `test/unit/tasks-status-freshness.test.ts`           | 验证运行卡忽略旧 Done 快照但仍接收真实回合结束。                                                                                    |
| `test/unit/tasks-stop-control.test.tsx`              | 验证拆分停止按钮及菜单的各平台颜色、分隔、模态锚点和禁用状态；按父子状态给出可用范围，不停止只读提供商子代理。                      |
| `test/unit/tasks-stop-marks.test.ts`                 | 验证停止标记持久化、过期/坏记录淘汰、上限及串行写；新回合或归档清理对应停/读/未读标记。                                             |
| `test/unit/tasks-subagent-timeline.test.tsx`         | 验证子代理头尾消息、父任务名、缓存空态、读取错误、只在可见时读取和运行中每 15 秒刷新。                                              |
| `test/unit/tasks-subagent-type.test.ts`              | 验证已知子代理类型图标、未知名保留、模型及推理级别解析，令牌数不混入模型名。                                                        |
| `test/unit/tasks-subagents-server.test.ts`           | 验证提供商子代理注册表版本、更新排序和清理；初始化读已加载父任务、重订阅补种、无更新流限频及离线空结果。                            |
| `test/unit/tasks-subtask-panel.test.tsx`             | 验证原生动画和 Web CSS 展开/收起，退出后卸载、半途反转、恢复展开不重播，减弱或关闭动效时 直接更新和清理。                           |
| `test/unit/tasks-tablet-lane-layout.test.ts`         | 验证平板窄/默认/宽三档泳道在任意折叠组合仍维持全开宽度，并随窗口变化。                                                              |
| `test/unit/tasks-tablet-search-layout.test.tsx`      | 跨宽度/平台/字号/语言验证搜索占位、逐词删除、停止或失败提示、读屏单一播报及过渡时不破坏布局。                                       |
| `test/unit/tasks-title-generation-server.test.ts`    | 覆盖后台标题的历史采样、提供商/模型选择、工具限制、流式预览与实际写入、任务去重、失败清理和撤销；首回合自动标题与工作区名同步条件。 |
| `test/unit/tasks-title-loading.test.tsx`             | 验证原生标题扫光的裁切副本和行数限制、Web 梯度及样式卸载；关闭或减弱动效时显示静态标题。                                            |
| `test/unit/tasks-title-reveal.test.tsx`              | 验证按完整字符渐显标题，可接续流式增量并在结束后补齐；非流式重命名及禁用动效立即显示。                                              |
| `test/unit/tasks-title-settings.test.tsx`            | 验证继承或自选模型、思考选项、提示词编辑和恢复、配置目录、跨端修订和失败/重试；区分紧凑与桌面布局。                                 |
| `test/unit/tasks-title-update.test.ts`               | 验证标题任务待处理、事件驱动的状态读取和去重、错误/重连、流结束前固定卡位及共享限时撤销。                                           |
| `test/unit/tasks-todo-summary.test.ts`               | 验证从历史和实时流取最新计划/待办，解析数量与勾选；同一订阅共享、旧分页不覆盖新事件、重连复查并清除无待办旧进度。                   |

### 集成、审计与测试支撑

| 文件                                               | 设计验证重点 / 测试作用                                                                                             |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `test/integration/archive-scope.test.ts`           | 在真实 daemon 验证仅归档父任务时拆直接子任务且保留孙级关系，整树归档跨工作区/开页状态按后代优先。                   |
| `test/integration/helpers/lane-oracle.ts`          | 独立从 daemon 全部原始 Agent 与工作区记录推导应有泳道与祖先运行状态，双向报告缺失、错位、额外卡及不当暴露的后台卡。 |
| `test/integration/helpers/mount-board.ts`          | 用 React 测试渲染器挂载真正 `useTasks`，可选历史窗和归档泳道，记录异步渲染供状态断言并提供卸载。                    |
| `test/integration/helpers/real-daemon.ts`          | 为集成测试启动临时 home/独立端口上的真实 daemon，提供 CLI/SDK 连接、目录插件安装、完整分页枚举与清理。              |
| `test/integration/lane-audit.test.ts`              | 检查给定隔离 daemon 的真实数据副本，将看板实际每张卡与原始记录推导结果比对；未设审计地址则跳过。                    |
| `test/integration/lane-provider/index.server.ts`   | 注册无需真实模型的确定性提供商，提示词驱动延时、权限问答、等待停止或失败，用来复现真实更新序列。                    |
| `test/integration/lane-provider/package.json`      | 声明只供测试的私有 ESM 包，让确定性提供商可从目录加载。                                                             |
| `test/integration/lane-provider/paseo-plugin.json` | 将 `bp-lanes` 声明为目录插件并限定最低兼容 Paseo 版本。                                                             |
| `test/integration/lanes-live.test.ts`              | 在真实 turn 中逐渲染核对运行、问答、失败、停止、跨端已读、新轮、Agent/工作区归档与父子/后台汇总；检查并发任务。     |
| `test/integration/lanes-seeded.test.ts`            | 注入超过一页的工作区及旧未读记录，比对所有泳道，覆盖时间窗、孤儿、跨页近期归档/失败，以及重启重连与刷新一致性。     |
| `test/unit/helpers/availability-batch-fixture.ts`  | 构造分布于一页或跨页工作区的批量卡片；包含归档、正在归档、后台、缺目录、缺记录和不可用提供商。                      |
| `test/unit/helpers/fake-paseo.ts`                  | 提供可配置的宿主 PaseoApi；有过滤、排序、分页、订阅 ready、变更及重连推送，记录请求供看板测试断言。                 |
| `test/unit/helpers/fake-workspace-directory.ts`    | 模拟 daemon 排除归档、按条件含后台的工作区键集分页，以及 SDK 按 ID 跨页刷新；暴露请求供批量检查计数。               |
| `test/unit/helpers/forget-carried.ts`              | 在单元与集成用例前清除看板全局保留的卡片、设置及会话，避免提前加载模块和串测试。                                    |
| `test/unit/helpers/native-prose-text.ts`           | 还原 Markdown 原生节点中的可见正文，供卡片断言读取文本而非内部表示。                                                |
| `test/unit/helpers/plan-request.ts`                | 构造 Claude ExitPlanMode 与 Codex 合成审批及原始动作载荷，覆盖保留模式与卡片内嵌计划。                              |
| `test/unit/helpers/quiet-renderer.ts`              | 共享渲染支撑，仅过滤 React 测试渲染器的弃用提示，不吞其他控制台错误。                                               |
| `test/unit/helpers/rn-mock.ts`                     | 提供可切换平台的 RN 宿主组件和最小事件/动画替身，供看板组件断言结构、样式与交互。                                   |
| `test/unit/helpers/yoga-host-layout.ts`            | 用带 Fabric errata 的 Yoga 计算原生树框架，以稳定字宽测量回传 `onLayout`；用于卡片、详情和工具栏溢出验证。          |
| `vitest.config.ts`                                 | 给单元/组件套件定义 Node 环境和超时，并在每例清空 Tasks 全局保留状态。                                              |
| `vitest.integration.config.ts`                     | 给隔离 daemon 套件设置独立入口、较长超时、关闭文件并行及 Tasks 全局清理。                                           |

### Better Paseo 需求文档与源码的版本差异

| 主题       | 旧需求说明                                     | 当前源码                                                                                                                                                  |
| ---------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 搜索       | 连续子串、首条消息，较旧的任务需手动加载。     | 按空白拆词组合匹配；搜索期间可自动补取选定时间窗口内的历史页；可选全文模式读取可用会话的消息和推理，可重试的失败提供重试。                                |
| 处理 Agent | 问题转会话标签，连同子任务停止仅列直接子任务。 | 部分问题可在卡片/弹窗回答；连同子任务的停止操作递归收集可停止的 Paseo 后代。另有标为未读、隐藏错误、仅归档自身/整树归档等操作。                           |
| 设备与展示 | 标题行数 1–4；跨版本共享旧版设备记录。         | 标题行数可选“全部”；旧记录仍供兼容，新设备设置按运行时代际隔离，并按 revision 合并字段。恢复历史的初始化不等于运行，仍带错误的空闲/关闭会话也可判为失败。 |

## 2. 与 PM 任务页文档的差异

PM 所指的是 [PM 页面手册](../../project-management-agent-v4/docs/guides/project-management.md#原生右键操作)里工作区和项目的任务集合、创建页及详情，不是 PM 的 Agent Chat 或 Run 看板。[本仓页面注册表](../packages/pm-integration/src/pages.ts)记录的主入口为 `/pm/:workspaceSlug/issues`、`/pm/:workspaceSlug/projects/:projectId/issues`；完整创建页在各自的 `/issues/new`，详情使用相应作用域的 `/entities/:entityId`。Paseo 的 `/project-management` 在 Web/Electron 内嵌 PM 页面，原生端外开；PM 继续管理其页面和登录，不通过 Better Paseo Tasks 渲染业务工作项。

| 维度            | Better Paseo Tasks（当前源码）                                                                                                                                          | PM 任务页（文档为主，关键点对照源码）                                                                                                                                                             |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 对象、ID、范围  | 当前 Paseo host 下跨 workspace 聚合 Agent，按 Agent ID 识别；Provider 子 Agent 是只读投影。                                                                             | 真实、可持久编辑的 `work_item`（如 `TASK-102`），Markdown 是内容权威；工作区和授权项目限定范围，项目页面的固定项目不能清除。                                                                      |
| 列与状态权威    | 待输入、运行中、待查看、已完成，外加可选已归档；根据执行态、权限请求、attention、错误和归档重算。卡片可自动跨列，不能拖拽修改状态。                                     | 可按配置的工作流状态、优先级或保存的字段分组。宽屏可将可写卡片拖到合法目标：按状态分组走允许的状态边；按优先级分组只改优先级。窄屏使用列切换及显式操作。                                          |
| 同名“完成”      | 会话空闲或关闭可进已完成，手动停止后也可能落在此列；不代表交付或验收。                                                                                                  | 完成是有权限的显式业务状态转换。Agent 执行成功、测试通过、PR 合并、已阅、通知已读和人工验收都不是该转换；当前核心也不强制以 Submission/Review 为转换前置条件。                                    |
| 集合与筛选      | 主视图是状态看板；筛 Agent/Provider、标签、项目、workspace，按分支、标题、耗时、上下文等排序并可隐藏子任务。                                                            | 一组授权任务可投影为列表、看板、日历、甘特或关系图；有全部、我的、关注等范围，支持任务字段、归档、仅待审阅、保存视图和完整查询。                                                                  |
| 搜索            | 匹配选定时间范围内的卡片，可自动补取历史页；覆盖标题、工作目录、模型、PR 等；默认按需读取首条提示，也可开启全文模式读可用会话的消息与推理。不为搜索唤醒关闭的会话。     | 搜索与 PM 集合的授权范围、筛选和保存视图相交；查询的是工作项及其文档字段，不扫描 Paseo 会话消息。                                                                                                 |
| 卡片信息        | Provider/模型/思考级别、工作区/分支/路径、运行时长、上下文环、请求、错误和子 Agent 摘要。                                                                               | 标题、状态、负责人、优先级、截止日期、标签；工作区视图显示项目。存在业务 Run 时可附执行摘要；摘要不决定任务状态。                                                                                 |
| 查看与编辑      | 桌面选中显示右侧详情；窄屏是 sheet。内容以提示词、回复、轮次活动、用量、父子执行和只读 Markdown 为主；“打开”跳到所属 Agent 标签页，另有标题/权限等专用操作。            | 详情属于工作项，可编辑 Markdown 正文和属性；有草稿、revision、历史差异、讨论、关联和运行/交付区域。手册标注 `768–900px` 时详情浮在集合上方，手机使用全屏详情承载长文编辑。                        |
| 新建与关系      | 看板不创建业务任务；父子来源于 Paseo 编排或 Provider 执行树，另有会话 todo 计数，不能拿来当 PM 子任务。                                                                 | 可从目标列、任务集合等入口新建；项目页固定项目，工作区创建要选项目。正式父子及依赖写入 PM 核心，依照关系约束，并非 Agent 的派生轨迹。                                                             |
| 任务操作与权限  | 停止轮次、回应 Agent 的权限/问题、已读/未读、重命名和 Agent 归档/恢复；能力由 SDK、插件 RPC、daemon 与 CLI 决定。停止保留会话；Provider 子 Agent 没有独立的这些写操作。 | 编辑状态、优先级、负责人和任务说明，关注、评论、归档/恢复等走 PM 授权；有保存冲突及不确定写入恢复。业务权限不能用 Agent 的工具许可替代。                                                          |
| 注意提醒        | 权限等待、失败和会话未看决定告警/泳道；侧栏汇总未筛选的待输入、运行中、待查看。                                                                                         | “待审阅 · N”是个人对已保存变更的已阅水位，不是列状态；打开任务不会清除。通知已读、变更已阅与业务状态相互独立。                                                                                    |
| 已完成与归档    | 默认 24 小时，可切 7 天/全部；已完成和可选归档列共享历史分页。归档列还可显示自身未归档但所在 workspace 或项目已归档的 Agent。                                           | 也提供 24 小时/7 天/全部的已完成范围，单独说明筛选和完成窗口隐藏数。归档是业务工作项的独立范围筛选，不能当作 Agent 归档或外置文件隐藏。                                                           |
| 宽/窄屏与快捷键 | 窄屏一次一列；桌面可折列和调列宽，`J/K/H/L` 移动，`Enter` 跳 Agent 标签，空格切详情，`/` 搜索。设备设置控制列、卡片密度和打开快捷键。                                   | 窄屏一次一列；桌面折叠为 44px 列、三档列宽，按工作区及项目在浏览器保存；`J/K/H/L` 移动、`Enter` 开工作项详情、`Esc` 关详情，`/` 聚焦搜索。                                                        |
| 更新与写入恢复  | Agent 与 workspace 订阅、历史分页、分包和按需详情读取组合成本地展示；停止/已读等有插件宿主能力门槛。                                                                    | PM 核心 HTTP 读写与 SSE；明确区分草稿、发送、未知结果和已保存。创建用原幂等键核对，命令用原 `commandId`，更新使用 revision，冲突/未知不盲目重发。                                                 |
| Agent 与交付    | 直接观察和操作当前会话；无 PM 任务文档、交付证据快照或工作流节点。                                                                                                      | 任务可关联 Run 和“代码交付 · GitHub”，后者按任务 revision 与独立工作目录记录验证、Draft PR/CI/评审。文档明确交付工作台仍隐藏；另行授权的工作流最多推进受配置支持的进行中/待审核，不写完成或取消。 |

关键实现锚点：Better Paseo 的 [`agent-state-bucket.ts`](../../better-paseo/client/tasks/agent-state-bucket.ts)、[`use-board.ts`](../../better-paseo/client/tasks/board/use-board.ts)、[`register.ts`](../../better-paseo/server/tasks/register.ts)；PM 的 [`TaskCollectionView.tsx`](../../project-management-agent-v4/apps/web/src/features/pm/markdown/TaskCollectionView.tsx)、[`TaskDetailSurface.tsx`](../../project-management-agent-v4/apps/web/src/features/pm/markdown/TaskDetailSurface.tsx)、[`controller.ts`](../../project-management-agent-v4/apps/web/src/features/pm/markdown/controller.ts) 和 [`pm-views/index.tsx`](../../project-management-agent-v4/packages/pm-views/index.tsx)。

### 采用建议

- **可参考交互实现**：看板的移动单列、折叠/列宽、键盘聚焦、筛选后的隐藏提示、触屏操作显隐。PM 已有相似能力，差异应落在现有 PM 组件与令牌，不复制一个 Tasks 页面。宿主的[视觉对齐约定](refactors/pm-style-alignment.md)也不要求移植页面布局。
- **不可复用业务判定**：不能把 Better Paseo 的“已完成”映射成 PM 完成，不能把“待查看”映射成 PM 待审核或待审阅，也不能把停止 Agent 映射为取消工作项。保留 PM 的身份、revision、权限和状态边，执行信息只作为单独实体/摘要展示。
- **如需跨页关联**：使用明确保存并授权的 PM 工作区/项目/任务 ID 与执行标识提供双向深链接；不要靠标题、分支或 cwd 猜关联，不让任何一侧的界面行为隐式改另一侧业务状态。

本文是文件、调用关系和文档核对，不是新的运行、平台视觉或真实交付验收记录。
