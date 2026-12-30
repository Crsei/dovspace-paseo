# Dovspace 当前开发任务清单

[两天做了什么](#两日回顾) · [12 月 27 日分工](#12-月-27-日分工) · [仓库分工](#去哪里改) · [完成条件](#完成条件)

本轮用「周报导出支持跨月日期范围」验收。**在 Bots 讨论，交给 Agent 实施，从 Inbox 回答时区问题，在 Workbench 核对两版结果，最后在 Storyboard 讲清为什么这样改。** 用户从任何一步返回，都应能找到原任务、负责人和下一步。

## 开发进度

**2026-12-28 · R12.1 单项试点。** [同一工作卡上的真实返工与复验](qa-evidence/r121/README.md)已完成。首版漏掉 3 月 1 日，独立核查退出 1。开发助手收到反例后修改原文件，新核查会话退出 0。两版和过程已在 TASK-060 的 Workbench 发布。执行使用隔离主机适配器，任务状态和正式审核未变。

**2026-12-27 · 整轮基线。** 以下统计保留该轮环境和结果。12 月 28 日只复验 R12.1，没有重跑整份清单。

| 对照范围                                 | 当前结果                                           | 怎么读                                                                                                                                                                                          |
| ---------------------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 本页开发清单                             | **112/142 已验证**。原清单 62/82，五批追加 50/60   | 余 30 项，按原编号跟踪。交互交付 R1–R12 已含在原清单中，11 项已验证，R9 待真机。                                                                                                                |
| [使用流程](developer/usage-checklist.md) | **57/64 通过**，3 项部分验证，4 项受阻，0 项失败   | [12 月 26 日首测](qa-evidence/usage-mainline/README.md)有 45 项通过。[27 日复测](qa-evidence/usage-mainline/retest/README.md)新增 12 项通过，其中 3 项修复后通过，9 项补齐验证。27 个分支另计。 |
| PM 项目 PRJ-004                          | **17/28 已完成**，3 项待审核，2 项进行中，6 项待办 | 15:40 按[固定工作账号](pm-integration.md#project-work)只读核对未归档任务及依赖。任务状态与发布、正式签核分开统计。                                                                              |

本页的「开发 R9」指设备通知。「主线 R9.2」等带小数的编号属于使用流程。三套数字分别回答开发验收、用户能否完成操作和项目任务状态，不能相加或换算为产品完成率。

**开发清单余下 30 项。** 15 项待开展专项验收，1 项进行中，13 项已改待验，1 项受阻。本次按主线记录将工作台与故事板 4 项、对话与收件箱 3 项、插件 2 项更新为待验，集成目录标为授权受阻。原有 112 项勾选未变。各项仍以对应版本、平台和实测范围为准。

### 两日回顾

| 上海时间                 | 用户现在能做什么                                                                                                                                        | 范围与依据                                                                                                                                                                                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 12 月 26 日 · 协作与交付 | 在[侧栏](qa-evidence/bots-collaboration/sidebar/README.md)切换助手和群聊，确认后交给编程会话。按指定版本试用、提补测、比较两份同名 v1，从故事回查首版。 | [真实模型改文件与独立复核](qa-evidence/bots-collaboration/coding-real/README.md)用隔离仓库。[六个主题](workbench-content-plan.md#第一轮记录--2026-年-12-月-26-日)已在项目发布，交互走查使用隔离数据。                                                                     |
| 12 月 26 日 · 反馈与 SDK | 将选定消息归并为反馈，观察规则，复验一个文案候选。项目 Agent 可经审批提交成果并完成任务。                                                               | [R10–R12](qa-evidence/workbench-p2/README.md)只改样本文案。[指定项目 SDK 实测](qa-evidence/pm-agent-sdk/live-access.md#一次业务执行回合)核实 11 条签名写入回执，仍有两条历史读取无法回查，未验证独立 OAuth 写入。                                                         |
| 12 月 26 日 · 日常操作   | 从首页草稿到项目排期和逐项验收可接续。设置、业务页与错误恢复入口分批改造，外部服务缺什么条件可逐项查。                                                  | [62 页导航复扫](qa-evidence/pm-settings-three/README.md)、[28 个页面及状态](qa-evidence/pm-actions-five/README.md)、[34 项外部与混合依赖](qa-evidence/settings-34/README.md)。真实第三方服务未启用。[官网 24 页](qa-evidence/marketing/README.md#p2-本地验收)仅本地验收。 |
| 12 月 27 日 · 查证与速度 | 搜「结束日」找到决定，从历史 CSV 回查漏日，再看提议和采纳。桌面工作台首次可见中位数，独立直达 17.02 → 8.58 秒，内嵌首次 3.87 → 1.48 秒。                | [双入口性能发布](qa-evidence/pm-open-motion/live/README.md)每组 5 次成功样本，两个入口内容不同，各自前后比。[A25–A27](qa-evidence/weekly-reading/README.md#构建与验证范围)随后只更新 3224。                                                                               |
| 12 月 27 日 · 三处回归   | Agent Chat 返回原工作区不再 404，新 Bot 计划可先暂停，仅改完成状态保留签核，再改标准则旧签核失效。                                                      | [主线 R2.4、R10.5、R12.6](qa-evidence/usage-mainline/retest/README.md#三个优先修复的回归结果)在隔离环境通过。PM 发布副本试套补丁有 7 个文件冲突，未切换。Bot 调度另查目录插件版本。                                                                                       |

**12 月 27 日未通过的 7 项。** [主线 R8.4](qa-evidence/usage-mainline/retest/README.md#r8-创建-bots-和团队)只核对了第 2 条，缺四条标准的完整复述。[主线 R12.1](qa-evidence/usage-mainline/retest/README.md#r12-返工复验与正式审核)当时由脚本生成候选文件，真实助手部分见[次日单项复验](qa-evidence/r121/README.md)。另有[只读连接与自动化](pm-plugin-automation-plan.md#连接与提醒复核)共 5 项，R7.2 部分验证，R7.3、R7.5、R10.1、R10.2 受阻。

### 版本与复核

- **提交和工作树。** 12 月 26 日 Paseo 19 个提交至 `105d53142`，PM 1 个至 `6b8cb61e`，Bots 1 个至 `5095363`。27 日核对时三仓都还有未提交改动，Workbench 目录插件尚无首个提交。复验须记录实际构建和插件来源，单独检出提交无法还原本轮结果。
- **正在运行。** 27 日 15:38 直连本机复核，3224、3225 就绪。PM 首页 SHA-256 前缀分别为 `442c1005`、`ff785ef6`，8081 的 `/pm/` 与 3225 相同，3224 的 Agent Web 为 `2dffa808`。四个 PM 进程均使用 [`pm-opening-20261226-233956`](qa-evidence/pm-open-motion/live/release.json)。本次只核对运行来源、入口与服务状态，浏览器操作和耗时沿用对应批次的实测。
- **TASK-055 工程复核。** 27 日在 PM 当前工作树用 Node 24.21.0、pnpm 11.9.0 运行 `pnpm typecheck` 和 `node --test --test-isolation=none tests/notification-inbox-model.test.ts tests/page-visibility.test.ts`，根类型检查通过，10/10 用例通过。按[隔离构建步骤](qa-evidence/weekly-review/README.md#复现)在 `apps/web` 运行 `tsc --noEmit` 和 Vite 生产构建，均通过，有大包警告。临时产物首页 `ffacebb5` 与[复测回执](qa-evidence/usage-mainline/retest/evidence.json)中的 `web-menu` 一致。旧诊断本次未复现，PM 仍列待办。

## 12 月 27 日分工

**今天的目标**是交出可复验的发布候选、三个页面一致的交付提醒、一次可追溯的 Worker 执行和一份按四条标准核查的周报。以下按 4 个 Agent 同时工作安排。每行可单独交办，沿用原任务编号，未在 PM 派发或改状态。

**给每位 Agent 的共同要求。** 从 `dovspace-paseo` 打开[仓库分工](#去哪里改)和所负责仓库的工作约定，先看工作树与[复测记录](qa-evidence/usage-mainline/retest/README.md)。使用独立目录、测试主机、临时端口和隔离数据，保留未提交改动。只处理所领范围，共享文件先交给负责该模块的人合并。真实 PM 只按[项目范围](pm-integration.md#project-work)读取，测试写入限隔离环境。不要部署、重启共用服务、对外发送或代签。返回任务号、版本、改动文件、复现命令、实际结果、脱敏证据、未测项和阻塞条件。各自提交结果给汇总人，由一人更新本清单。

### 首批并行

| 任务                               | 范围与操作                                                                                                                                                                                                               | 交付和验收                                                                                                                                                                      |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **TASK-055 → TASK-056 · 发布候选** | 复核[055 工程结果](#版本与复核)。先在独立副本分别还原 3224、3225 和 Agent Web 基线，按[回执](qa-evidence/usage-mainline/retest/evidence.json)逐个处理 7 个冲突，保留两端布局和已有静态更新。055 确认后再验 056。         | 交三份入口摘要、冲突处置表和回退步骤。原任务打开执行后返回同一任务，改版续聊须确认，展示提示与默认提示不串任务。复测主线 R2.4、R12.6。基线不符时列差异，保留在用版本。          |
| **P0-05、06 · 交付提醒**           | 限 `PM/apps/server/agent/src/task-delivery/`，对照已有 `signals` 路由、PR 关联存储、事件与检查缓存。用隔离构建复现 [3225 交付状态请求 400](pm-plugin-automation-plan.md#连接与提醒复核)。复用现有契约，不改授权或连接。  | 用同一任务核对看板、工作台和收件箱。合法请求通过且每项任务只计一次，旧修订失效，撤权不泄露，读取失败不能显示零风险。交定向测试、请求记录和配套服务清单给发布负责人。            |
| **TASK-057 · Worker 执行**         | 只在专用测试项目配置执行器和临时执行目录。核对 `PM/apps/server/worker/`、`PM/packages/application/src/automation-studio-worker.ts` 和 Agent 的 `automation-execution/`。先运行一个无外发的只读任务，再单独测取消和重连。 | 交执行目录范围、触发与取消记录、日志和原请求回执。重连后查回同一执行，无重复运行、外发或仓库写入。没有实际执行器时保留阻塞，单列适配器结果。                                    |
| **主线 R8.4 · Bots 核查**          | 在 `Bots/` 用[周报样本](developer/usage-checklist.md#贯穿样例)先试聊，再在首条消息前关联任务。让助手复述四条标准，切换助手检查草稿和历史。重跑曾误报 3 月 2 日的团队汇总，缺年份时应先澄清。                             | 列出每条标准、原件和回答的对应关系。只包含 2 月 29 日和 3 月 1 日，清空恢复三行。复查主线 R10.5、R10.6 的暂停和手动、定时回执。交插件版本与结果，单列误报，不能据此勾选 R12.1。 |

### 有余力可并行

| 任务                      | 范围与操作                                                                                                                                                                                                   | 交付和验收                                                                                                                                           |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| **TASK-053 · 工具与权限** | 用[当前工具索引](developer/reference/pm-tools.md)的 228 项对照旧表 216 项，按名称核对增删与权限变化。分成可隔离、需执行器、需外部授权三类。只在临时项目补测。                                                | 交逐项差异表，至少各复核一个读、写操作，分别记录前置权限、原请求、业务回读与拒绝路径。区分工具注册、模型调用、执行成功，不能沿用旧的未测数。         |
| **工作台 · 交付总览性能** | 用 3224 同版副本，在 `页面/service/project-displays-model.ts` 追踪[首屏 28 次评论读取](qa-evidence/pm-open-motion/live/README.md#动效慢请求与缺口)。对比批量摘要与按需详情，保留旧版、删除、权限和游标行为。 | 同数据、同入口，桌面与 390 宽各做改前后 5 次冷开。交请求数、首次可见中位数和失败样本。确认撤权、切项目与显式旧版正确。独立提交结果，不混入首批候选。 |
| **TASK-054 · Electron**   | 用隔离主机和 Electron 实际入口，按[桌面验证指南](browser-capture-harness.md)检查同源账号、任务前进后退、关窗恢复和草稿。                                                                                     | 报系统、客户端版本、入口和每步结果。重开仍回原任务，草稿不串账号。缺桌面环境时注明，浏览器结果另列。                                                 |

### 满足条件再派

| 任务                                             | 前提与范围                                                                                                                                                 | 交付和验收                                                                                                                                   |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **主线 R7.2、R7.3、R7.5、R10.1、R10.2 · GitHub** | 先取得测试仓库与只读连接授权，单独核对 Agent 查询身份。按[连接与提醒复核](pm-plugin-automation-plan.md#连接与提醒复核)在隔离项目显式验证，再绑定手动规则。 | 逐项回报连接版本、PR、HEAD、检查与评审、试跑编号及覆盖缺口。零远端写入。没有授权时不运行，保留 1 项部分验证、4 项受阻。                      |
| **TASK-054 · A8 与开发 R9 真机**                 | 具备 iOS、Android 两台真机、测试推送及可撤销授权后，按[通知指南](notifications.md)分平台检查键盘、大字、安全区、旋转、返回和授权丢失。                     | 交前台、后台、冷启动、拒收、离线补读、双设备撤订与撤权记录。回跳只到原主机、安装和问题，答复一次后桌面可接续。逐平台标未测项。               |
| **TASK-059 · 已有任务分工**                      | PM 前置为 TASK-052、TASK-056。先匹配已有任务与会话，遇到近似任务让人选择补充、拆分或新建。限隔离项目与 Bots 派工。                                         | 对照任务、角色、修订、操作号。重连不重建任务或会话，同目录写入隔离或串行，撤权即停止。                                                       |
| **TASK-060 · 主线 R12.1 自动返工**               | PM 前置为 TASK-059、TASK-057。从同一工作卡交回首版 CSV 和补测评论，真实开发助手修复，另一助手独立运行核查。                                                | 交原卡、两次运行、命令退出码、两个版本和四条标准的证据。首版漏日可复现，复测不覆盖失败，原任务可查回。脚本代改、口头结论和人工补发指令单列。 |
| **TASK-058 · 单次交办试点**                      | PM 前置为 TASK-052、TASK-056、TASK-057。另核实项目、修订、执行目录、可写范围与预算。建议复用 059、060 的验证方法。                                         | 同一任务只交办一次，观察真实失败、自动返工、复验、证据回填。能从首页、任务和原会话追溯，保留人工退回和签核。                                 |

### GitHub 议题与任务依赖

**12 月 27 日 19:13，上海时间。** 已在 `Crsei/dovspace-paseo` 发布下列五个 Issue。逐个读回标题、正文、编号和状态，核实 [#5 的前置关系](https://github.com/Crsei/dovspace-paseo/issues/5)及四项反向关系。下列分工复用首批四项，不增加开发清单分母。各项保留负责人验收。

| 议题                                                                   | 对应分工   | 复核结果                                                                                                                                                       |
| ---------------------------------------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [#1 返回任务与签核](https://github.com/Crsei/dovspace-paseo/issues/1)  | 发布候选   | 独立和内嵌 PM 前端的隔离构建均从应用菜单返回原任务。任务变更后旧指令被拒，确认当前修订保留草稿，再次发送才执行。仅改完成状态保留审核，改验收标准后旧结论失效。 |
| [#2 交付提醒](https://github.com/Crsei/dovspace-paseo/issues/2)        | P0-05、06  | 隔离复现旧服务 400，开发版路由 200。工作台读取失败时显示重试，数据不完整时标明范围。中英文组件测试核对三个入口均指向同一任务。仍需配套服务发布。               |
| [#3 Worker 目录校验](https://github.com/Crsei/dovspace-paseo/issues/3) | TASK-057   | 修改服务间客户端后，隔离目录预检从 403 变为 200。实际 Worker 正常执行、运行中取消、响应丢失后查回三例均只派发一次。                                            |
| [#4 周报日期误报](https://github.com/Crsei/dovspace-paseo/issues/4)    | 主线 R8.4  | 结构化输入按选区核对页面与导出日期列。首版漏 3 月 1 日，排除 3 月 2 日符合约定。需要完整日期又缺少年份时先澄清。模型表述仍需与原件对照。                       |
| [#5 联调核对](https://github.com/Crsei/dovspace-paseo/issues/5)        | 依赖 #1–#4 | 隔离 PM 依次完成四个前置，后继仍为待办，没有自动派发。另设匹配事件规则后只观察到一个分析模板排队。GitHub 中四个前置仍开放。                                    |

本轮由 Codex 子智能体分别验证，未在真实 PM 项目代建任务或签核。19:22 回读 PRJ-004 仍有 28 项任务，无同名议题。当前目录映射有效，面板的五条会话均来自 PM，三条已结束、两条失败。外部 Codex 如何手动接续见[工作台指南](workbench.md#从外部-codex-接续)。提交、发布和部署各自留证。

### 人工复核与收工

- **先看 TASK-052。** 复核单人和六角色交付的测试、附件与人工协调范围，决定通过、补证或暂缓试点。TASK-051 走查概览下钻、六角色展示与返回会话。TASK-061 复核导图节点复制、中英文、空项、入边与出边及剪贴板拒绝。Agent 可准备材料，判断由审核人给出。
- **首批汇合。** 由发布负责人在隔离副本合并已核对的变更，重验受影响入口。按[主线记录](developer/usage-checklist.md#本轮记录)逐项追加证据。只复测部分时保留 57/64 的原轮次，新结果单列。单独说明可发布范围、受阻文件与回退步骤。实际切换服务另行安排。
- **后续页面工作。** [A28–A33](#p2--让深入操作有明确入口)分别覆盖规划画布、白板、设置范围、成员、宿主和复用入口。A13 长文性能、A15 无提示走查、A43 官网运营资料仍在原行跟踪，不计入今天首批。

## 各批验收记录

**同一周报 · 资料、文件与动态。** A25–A27 已完成 [10 组桌面和手机对照](qa-evidence/weekly-reading/index.html)及[跨月周报复验](qa-evidence/weekly-reading/README.md#跨月周报闭环)。搜索「结束日」找到生效决定，打开首版 CSV 回查漏掉 3 月 1 日的证据，再核对提议、采纳和评论。两份同名发布按各自版本回查。隔离 PM 审核通过后，测试成员撤权即无法访问原项目。

**同一周报 · 找项目与排期。** A20–A23 已完成 [9 组桌面和手机对照](qa-evidence/weekly-planning/index.html)及[周报复验](qa-evidence/weekly-planning/README.md#跨月周报闭环)。从同名项目中找到最早到期的一项，通过日历未排期入口回到原任务。首版 CSV 漏了 3 月 1 日，补测版通过四项审核。3224 已更新，写入与撤权只在隔离 PM 演练。

**同一周报 · 连接与账号。** A18、A19 已完成 [9 组桌面和手机对照](qa-evidence/weekly-access/index.html)及[跨月周报复验](qa-evidence/weekly-access/README.md)。服务断连和设置返回均能接续草稿。手机跳过资料，桌面明确保存一次，均未写入 AI 配置。两份 v1 分别保留首版失败和修复版通过的记录。使用隔离账号、受控授权响应和测试执行器。

**同一周报 · 首页与验收。** A1、A16、A17、A24 的[桌面与手机对照](qa-evidence/weekly-review/index.html)和[隔离操作记录](qa-evidence/weekly-review/README.md)已补齐。首页选段后确认创建，Bots 派发后从收件箱回答时区，按第 2 条标准核对两次导出，最后在故事板回查原版。两份发布都标为 v1，按发布 ID 区分。执行用测试适配器，正式审核操作使用隔离账号。

**追加 · [团队采用与服务](#团队采用与服务)（A52–A60）。** 9/9 项按[官网 P2 本地范围](qa-evidence/marketing/README.md#p2-本地验收)核对。七个专题及服务条款已接入，本地共 24 页。[桌面与手机对照](qa-evidence/marketing/p2/index.html)涵盖模板与迁移操作。真实客户、托管和商业条件仍待确认，未上线。

**追加 · [官网专题](#官网专题)（A45–A51）。** 7/7 项通过[本地 Web 验收](qa-evidence/marketing/README.md#p1-六页本地验收)。六个专题、两版周报、三篇手记和 16 页站点均有[桌面与手机对照](qa-evidence/marketing/p1/index.html)。正式审核用隔离测试账号演练，未上线。

**追加 · [官网补全](#官网补全)（A35–A44）。** 9/10 项已验证。[第三批本地复验](qa-evidence/marketing/README.md#p0-第三批本地验收)通过十页技术检查。A43 的隐私说明与入口已完成，运营主体、联系方式和托管日志信息待确认。未上线。

**追加 · [按设计哲学改造页面](#按设计哲学改造页面)（A16–A34）。** 13/19 项已验证。A34 已完成[官网第一批本地验收](qa-evidence/marketing/README.md#p0-第一批本地验收)。[逐页走查](qa-evidence/design-discovery/README.md)对照了 42 个入口、设置子页、宿主、Bots 和宣传站。已完成从一句话开始、首页任务归并和按验收标准核对原件。已验证 Agent 断连、外部授权、账号找回与引导返回。项目比较、任务视图、依赖、未排期、共享资料、文件版本和动态追溯均通过双端 Web 走查。已有验收的页面只列新发现的差距，已规划的改动在原行补充。

**追加 · [前端改造与上游同步](#前端改造与上游同步)（A1–A15）。** 12/15 项已验证。沿用[周报样本](qa-evidence/weekly-review/README.md#a1--固定样本)，任务页与 Workbench 共用待我回应、版本文件和执行筛选。见[联合复验及回退记录](qa-evidence/frontend-a1-15/follow-up/README.md)。A8 待原生键盘，A13 长文主线程降幅未达建议目标，A15 待无提示走查。3224 补丁预检未通过，未切换线上入口。

**P0 四项已在同一隔离任务演练。** [桌面与手机对照](qa-evidence/workbench-p0/index.html)和[交接记录](qa-evidence/workbench-p0/README.md)覆盖独立 PM 的四个阅读状态以及内嵌页回查。执行使用测试适配器，审核由浏览器操作测试账号。真实模型、真机和跨角色正式验收仍按后文分项跟踪。P0 发布时更新了 3224 的阅读器。

**协作 P1 已完成五项 Web 改动。** [七页前后对照](qa-evidence/workbench-p1/index.html)与[隔离验证](qa-evidence/workbench-p1/README.md)覆盖 R5–R9。R5–R8 按本批范围勾选。R9 已验证从旧通知发起补测、桌面接续和撤权，待 iOS 与 Android 真机验证。P1 当时未切换 3224 的统一工作台与交付提醒。

**反馈试点 P2 三项通过隔离验收。** [五个界面对照](qa-evidence/workbench-p2/index.html)和[验证记录](qa-evidence/workbench-p2/README.md)覆盖 R10–R12。PM 页面已按 3224 在用版本单独构建并发布，保留 3225 和 8081。R1–R12 合计 11 项已验证，R9 还缺双设备实测。

本轮把 [Linear 的产品演示](https://linear.app/releases/2026)中可借鉴的 12 项按原职责合并到下方。R1–R4 细化[交互交付计划](workbench-experience.md)的 P0，R5–R9 沿用原协作与阅读任务，R10–R12 复用[插件计划](pm-plugin-automation-plan.md)。每项只在所属行更新一次。旧版 [Bots 返工](qa-evidence/bots-collaboration/watch-rework.png)、[收件箱](qa-evidence/pm-integrations/delivery-inbox-mobile.png)和[工作台](qa-evidence/workbench-inset/phone.webp)使用不同任务，不能合算为 R4。

| 范围             | 已有依据                                                                                                                                                                                       | 下一步                                                                                                                                       |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 页面与性能       | [三个设计样板](qa-evidence/projects/index.html)、[P1](qa-evidence/p1-daily/index.html)、[P2](qa-evidence/p2-pages/index.html) 逐页对照和[性能复测](qa-evidence/p1-daily/performance/README.md) | 分开追踪冷开流程搜索延迟，补测原生设备和桌面客户端                                                                                           |
| 工作台与故事板   | [放映入口](../packages/app/src/features/pm-container/presentation/catalog.ts)已区分工作台与故事，支持指定版本的变更链接                                                                        | 从旧版进入放映，退出后核对原版本、章节与滚动位置                                                                                             |
| Bots 与提醒      | [隔离主机记录](bots-collaboration.md#第二批验证与交付边界)覆盖同一模型的不同助手返工，推送只记录了请求                                                                                         | 补测不同模型自主返工，在两台设备实测冷启动回跳和撤订                                                                                         |
| PM 与插件        | [页面表](../packages/pm-integration/src/pages.ts)的 42 个 ID 均列在下方。内置 PM 插件编译和 [Intelligent UI 快照比对](plugins.md#built-in-plugins)通过                                         | 在隔离主机检查 RPC 和安装恢复。按[页面验证说明](pm-integration.md#verification)复验看板、两级交付提醒和集成目录                              |
| 产品规划与宣传站 | [本地 24 页](qa-evidence/marketing/README.md#p2-本地验收)已核对，未部署。对照[原六页](qa-evidence/marketing/README.md#官网与本地版本对照)                                                      | 按[官网计划](dovspace-website-plan.md)核实 A43 运营资料，按[企业试点计划](pm-experience-roadmap.md#商业计划书讨论与开发顺序)复验真实模型交接 |

**契约复现。** [PM main 的交付版本](https://github.com/Crsei/project-management-agent-v4/commit/2cf9266212d04d3f7c88c70a83615290e2371c7c) 已包含 Bots 房间身份接口。[上次干净检出](pm-integration-clone.json)记录该版本。[当前宿主基线](pm-integration-baseline.json)已同步到 PM 本地契约提交 `6b8cb61e`，新增可选任务状态和评论更新时间，仍为 209 个操作、193 条路径。该提交尚未推送。同步和检查均会拒绝与 PM 提交不同的 OpenAPI 或包版本。见[复现步骤](pm-integration.md#refresh-the-contract)与[路由探测结果](qa-evidence/projects/README.md#契约核对)。

## 建议顺序

下列优先级和性能目标用于排期。实测结果随对应任务记录。

| 批次              | 可以并行做什么                                                                             | 进入下一批的条件                                                                     |
| ----------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| P0 · 确定基线     | 在隔离主机核对插件；对照 API、CLI、Skill 的现有能力                                        | 样板可评审，性能可复测，测试账号能打开目标项目并找到正确的执行主机                   |
| P1 · 跑通一次交付 | 逐页改首页、项目、任务；并行完善工作台、故事板和对话提醒；先补阻塞这些流程的接口           | 上述跨月周报用例走完，包括一次失败、返工、补验和人工审核                             |
| P2 · 覆盖其余入口 | 改版其余页面，验证客户端安装和跨端恢复，按[官网计划](dovspace-website-plan.md)核实发布条件 | 每页有结果；未发布能力不作为已上线功能宣传。宣传站布局可提前做，截图等界面稳定后再换 |

## 去哪里改

下文路径以本仓库根目录为起点，跨仓库用以下前缀。PM 保存项目、任务版本、权限和审核结果；Paseo 管理主机与执行会话。不要在宿主再写一套 PM 页面。详见 [PM 集成](pm-integration.md)。

| 前缀         | 实际目录                          | 负责内容                                               |
| ------------ | --------------------------------- | ------------------------------------------------------ |
| `App/`       | `packages/app/src/`               | Paseo 界面、嵌入容器、会话、设备通知                   |
| `PM/`        | `../project-management-agent-v4/` | 项目服务、客户端、Skill、CLI、宣传站                   |
| `Web/`       | `PM/apps/web/src/`                | PM Web 路由、主题、共享控件和视图                      |
| `页面/`      | `Web/features/pm/`                | 下面各业务页面的实现                                   |
| `Workbench/` | `../dovspace-workbench/`          | 目录插件：导航、任务交接和证据回传，不是项目工作台网页 |
| `Bots/`      | `../dovspace-bots/`               | 助手、群聊、派发和风险提醒                             |
| `IUI/`       | `../dovspace-intelligent-ui/`     | 交互展示插件和随包 Skill 的源文件                      |

## 新设计语言与逐页改版

已有[设计规范](design.md)和[主题对齐记录](refactors/pm-style-alignment.md)。本轮先用三个真实页面确定新规则，再推广。以 [PM 页面标识](../packages/pm-integration/src/pages.ts) 对照 `Web/routes.tsx`；`/lab/pm` 是演示路由，不能替代生产页。下文同一组件承载的入口合并开发，逐个打开验收。

### P0 · 共用样板

**2026-12-26 · 第五阶段操作入口。** 任务列表区分交付读取、会话重连和待审阅变更恢复。工作台保留成果版本，Agent 区分草稿、评论与发送，嵌入设置保留宿主事件。已核对 28 个页面和条件状态，含 56 组双端前后对比。验收问题接续仅在源码组件中验证。见[操作入口与错误恢复](qa-evidence/pm-actions-five/README.md)和[对比册](qa-evidence/pm-actions-five/index.html)。

**2026-12-26 · 第四阶段业务页面。** 首页、项目概览、路线图、产品画布、工作区引导与恢复邮箱验证已统一导航入口，走查了草稿、节点与排期筛选的恢复。见[桌面与手机对比](qa-evidence/pm-navigation-four/index.html)和[交互、版本与验证范围](qa-evidence/pm-navigation-four/README.md)。

**2026-12-27 · 设置页纵向排列。** Paseo 内嵌设置同类内容上下排列，独立 PM 的管理编辑器、团队设置和项目设置弹窗保留旧链接定位。插件的多组设置在同一页显示。见[桌面与手机对比](qa-evidence/settings-stack/index.html)和[检查范围](qa-evidence/settings-stack/README.md)。

**2026-12-26 · 第三阶段设置页。** 剩余 18 页的短导航已改用公共导航行和操作按钮，保留页内目录、姓名和网址。见[桌面与手机对比](qa-evidence/pm-settings-three/index.html)、[62 页复扫](qa-evidence/pm-settings-three/settings.csv)与[验证范围](qa-evidence/pm-settings-three/README.md)。

**2026-12-26 · 第二阶段设置页。** 已关联账号、已授权应用、GitHub、AI 与 Agent、自动化等 15 页复用分组导航。见[逐页桌面与手机对比](qa-evidence/pm-settings-wave/index.html)及[交互、版本与验证范围](qa-evidence/pm-settings-wave/README.md)。

**2026-12-26 · 操作入口样板。** 通知概览、安全与访问、任务详情已改用分组导航和标准操作按钮。见[桌面与手机对比](qa-evidence/pm-action-samples/index.html)及[交互、发布版本与未测范围](qa-evidence/pm-action-samples/README.md)。其余页面仍需逐项验证。

**2026-12-25 · 项目与状态组件。** [项目页、任务、会话、工作台与宣传站对照](qa-evidence/quiet-projects/index.html)按[设计原则](design.md#13-status-badges)复验。卡片默认隐藏编号，用「显示」开关字段、调整顺序或切换彩色标签。项目阶段和任务进度分别维护。[隔离操作与限制](qa-evidence/quiet-projects/README.md)包含更新、刷新、恢复规划中及 3/3 的回读。已同步宿主浅色主题。插件、真机和其余共享组件仍需单独验收。

- [x] **确定三个样板。** 对照 [Projects、Workbench、Storyboard 的桌面和手机截图](qa-evidence/projects/index.html)。[评审规则](qa-evidence/projects/README.md#评审规则)覆盖操作层级、行高与留白、状态、侧栏和返回。Projects 与 Storyboard 使用 PM `2cf92662` 的 Chrome 构建，Workbench 沿用 12 月 24 日的 Web 样板。
- [ ] **先改共享组件。** 从 `Web/styles/theme.css`、`Web/features/workspace/preferences.css` 到 `Web/components/ui/`、`Web/components/blocks/`，用 `页面/service/settings/settings-design-system.tsx` 对照控件的默认、焦点、选中、禁用和错误状态。正文与工具栏分层，不靠颜色独自表示状态。用同一工具栏检查常驻主动作、选中后操作与更多菜单，键盘和触屏都能找到，收起后焦点回到触发处。
- [ ] **同步宿主和插件。** 用 `scripts/pm/sync-theme-tokens.mjs` 同步默认色板；核对 `App/styles/theme.ts`、`App/components/ui/`、`App/features/pm-container/index.web.tsx`、`Workbench/client/theme.ts`、`Bots/client/ui.tsx`。切主题时内嵌页不闪白、没有第二套选择器；不覆盖用户在独立 PM 保存的偏好。

### P0 · 工作台内嵌式主面板

按 [工作台](workbench.md) 的操作路径验收。桌面把导航放在外壳上，任务或故事目录和当前正文放在同一张连续面板里。查找方式只是目录的选择，不替用户换掉正在看的内容。

- [x] **外壳与工作区。** `页面/service/service-project-layout.tsx` 统一承载交付、故事、会话和验收。浅色外壳 `#EFEFEF`，工作区 `#F9F9F9`，上、右、下各留 8 px，左侧沿导航留白，外圆角 12 px。内部不分卡，关掉阴影仍能辨认整块面板。深色及自定义主题沿用自己的色板。
- [x] **列表与详情。** `页面/workbench/UnifiedWorkbench.tsx` 中两栏标题同为 52 px，目录、正文独立滚动。用 100 条任务、长文件名、长文和宽差异检查；横滚限制在内容块内。切换查找方式、收起目录、展开验收和切换会话时外框不动。
- [x] **窄屏与键盘。** 深链先显示正文，返回列表恢复滚动和焦点；选中、悬停与键盘焦点可区分。菜单、筛选器和目录抽屉不被裁切；支持拖动和方向键调宽。

**浏览器对照（左改前，右改后）。** 同一隔离项目、100% 缩放，桌面 1440 × 900，窄屏 390 × 844：[任务列表](qa-evidence/workbench-inset/queue.webp) · [长文详情](qa-evidence/workbench-inset/desktop.webp) · [手机](qa-evidence/workbench-inset/phone.webp) · [空态](qa-evidence/workbench-inset/empty.webp) · [故事](qa-evidence/workbench-inset/story.webp) · [核对标准](qa-evidence/workbench-inset/criteria.webp) · [会话一](qa-evidence/workbench-inset/session-a.webp) · [会话二](qa-evidence/workbench-inset/session-b.webp)。改前两条会话分别从深链进入，改后在同一面板直接切换。另见 [Paseo 内嵌页](qa-evidence/workbench-inset/host.webp)、[宽差异](qa-evidence/workbench-inset/long.webp)、[收起目录](qa-evidence/workbench-inset/collapsed.webp)与[深色模式](qa-evidence/workbench-inset/dark-story.webp)。这些证据不包含原生端、第三方主题或真实模型执行。

### P1 · 每天使用的页面

**2026-12-25 · Web 验收。** [逐页图册](qa-evidence/p1-daily/index.html)收录 62 张改前与改后对照图，桌面 1440 × 900，手机视口 390 × 844。[逐项操作、版本和异常场景](qa-evidence/p1-daily/README.md)覆盖导航和 14 个 PM 入口，含英文深色截图。Linux Chrome 使用隔离项目，未测 Electron、原生真机、真实模型及外部代码托管服务。

- [x] **导航与标签。** `页面/pm-shell.tsx`、`Workbench/client/rail.tsx`、`App/features/pm-container/page-bar.tsx`：统一侧栏、项目切换、角标和返回位置；窄屏改抽屉，关闭标签不结束会话。
- [x] **工作区首页 `workspace-home`。** `页面/service/service-workspace-home.tsx`：首屏优先给出待处理事项、继续会话和项目进度，未绑定与离线分别提供下一步。
- [x] **仪表盘 `workspace-dashboard`。** `页面/service/pm-pages.tsx`：按同一统计口径跳转到对应任务；来源不全时不显示为零。
- [x] **项目列表 `projects`。** `页面/service/service-project-list.tsx`、`Web/views/pm/project-collection.tsx`：统一搜索、筛选、排序、收藏、归档和新建入口；同时按下方性能目标验收。见[性能对照与复测](qa-evidence/p1-daily/performance/README.md)。
- [x] **项目入口 `project` 与概览 `project-overview`。** `页面/service/service-project-layout.tsx`、`页面/service/service-project-pages.tsx`：收拢重复标题，突出目标、风险和里程碑；从风险进入任务后能原路返回。
- [x] **我的任务 `workspace-issues`。** `页面/markdown/TaskPersonalList.tsx`：跨项目时保留项目归属、负责人和截止时间，能从待办定位原任务。
- [x] **项目任务 `project-issues`。** `页面/markdown/page.tsx`：逐一核对列表、表格、树、日历、时间线和依赖视图；切换不丢选中项及筛选条件。
- [x] **看板 `project-board`。** `页面/markdown/ProjectTaskBoard.tsx`、`页面/markdown/TaskBoardCard.tsx`：区分任务与执行状态，PR、CI 和待答入口不触发拖动；手机首屏能看到完整任务卡。
- [x] **新建 `workspace-issue-new`、`project-issue-new`。** `页面/markdown/page.tsx`：分别核对项目预选、必填提示、草稿恢复与重复提交保护。
- [x] **详情 `workspace-entity`、`project-entity`。** `页面/markdown/TaskDetailSurface.tsx`、`页面/markdown/TaskSessionWorkbench.tsx`：标准、交付、证据逐项对应，手机按阅读顺序展示；从抽屉和独立页返回都恢复原列表。
- [x] **文档 `workspace-documents`。** `页面/service/pm-pages.tsx`、`页面/markdown/page.tsx`：搜索、编辑、历史与未保存提示一致，保留项目筛选。
- [x] **知识库 `project-documents`。** `页面/knowledge/Library.tsx`、`页面/knowledge/SessionShelf.tsx`：区分项目文档、共享纪要和待审建议；能从纪要进入对应故事。

工作台、成果库、故事板、对话和收件箱的页面任务与功能验收合列在下方各专项，避免同一项勾两次。

### P2 · 其余页面

**2026-12-25 · Web 验收。** [逐页对照图册](qa-evidence/p2-pages/index.html)含 212 张改前与改后对照图，覆盖 17 个 PM 入口、设置目录和宿主。桌面 1440 × 900，手机视口 390 × 844。见[逐项操作、版本与未测范围](qa-evidence/p2-pages/README.md)。邀请和账号恢复使用隔离响应，未发送真实邮件。未测原生真机、Electron 及真实模型。

- [x] **首页与引导 `home`、`workspace-onboarding`。** `页面/service/pm-first-use-page.tsx`、`页面/service/pm-onboarding.tsx`：首次配置、已有账号登录和继续上次工作分别可达。
- [x] **注册与邀请 `register`、`invitation-accept`。** `页面/service/pm-register-page.tsx`、`页面/service/pm-invitation-accept.tsx`：核对过期邀请、错误账号及成功后的工作区。
- [x] **账号安全 `account-security`、`account-recovery`、`account-verify-recovery-email`。** `页面/service/account-recovery-pages.tsx`：逐页核对验证中、成功、链接失效与重新发起。
- [x] **保存视图 `workspace-views`。** `页面/service/pm-pages.tsx`：统一查询条件、保存和新建项目表单；再次打开还原范围。
- [x] **成员与团队 `workspace-members`。** `页面/service/service-people.tsx`：邀请、角色、项目授权与只读态清楚区分。
- [x] **白板 `workspace-whiteboard`。** `页面/service/pm-whiteboard-page.tsx`：窄屏工具栏不挡画布，说明个人内容的保存范围。
- [x] **路线图 `project-roadmap`。** `页面/product-roadmap/ProductRoadmapPage.tsx`：阶段、里程碑、任务及未排期项可追溯。
- [x] **路线图画布 `project-roadmap-canvas`。** `页面/product-roadmap/ProductCanvasPage.tsx`：缩放、选中和详情返回不丢上下文，明确草稿和已应用方案。
- [x] **文件 `project-files`、活动 `project-activity`、事件 `project-events`。** `页面/service/service-project-pages.tsx`、`页面/service/service-events.tsx`：分别验收文件版本、历史定位和实时断线恢复。
- [x] **工作区设置 `workspace-settings`、`workspace-settings-page`。** 按 `页面/service/settings/settings-catalog.ts` 逐个核对可见子页，用 `页面/service/settings/settings-layout.tsx` 统一标题、保存反馈、离开提示及只读态。项目集成见插件专项。
- [x] **宿主页面。** 从 `App/screens/` 依次核对打开项目、新建工作区、会话历史、工作区、计划任务、主机项目和设置；终端、文件、差异面板使用同一套导航和操作按钮，不改变编辑区快捷键。

**2026-12-26 · 设置与管理员复验。** [26 组修改前后截图](qa-evidence/settings-admin/index.html)和[逐项操作与部署范围](qa-evidence/settings-admin/README.md)覆盖脚本保存、项目设置、搜索、单人工作区、多人授权和管理员标识。所有成员授权变更都在隔离工作区执行。后续已将 6 类修复部署到独立 PM 与 Paseo 内嵌入口。见[正式复验和 19 页选项清单](qa-evidence/settings-rollout/README.md)及[修改前后图册](qa-evidence/settings-rollout/index.html)。其余 103 个原草案字段的生效范围、外部依赖、部署和验证记录见[逐项复核](qa-evidence/settings-103/README.md)与[筛选表](qa-evidence/settings-103/index.html)。后续 9 项内部缺口和 34 项部分实现的范围与验证见[43 项复验](qa-evidence/settings-43/README.md)。外部服务和混合依赖的最后 34 项见[逐项接入与部署复验](qa-evidence/settings-34/README.md)和[所需资料](qa-evidence/settings-34/setup.md)。

## 按设计哲学改造页面

按[极低的使用门槛、极高的能力上限、渐进式的能力发现](dovspace-design-principles.md)走查。先看[当前界面、操作与证据范围](qa-evidence/design-discovery/README.md)。图册中的四区导航和版式是候选方案。先利用已有入口解决实际问题，保留旧地址、个人偏好、专业工具与权限检查。

**A1 → A16、A17 → A24 已通过本轮 Web 走查。** 用[原图](qa-evidence/weekly-review/index.html)比较改前和改后。A18、A19 已完成[连接、账号与引导走查](qa-evidence/weekly-access/README.md)。A20–A23 已完成[项目、看板与日程走查](qa-evidence/weekly-planning/README.md)。A8 仍待原生键盘验证。A25–A27 已完成[从资料回查任务和交付的走查](qa-evidence/weekly-reading/README.md)。其余按使用场景分批验证。各项均沿用[完成条件](#完成条件)。

### P0 · 先能开始，知道谁在等我

承接[首页与任务详情计划](pm-experience-roadmap.md#第二阶段优化核心页面)。沿用已有草稿、会话与收件箱，用户可以在得到答案后直接离开。

- [x] **A16 · 从一个问题到任务草稿。** 首页通过 `页面/service/service-workspace-home.tsx` 和 `home-question.tsx` 提供输入框，展示已选项目和本次用途。未选项目或主机离线时保留文字，能先写草稿。「继续上次工作」和待答事项保持首屏可达。输入「跨月周报为什么少一天」，先问或仅保存。选择「整理为任务」才带入选定片段，复用 `页面/markdown/TaskCreationSurface.tsx` 核对项目、标题、标准和共享范围。工作区与项目入口各测一次，取消不建单，确认只建一项，不自动派工。 [Web 验证 · 离线、选段与创建](qa-evidence/weekly-review/README.md#a16--先保存问题再决定是否共享)。
- [x] **A17 · 首页按待处理任务归并。** `页面/service/workspace-home-today.ts` 按任务归并请求，`workspace-home-focus.tsx` 分开显示待办和继续会话。按 R5 的任务范围保留各自的原请求标识，对同一工作区、项目、任务下本人要处理的请求给一行，突出原因和「另有几项」。区分任务数、请求数和运行数。用待答、他人审批、失败及未绑定会话验证，答复只回原请求，失败仍在，他人审批不计为本人待办，独立对话可继续。首页到仪表盘明确「我的」与「全部授权项目」的区别，按相同范围下钻核对数字。 [Web 验证 · 多来源与待办计数](qa-evidence/weekly-review/README.md#a17--一项任务各自回到原请求)。
- [x] **A18 · Agent 连接失败时给正确下一步。** `PM/apps/agent-web/src/features/agent/src/access-gate.tsx` 区分服务不可达、主机未开放、需要令牌和凭据被拒。503 时提供重连与返回，恢复后保留 `Web/routes.tsx` 旧入口指定的工作区。PM 登录不授予主机访问权限。`mcp/connect-agent.tsx` 提示失效请求回客户端重发，网络失败只重查原请求，提交前显示客户端、目标和范围，允许拒绝。提交结果未知时不重放。[Web 验证 · 断连、重查与拒绝](qa-evidence/weekly-access/README.md#a18--连接与授权)。
- [x] **A19 · 账号与引导按当前条件给出口。** `页面/service/account-recovery-pages.tsx` 在输入前先核对邮件找回状态，区分未开放、检查失败和链接不完整。注册、邀请、验证后只回当前账号仍获授权的工作区，账号不符时不接受邀请。`pm-onboarding.tsx` 区分保存资料、仅查看与跳过。允许稍后设置 AI，返回原页保留 A16 草稿。使用隔离响应，证据不含令牌。[Web 验证 · 账号、资料回执与草稿恢复](qa-evidence/weekly-access/README.md#a19--账号与引导)。

### P1 · 找到项目、任务和判断依据

- [x] **A20 · 在项目列表直接比较。** `页面/service/service-project-list.tsx` 常显排序和方向，点「按截止日期」从最早开始，反向仍把无日期项目放在末尾。卡片显示编号和完成数。全局搜索、侧栏定位和列表筛选分开。两端在六个项目中找到最早到期的同名项目，返回保留搜索、顺序和视图，核对收藏、归档与恢复。108 项目下，内嵌列表搜索 P95 从 90 增至 98 毫秒，四组均在[目标](#projects-性能)内。[Web 验证 · 项目与搜索](qa-evidence/weekly-planning/README.md#a20--按截止日期比较)。
- [x] **A21 · 分开项目去向与任务视图。** `页面/service/service-project-layout.tsx` 保留桌面项目直达入口，手机分组显示项目页面与七种任务视图。可在当前标签页为该项目固定一种视图。列表、看板、日历切换保留筛选。用旧链接核对树、关系图、故事与成果的目标，另查 `Workbench/client/rail.tsx` 使用的四个项目入口。[Web 验证 · 导航与固定](qa-evidence/weekly-planning/README.md#a21--项目去向与任务视图)。
- [x] **A22 · 让视图先说清内容。** `页面/markdown/CollectionGuide.tsx`、`页面/service/project-experience.tsx` 和 `PM/packages/pm-views` 在自动模式说明对象、范围、前置依赖和下一步。专业模式可复制编号、原始状态和完整修订。用同名对象、自定义状态和无依赖任务核对个人任务、保存视图、表格、树及关系图。切换语言和讲解模式保留查询、选择与修订。[Web 验证 · 自动与专业模式](qa-evidence/weekly-planning/README.md#a22--读懂对象与核对修订)。
- [x] **A23 · 空日历能找到未排期任务。** 日历与时间线共用 `页面/components/schedule-overview.tsx`，分别列出未排期、范围外和已过滤数量，读取不全时单独提示。两端从空月展开三项未排期任务，定位跨月任务并从详情返回原月份与筛选。手机七列可见，选中周六未改写日期。[Web 验证 · 空日历与跨月定位](qa-evidence/weekly-planning/README.md#a23--从空日历返回任务)。
- [x] **A24 · 从验收标准直接看到本版缺口。** 在 `页面/markdown/TaskDetailSurface.tsx`、`TaskReviewDesk.tsx` 复用 `TaskEvidenceSummary.tsx`，把核对原件放在有冲突的标准旁，显示「第 2 条 · CSV 与页面不一致」。沿用 R1–R3 打开指定发布的原文件、对比与补测草稿。分别从工作区和项目详情进入，验证两份同名 v1 不串版。未读取、未关联和冲突分开，返回保留标准和草稿，评论与正式签核分开。 [Web 验证 · 两份 v1 与补测](qa-evidence/weekly-review/README.md#a24--核对原件与补测)。

- [x] **A25 · 先找资料，再决定如何使用。** `页面/markdown/DocumentCollection.tsx` 先列检索和最近内容，外部目录从「文档来源设置」进入。用「结束日」在文档正文和 `页面/knowledge/Library.tsx` 查到文档、决定和共享纪要，同行区分来源、草稿、生效与必读。经 `SessionShelf.tsx` 进故事再返回保留查询。未共享会话不参与搜索，查看不向 Agent 发送内容。[Web 验证 · 查找与阅读](qa-evidence/weekly-reading/README.md#a25--从结束日找到共享资料)。
- [x] **A26 · 从文件找到它属于哪次交付。** `页面/service/project-files/index.tsx` 在卡片和列表各显示一次文件名与上传人。用明确引用的文件版本匹配交付，`FilePreviewDialog.tsx` 可回查对应任务与证据。测试两份同名 CSV 和一个未发布版本，返回仍为原版。失效链接、无引用或读取失败时说明能核对的范围，不自动切换文件。[Web 验证 · 两次发布与历史版本](qa-evidence/weekly-reading/README.md#a26--从历史文件回查交付)。
- [x] **A27 · 动态先讲清改动。** `页面/service/project-audit.tsx` 和 `service-workspace-activity.tsx` 共用 `activity-action-labels.ts`。提议、采纳和评论先显示动作与有权读取的对象，展开核对原事件、精确时间及命令编号。未知事件保留原值，采纳方案与正式验收分别记录。键盘返回原行，读取失败时不显示不可核实的标题。[Web 验证 · 采纳与原始命令](qa-evidence/weekly-reading/README.md#a27--核对提议和采纳)。

### P2 · 让深入操作有明确入口

- [ ] **A28 · 规划与构建分步出现。** `页面/product-roadmap/ProductRoadmapPage.tsx` 与 `ProductCanvasPage.tsx` 在空画布也列出生成、构建、进度和验收工具。空白时先写需求或打开示例，有节点后再整理布局、关联任务。恢复已有构建和查看诊断始终可达。用空白、未保存、已发布、构建状态未知四种状态往返，保留选中节点和缩放。状态未知只查原记录，不重复构建。
- [ ] **A29 · 个人白板先能写一张便签。** `页面/service/pm-whiteboard-page.tsx` 同时提供工具条、添加按钮和空白页操作。保留首张便签的直接入口，选择对象后再显示相应编辑工具。导入、导出与清空归到具名菜单，本地保存范围和失败始终可见。390 宽添加、移动、撤销、刷新并导出一张便签，键盘能完成同一路径，不写入项目或启动 Agent。
- [ ] **A30 · 在设置入口就知道改动影响谁。** 沿用 `页面/service/settings/settings-catalog.ts` 与 `settings-layout.tsx` 的搜索、分组和直达链接。用 `settings-kit.tsx` 区分个人偏好、浏览器本地、团队草案和已生效配置。搜「自动化」「AI」「通知」，在改动前能说出作用范围。默认展开当前可做的操作，部署草案按需查看。导出草案后没有生效或运行成功提示。以[设置页样板](qa-evidence/pm-settings-wave/README.md)复测只读、取消和离开提示。
- [ ] **A31 · 按加入方式组织成员操作。** `页面/service/service-people.tsx`、`pm-members.tsx` 首屏同时出现目录、权限、授权、历史和邀请。在「添加成员」下区分已有账号授权与邮件邀请，说明当前哪条路可用，保留邀请记录。用 `member-invitation-form.tsx`、`member-access-fields.tsx` 核对关闭邮件、部分项目可授权、只读三种情形。确认前列出接收人、角色、项目与团队，加入团队不隐含新项目权限。
- [ ] **A32 · 让宿主的新建与接续说明对象。** 在 `App/screens/open-project-screen.tsx`、`new-workspace-screen.tsx`、`sessions-screen.tsx` 与 `projects-screen.tsx` 区分主机目录、执行工作区和 PM 项目。新建先给目标与实际执行位置，工作树和多会话按需选，模型、权限和写入范围在执行前可核实。用两个主机的同名目录和一个同名 PM 项目，分别从历史与项目返回，保持原会话和草稿。终端、文件、差异快捷键沿用 A2、A7。
- [ ] **A33 · 从重复工作发现复用方式。** 现有 Skill、宿主计划任务和项目自动化入口分散。在 `App/screens/schedules-screen.tsx`、`页面/service/settings/settings-agent-features.tsx` 和项目集成目录说明各自能复用什么、由谁运行。从已核对的周报步骤主动选「复用」，按实际可用能力引导到说明、定时执行草稿或 R11 规则观察，保留来源和返回位置。无连接可看前提，关闭不安装、不启用、不派发。试跑与运行分别验收，沿用[自动化计划](pm-plugin-automation-plan.md)。
- [x] **A34 · 宣传站按来意缩短路径。** 配合[官网补全](#官网补全)，在 `PM/apps/marketing/src/components/ProductHero.astro` 与 `src/pages/get-started.astro` 保留全站团队评估入口。首屏主按钮看任务示例，次按钮开始本机评估。给已有账号和首次自托管用户直达对应步骤的文字链接。用 390 宽及无脚本模式从首页找登录、安装和返工示例，回退到原段落。桌面与下载页共用发行状态，费用与安全页保留限制说明，未发布安装包和未开放套餐不提供交易入口。仅本地验收。

**每项怎么判断有改善。** 首次使用只给目标，例如「找到最早到期的项目并说出完成量」。记下能否无提示完成、首次正确操作和耗时。第二次从另一入口重做，记录切页、重输和丢失的位置。对同一任务比较改前改后，等待网络单列。找不到高频入口就恢复名称或直达方式。误发、错版、越权、丢稿或重复执行时回退该项界面，保留原始记录。未实际观察用户的项目只记操作路径，不填可发现率。

## 前端改造与上游同步

用跨月周报任务走一遍「搜到任务 → 回答时区问题 → 看失败步骤 → 对照两版文件 → 回到原卡片」。借鉴 Better Paseo 的阅读与操作方式，沿用 Dovspace 的[设计规范](design.md)和[仓库分工](#去哪里改)。PM 按工作项和修订管理交付，Paseo 按主机和 Agent 管理执行。同一任务可有多次执行，已读、会话结束、任务完成和人工验收分别记录。

**实施边界。** PM 页面负责工作项与交付，宿主接入集中在 `App/features/pm-container/`，已有插件继续负责各自的交互。通用聊天沿用 Paseo 的渲染与滚动逻辑。不另建任务看板、全局聊天插件、第三份任务关联表或 PM 专用的 Agent 协议字段。下文 `容器/` 指 `App/features/pm-container/`，`任务/` 指 `页面/markdown/`。

| 批次         | 开始条件                                       | 本批交付                                                 |
| ------------ | ---------------------------------------------- | -------------------------------------------------------- |
| P0 · A1–A4   | 先做 A1，再并行核对导航、会话和消息            | 有可复测样本，能区分宿主调用、PM 授权与插件渲染          |
| P1 · A5–A8   | A1 后可改卡片与搜索，接入会话前核对 A2–A4      | 从唯一命中打开证据、完成答题，返回仍定位原卡片           |
| P1 · A9–A11  | A4 后可改聊天，A5、A9 后核对预览               | 三档展示均可定位失败、查看差异，预览与实际显示一致       |
| P2 · A12–A15 | A1 采基线，随各批执行 A14 预演，功能就绪后复测 | 提供性能与冲突增量、跨页复验和回退记录。完整升级单独排期 |

### 对照依据

- **交互。** [原任务面板对照](better-paseo-tasks-vs-pm.md)记录 `cf97c28f`。本次用相同模拟数据对照 Better Paseo `71ec7d30`。390 × 844 下，进度并入题签后首个选项上移 63 px。任务消息可就地预览 Markdown，Esc 回到原消息。1440 × 930 下，左右栏同时展开时唯一搜索结果曾完全移出视区，折叠空列后才可见。前两项是参考，后一项用作回归用例。以上为参考产品的 Chrome 观察。Dovspace 实测另见[改前改后对照](qa-evidence/frontend-a1-15/README.md#e4--看板与答题)。
- **同步。** 2026-12-26 以 Dovspace `e878fcc22` 和共同祖先 `307f65d8f` 做两次独立预演。只计已提交文件，含测试、翻译、资源和锁文件，不含相邻仓库。每个冲突路径只计一次。

| 上游目标                                                                                       | 双方均变动的路径 | 冲突路径 | 其中 `App/` | 其中 `App/plugins/` |
| ---------------------------------------------------------------------------------------------- | ---------------: | -------: | ----------: | ------------------: |
| [v0.22.0](https://github.com/getpaseo/paseo/commit/5ffb1e5ae6d5e5b337c86626a19061c5272d6a53)   |              195 |      123 |          88 |                  11 |
| [main 快照](https://github.com/getpaseo/paseo/commit/06f2611ec0455e7863cbbedb3f0264c2f497c5d6) |              207 |      147 |          97 |                  13 |

两次预演中，容器新增的 39 个文件都没有文本冲突。但容器非测试代码通过 `@/` 直接引用的 65 个外部模块里，13 个对应文件有冲突，另有 3 个路径已被上游删除。先处理 A2、A3 的依赖，再判断能否升级。预演未解决冲突或验证合并后的构建。

### P0 · 固定样本，收拢宿主依赖

- [x] **A1 · 固定改前样本。** 沿用[跨月周报隔离数据](qa-evidence/workbench-p0/README.md)和[协作复验](qa-evidence/workbench-p1/README.md)。同一任务保留开发、核查两个角色，三道待答题，一次失败、一次重试及两份发布。另备仅末列命中、长标题、多标签、离线、撤权样本。分别在独立 PM、内嵌 PM 和宿主聊天记录可操作步骤、滚动位置、焦点、请求数及 A12、A13 的改前指标。记录各仓版本与未提交差异，确保另一人可复测。另记录首次进入、带草稿回访、从指定版本深链进入三种起点，记下用户第一次正确操作前看到的选择和求助次数。 [Web 验证 · 改前基线与测量范围](qa-evidence/weekly-review/README.md#a1--固定样本)。
- [x] **A2 · 导航、焦点与快捷键。** 将 `容器/agent-context.tsx` 对 `@/plugins/focused-agent`、`容器/page-bar.tsx` 对 `@/hooks/use-keyboard-action-handler` 和 `@/hooks/use-shortcut-keys` 的依赖集中到容器内的宿主接入文件。侧栏、设置和插件页面只接收入口与动作，项目标签、排序及返回状态留在容器。逐个移出 `App/components/left-sidebar.tsx`、`App/screens/settings-screen.tsx`、`App/plugins/surface-screen.tsx` 中可独立的业务判断。双窗格切焦点后快捷键只作用于当前窗格，关闭后台标签不跳页、不结束会话，输入框保留原快捷键。 [分屏、键盘和后台页签](qa-evidence/frontend-a1-15/follow-up/README.md#主机与权限)。
- [x] **A3 · 会话与任务关联。** 沿用 `容器/execution-source.ts`、`execution-host.web.tsx` 和 `project-agent-conversation.tsx`，把读取主机、订阅会话、打开原对话集中在现有接入处。核对 `Workbench/server/ledger.ts` 与 `PM/apps/server/agent/src/collaboration/paseo-task-store.ts` 的来源和权限。固定主机与开发目录后，同任务同修订同角色复用会话，不同角色可并存，换修订不挪用旧证据。切主机、断线、撤权及迟到响应均不得串会话或显示旧正文。升级时用新建草稿、继续对话、产品变更专用回复三例评估上游 `AgentChat` 能覆盖的范围。 [主机切换、撤权与迟到响应](qa-evidence/frontend-a1-15/follow-up/README.md#主机与权限)。
- [x] **A4 · 消息由谁渲染。** [宿主转换器](../packages/app/src/plugins/timeline/model.ts)按首个返回结果处理。默认插件 ID 下的函数级对照发现，Better Paseo 会先接管 `dovspace-ui`、`orca-ui`、`intelligent-ui`，但会让出 `ui`。保留 `IUI/plugins/paseo/` 的专用渲染器，普通回复走宿主 Markdown，产品变更只在对应会话使用 `AssistantPresentation`。在 `App/plugins/timeline/` 和 `容器/project-replies.test.ts` 补流式、完成、历史回放、混排和插件停用用例。卡片只出现一次，未闭合内容不可执行，停用后原文可读，复制和回放不改原消息。不要依赖插件改名或调整加载顺序。 [混排、回放与停用](qa-evidence/frontend-a1-15/README.md#e3--消息与阅读)。

### P1 · 从看板找到任务和证据

视觉状态复用[共用样板](#新设计语言与逐页改版)中的共享组件与主题同步任务。参考 [Better Paseo 卡片](../../better-paseo/client/tasks/cards/task-card.tsx)和[侧栏文件预览](../../better-paseo/client/details/file-preview.tsx)。

- [x] **A5 · 卡片信息与操作。** 在 `任务/TaskBoardCard.tsx`、`task-board-card.css`、`task-session-cards.tsx` 统一标题、项目来源、执行摘要与主操作的位置。优先显示待答、待授权或失败原因，长标签折为计数，展开可看全文。桌面悬停或键盘聚焦显示次要操作，触屏常显。用超长中英文标题和窄列检查计数不出框，PR、CI、答题与菜单各自可聚焦，点击不拖卡、不改变工作流状态。390 宽下从第一列只有待办的看板定位另一列等待回复的任务。把「待我回应」数量和入口留在首屏，列宽、分组和时间窗按需展开，生效中的过滤条件可见。 [待答首屏、长标签、交付和菜单](qa-evidence/frontend-a1-15/follow-up/README.md#任务与工作台)。
- [x] **A6 · 命中结果立刻可见。** `任务/ProjectTaskBoard.tsx` 已支持隐藏空列。配合 `use-board-filters.tsx`、`TaskBoardOverview.tsx` 与 `PM/packages/pm-views/index.tsx`，在 1440 × 930 展开左右栏，分别开启和关闭「显示空列」，搜索只命中末列的任务。首个命中应完整进入视区，手机切到命中列。区分无结果、筛选隐藏、完成时间窗外和加载未完。清空搜索恢复原列、选中项及位置，保留用户列宽和折叠偏好。 [末列命中与跨页回访](qa-evidence/frontend-a1-15/follow-up/README.md#任务与工作台)。
- [x] **A7 · 在原任务看文件。** `任务/TaskSessionInspector.tsx`、`TaskSessionDetail.tsx` 从当前会话消息或产物打开预览。已发布证据交给 `页面/delivery/ResultReader.tsx` 按发布 ID、版本和修订读取。主机本地文件从 `Workbench/client/execution-panel.tsx` 交给宿主已有文件面板，不让 PM 按聊天中的路径自行读取。宽屏并排、空间不足时浮层、手机单页。连续查看两版 Markdown、图片和差异，Esc 或返回只关最上层，保留消息位置、焦点和草稿。缺件、越权、离线分别提示，不跳到最新版。 [两版原件、离线及返回](qa-evidence/frontend-a1-15/follow-up/README.md#任务与工作台)。
- [?] **A8 · 窄屏答题。** 对照[问题面板](../../better-paseo/client/tasks/cards/question-dialog.tsx)，分别调整 `任务/task-session-detail-request.tsx` 与 `App/components/question-form-card.tsx`。多题进度与题签同排，单题省略分页，给键盘、底部按钮和安全区留空间。390 × 844 常规字号下首个选项完整可点，大字下可滚到末项。切题保留输入，取消不提交，重复点击只答一次。切换回合、请求失效或撤权后禁止提交旧答案。推送与跨设备恢复仍归 R9。 [窄屏和缩小视口通过，待原生键盘](qa-evidence/frontend-a1-15/follow-up/README.md#任务与工作台)。

### P1 · 读懂一次 Agent 执行

参考 [Better Paseo 工作过程](../../better-paseo/client/components/turn-work-card.tsx)和[设置页](../../better-paseo/client/settings-page.tsx)。摘要、详情和预览用同一组输入核对，不改原始时间线。

- [x] **A9 · 选择阅读详略。** 沿用 `App/screens/settings/chat/chat-section.tsx` 的 `chatDisplay` 三档「完整、折叠工具调用、折叠轮次」，在对话内提供同一设置入口。复用 `App/agent-stream/turn-collapse/` 和 `App/tool-calls/detail-level/`。用同一段长对话逐档切换，核对完整输出、同类工具汇总和轮次摘要，保留旧偏好、当前阅读位置和正在输入的草稿。三档都能找到待答、授权、失败和最终回复。自动重试成功时只保留摘要，出现需要本人决定的阻塞时给原请求入口，不自动滚离正在读的回复。 [三档切换、待答、授权和草稿](qa-evidence/frontend-a1-15/follow-up/README.md#对话与性能)。
- [x] **A10 · 从摘要定位失败。** 在 `App/tool-calls/detail-level/overview/` 细化文件读写、命令、搜索与失败筛选。用一轮含重复编辑、失败后成功重试的记录核对总调用数、去重文件数和每次退出结果。点失败次数定位原调用，点文件查看对应差异。展开和查看变更使用相邻的独立按钮，避免嵌套按钮。按[展开与折叠规则](agent-stream-disclosure.md)验证键盘、触屏和滚动锚点，历史检查不重新执行命令。 [失败记录、差异和触屏](qa-evidence/frontend-a1-15/follow-up/README.md#对话与性能)。
- [x] **A11 · 设置效果可预览。** 复用 `App/screens/settings/appearance/appearance-preview.tsx` 的草稿预览和 `任务/TaskCardSettingsPanel.tsx` 已有桌面、手机样例。用长标题、失败重试、代码块与待答卡展示字号、密度和展示模式差异。切换预览设备不改变实际布局或账号偏好，不创建会话或请求授权。按各自现有保存方式验证即时生效、取消草稿及重开恢复，独立 PM 和宿主互不覆盖。 [设备预览、取消、保存和重开](qa-evidence/frontend-a1-15/follow-up/README.md#任务与工作台)。

### P2 · 性能、同步与回退

- [x] **A12 · 减少隐藏看板的开销。** 对照[预取](../../better-paseo/client/tasks/board/prefetch.ts)和[可见性](../../better-paseo/client/tasks/board/visibility.ts)。先测 `任务/task-session-feed.tsx`、`TaskSessionDetail.tsx` 的暂停逻辑与 `task-session-cards.tsx` 的共享时钟，再处理隐藏面板仍在进行的请求或重绘。连续开关 10 次后订阅数回到初值，隐藏 60 秒无该面板专属轮询或计时重绘，仍接收必要提醒。仅在测得冷开瓶颈时对比悬停 80 ms、聚焦或触摸预取授权摘要。快速划过不请求，撤权清缓存，收益不足则保留按需加载。 [开关十次、后台与提醒](qa-evidence/frontend-a1-15/follow-up/README.md#对话与性能)。
- [?] **A13 · 长回复与历史回放。** 复用[宿主 Markdown](markdown-renderer.md)的稳定正文与流式尾段、[流式节奏和测量](agent-stream-performance.md#measuring)。用 `App/agent-stream/stream-tick.bench.ts` 的 2,000 条历史、200 次增量测模型开销，另在浏览器回放长文、代码、表格、大差异和历史切回。只优化实测重复解析或挂载的部分。中途上滚不抢位置，结束后可跨段选择，代码闭合后高亮，复制内容一致。不要沿用 [Better Paseo 旧版跑分](../../better-paseo/docs/performance-zh.md)作为本项目成绩。 [主线程降低 8.8%，未达建议目标](qa-evidence/frontend-a1-15/follow-up/README.md#对话与性能)。
- [x] **A14 · 复测上游同步成本。** 在临时仓库对本批改前、改后提交和同一上游快照分别运行 `git merge-base`、双方相对共同祖先的 `git diff --no-renames --name-status` 和 `git merge-tree --write-tree --name-only --messages`。列出本批多改的上游原文件、新增或消除的冲突路径，以及容器非测试代码中失效的 `@/` 导入。目标是三个已删除路径只在宿主接入处引用，业务页面不新增对宿主内部会话、焦点和快捷键模块的直接依赖。新增冲突逐项说明保留理由或移回自有模块，附前后清单。 [两版仍各新增三个冲突路径](qa-evidence/frontend-a1-15/follow-up/README.md#同步与回退)。
- [/] **A15 · 联合验收与回退。** 按[完成条件](#完成条件)在改造版走完 A1。核对从末列命中回到原卡片、问题只答一次、两次执行对应各自版本、失败不会被重试抹掉。分开提交宿主接入、PM 页面和聊天展示。演练单独撤回一批后，旧偏好仍可读，关联、草稿和历史证据不丢失。若出现跨账号泄露、重复提交或卡片丢失，停止发布并回退该批，不回滚项目数据。沿用[无提示走查](dovspace-design-principles.md#对照七页图册做评审)，分别记录首次找到和再次直达的路径，标出新增的必经步骤。 [联合与回退通过，待无提示走查](qa-evidence/frontend-a1-15/follow-up/README.md#同步与回退)。

**决定升级时。** 在独立同步分支合并选定的稳定版，保留合并历史。先替换 A2 中已删除的宿主接口，再跑构建、A2–A4、插件加载和 A15，记录实际修复时间与失败用例。单独摘取修复时记录来源和依赖。候选版经评审后再合入，不在页面改造中顺带升级。

**每批怎样验收。** 在对应条目附版本、定向测试、同数据前后图、操作记录和未测平台。PM 用隔离库分别核对 `project-board`、`project-entity`、`project-workbench`。宿主从 `packages/app/e2e/browser/` 选用 `sidebar-views`、`plugin-timeline`、`question-prompt-pagination`、`turn-collapse`、`streaming-markdown` 对应的单个规格。窄屏 Web、Electron、iOS 和 Android 分开报告。

**A12、A13 建议目标。** 同机、同构建模式、同输入，前后交替各做 5 次冷开和至少 30 次交互。记录首卡可操作时间中位数、输入到命中卡片绘制的 P95、长回复主线程时间、历史回放时间与布局偏移。看板连续搜索 P95 目标 ≤ 200 ms，长回复主线程时间目标降低 20%，历史回放中位数增加超过 10% 时单独复测并定位原因。冷开和连续输入分列，结果与下方 Projects 数据分开。

## Projects 性能

**2026-12-29 · 项目页 R1–R12。** 独立 PM 和 Paseo 内嵌 Web 已发布列表预览、概览风险、依赖定位、周会列和卡片增强。参见[发布版本与双端验收](qa-evidence/projects-p12/README.md)及[四种布局的冷开和连续搜索](qa-evidence/projects-p12/README.md#性能和请求)。

[P0 和 P1 复测与发布检查](qa-evidence/pm-open-motion/p0-p1/README.md)覆盖 Markdown 复扫、常规设置、任务、工作台、项目列表与后台刷新。[2026-12-27 双入口部署与登录复测](qa-evidence/pm-open-motion/live/README.md)记录了 T3 来源迁移、三条导入边界修复、3224 与 3225 的资源回读和实际打开耗时。

[2026-12-26 · PM 打开性能、动效与代码结构](qa-evidence/pm-open-motion/README.md)补充独立 PM 卡片布局的 108 项目复测、工作台评论读取和内嵌页动效验证。各批构建和计时口径单独列出。

主目标为 `/pm/:workspaceSlug/projects`。生产入口是 `ServiceProjects`，不是 `Web/routes/pm-projects.tsx` 的演示页。[四种布局的实测和原始数据](qa-evidence/p1-daily/performance/README.md)分别记录独立 PM 与 Paseo 内嵌页。108 个项目下，首条可操作耗时中位数分别降低 45.4% 和 38.4%。独立 PM 浏览布局首轮降低 18.0%，交替复测降低 52.5%。连续搜索从输入到结果绘制的 P95 为 59–95 ms，包含自动化往返的冷开流程仍为 539–960 ms。

- [x] **测改前基线。** [Chrome 生产构建实测](qa-evidence/projects/README.md#改前性能)覆盖 PM `fb748d6a` 和 Paseo `e755d520`。24 个项目、72 个任务及 108 个项目、324 个任务各测两种入口、四种布局。见[冷开、热返回、搜索、滚动及渲染数据](qa-evidence/projects/samples.json)与[切项目记录](qa-evidence/projects/switches.json)。
- [x] **拆首屏请求。** `页面/service/service-project-list.tsx` 先显示已授权项目的名称与入口。`页面/service/pm-service.tsx`、`页面/service/pm-data.ts` 分批提供数据。按视图和筛选条件加载进度、目录、里程碑及健康度。依赖缺失数据的筛选保持等待。
- [x] **减少重复计算与挂载。** `页面/service/pm-service.tsx` 调用 `页面/service/project-progress-model.ts`，一次遍历生成进度索引和数据不全的项目集合。`Web/views/pm/project-list-item.tsx` 保留离屏项目的可聚焦入口，靠近视口再挂载卡片和菜单。任务摘要只展示当前项目。已核对键盘打开末行和返回时的滚动位置。
- [ ] **分开验收旁路。** 若只在嵌入时慢，核对 `Workbench/client/rail-data.ts`、`Workbench/client/directory.ts` 的目录及会话计数请求，不能将项目授权扩大到全工作区。主机设置的同名列表另查 `App/screens/projects-screen.tsx`、`App/hooks/use-projects.ts`，不混用两页成绩。
- [x] **交付对照表。** 四种布局 `cover`、`browse`、`table`、`compact` 各测冷开、返回和搜索。建议同机各做 5 次冷开、至少 30 次交互，大数据组首条可操作耗时中位数比基线降低 20%，输入到结果绘制 P95 不超过 200 ms。逐项附原始数据；切账号、撤权、归档、部分加载、快速切换选中项目均不得显示旧数据。

## Workbench 与 Storyboard

- [?] **工作台与任务界面 · R1–R12。** [三阶段改造](workbench-task-refactor-plan.md)已发布至本机 3224 和 3225，复核 8081 内嵌资源。[Chrome 隔离验收与冷启动记录](qa-evidence/workbench-tasks/README.md)覆盖指定原件、独立发布对照、审阅、引用与回执。真实 Agent 联调、跨设备回查和冷开稳定性仍待复验。

**交互式交付 · 12 月 27 日。** [正式工作台六阶段清单](workbench-experience.md)与[逐阶段证据](qa-evidence/workbench-production/README.md)覆盖主操作、任务卡片、八类生成模板、回执恢复、试点与回退。独立页面与内嵌页面均已核对，移动客户端跳转仍需真机验证。[查看前后对照](qa-evidence/workbench-production/index.html)。此项保留原有跨页验收范围。

项目内容按[六个主题](workbench-content-plan.md)整理。项目中的发布和故事不能替代下面的跨页验收。

**已有基础：** `project-workbench`、`project-displays`、`project-story` 的常规阅读入口共用上面的主面板，分别用 `页面/workbench/Deliveries.tsx` 和 `页面/workbench/Scenarios.tsx` 查找交付和场景。按[工作台指南](workbench.md)与[故事板计划](storyboard-refactor.md)补齐跨页操作，不恢复旧编号页。

- [?] **工作台 · 交付总览。** `页面/workbench/ProjectWorkbench.tsx`、`页面/service/ProjectDisplaysPage.tsx`、`页面/delivery/Overview.tsx`：待验收、受阻、退回优先；按批次、任务和版本定位。多次执行只计一项任务，缺少材料可追查原因。优先核对实际共用的 `页面/workbench/UnifiedWorkbench.tsx`、`Deliveries.tsx`、`reading-model.ts`。空历史打开待处理，阅读故事后再次进入可辨识恢复位置且能直接切回待处理。从 [4 个来源](qa-evidence/design-discovery/signals-390.png)选择原请求，返回不换任务。显式版本优先于上次位置。 [主线 R11.1](qa-evidence/usage-mainline/retest/README.md#r11-搭建-workbench-并核查首版)已从待处理队列定位主任务，待补空历史、四来源返回与版本优先级。
- [?] **工作台 · 工作面板。** `页面/workbench/PanelGrid.tsx`、`页面/workbench/AgentPanel.tsx`、`页面/workbench/ReviewPanel.tsx`：切换任务时对话、画布、文档和证据跟随同一任务；布局可恢复，换账号或项目不沿用旧内容。默认把主区留给本版成果，按需打开证据、会话与组合面板。核对中收到另一版时只提示切换，未发反馈仍指向原版，切换前说明预览运行状态会重置。 [主线 R11.2](qa-evidence/usage-mainline/retest/README.md#r11-搭建-workbench-并核查首版)已验证组合、调序、宽度恢复和项目隔离，待补换账号及核对中到达新版。
- [x] **P0 · R1 · 成果库与审阅。** 沿用 `页面/delivery/ResultReader.tsx` 与 `ResultArticle.tsx`，在指定发布首屏试用、对比或回放，缺件说明原因。保留原图、差异、测试、来源、运行授权和 Display 两态。切换依据不丢输入，切版不带入旧状态，同为 v1 的独立发布按 ID 分开。 [Chrome 隔离验证 · 试用与切版](qa-evidence/workbench-p0/README.md)。
- [x] **P0 · R2 · 核对业务结果。** 在原有验收标准下分开预期、界面观察和实际输出，查回同一修订和构建的文件或执行记录。标出缺证、失败、冲突和过期，缺少来源时不能判定通过。 [Chrome 隔离验证 · 结果核对](qa-evidence/workbench-p0/README.md)。
- [x] **P0 · R3 · 从缺项请求补测。** 沿用任务审阅与成果评论，选择待补项，预填可核实的步骤、期望、实际与发布位置。确认前可改可取消，变更或撤权重新核对，超时只查原回执。评论不派发，历史版本不推进新版，复测能回查首次失败。 [Chrome 隔离验证 · 补测与回执](qa-evidence/workbench-p0/README.md)。
- [x] **P0 · R4 · 跨月周报联合验收。** 按[完成条件](#完成条件)用同一隔离任务从 Bots、原执行、Inbox 时区答复走到首次导出漏 3 月 1 日、补测、返工、复验与授权审核。保留两次执行和两份发布，重复投递不重跑，只有当前修订最新提交可正式签核。从故事回查原版再返回，换账号或撤权不展示原文。 [Chrome 隔离验证 · 返工与签核](qa-evidence/workbench-p0/README.md)。
- [x] **P1 · R6 · 故事板 · 阅读。** `页面/product-changes/ProductStoryPage.tsx`、`页面/product-changes/Storyboard.tsx`、`页面/product-changes/StoryMap.tsx`、`页面/product-changes/StoryArticle.tsx`：从主题、标签、任务定位场景，按起因、方案、决定、实际变化、未决问题阅读；置顶和未读按个人保存。无材料或撤权时不拼凑结论。成果侧栏按原文列出有效决定、上次退回原因、这次的差异和未决问题，关联到对应测试。在 `页面/workbench/Scenarios.tsx` 从操作回查本版构建、输出和测试。[背景与决定](qa-evidence/workbench-p1/index.html#background)。
- [?] **故事板 · 变更与交接。** `页面/product-changes/StoryDesk.tsx`、`页面/product-changes/StoryCuration.tsx`、`页面/product-changes/story-book.ts`：从选定的共享资料生成可审阅草稿，确认后再共享；复制交接不派发。区分方案预览、实际观察、效果确认和任务验收。默认先读决定和明确引用的版本，按需展开采编与交接。链接只有任务关联时显示关联性质，不借最近发布补齐来源。 [主线 R13.1](qa-evidence/usage-mainline/retest/README.md#r13-回查与收尾)已从共享纪要预览再共享，待测仅关联任务、取消与复制不派发。
- [?] **双向定位与放映。** 从章节打开指定任务、发布和版本，再返回原章节和阅读位置；旧链接不得替换为最新版。用 `App/features/pm-container/presentation/` 衔接已有展示空间，验收从当前章节开始、暂停、退出和恢复；放映不写回项目。窄屏从场景经证据进入放映，逐层退出后检查目录筛选、焦点和未发草稿。 [主线 R13.1](qa-evidence/usage-mainline/retest/README.md#r13-回查与收尾)已从两版依据回到原章节，放映暂停、退出与恢复仍待验证。

## Bot、Agent 对话与 Inbox 联动

这里的 Inbox 指收件箱。现有 [Bots 协作](bots-collaboration.md) 已有对话、工作卡和风险提醒，[PM 交付提醒](pm-plugin-automation-plan.md) 已能按任务汇总异常。要打通的是**同一次工作从哪里来、谁要处理、处理后回到哪里**。

[Inbox 设计计划](inbox-design-plan.md)已接入原评论阅读、任务评论回复、上下文和整页阅读。见[独立 PM 与内嵌页的浏览器走查](qa-evidence/inbox/README.md)，区分在 Inbox 发布评论、回原任务和回 Agent 会话。

- [?] **单聊和群聊。** `Bots/client/chat.tsx`、`Bots/client/team-chat.tsx`、`Bots/client/team-composer.tsx`、`Bots/server/team-dispatch.ts`：标明当前项目、任务、接收人和「仅讨论／派发」。普通聊天不建任务，首次派发需确认；重连、双击、重复投递只产生一次工作，草稿不串会话。沿用[编程交接预览](developer/bots.md#从私聊交给编程会话)。在同一草稿切换仅讨论、点名和直接回复，发送前看得到接收对象、是否启动执行及选中的原话，取消保留草稿。 [私聊确认与团队重试](qa-evidence/bots-collaboration/coding-real/README.md)及[主线 R8.6](qa-evidence/usage-mainline/retest/README.md#r8-创建-bots-和团队)已测，待补同一草稿切换接收人和重连去重。
- [x] **P1 · R7 · Agent 对话。** `App/panels/agent-panel.tsx`、`App/features/pm-container/project-agent-conversation.tsx`、`Workbench/client/task-chooser.tsx`：能新建、继续或关联已有会话；回到原会话回答、授权、停止和查看失败原因。另验 `workspace-agent`、`agent`、`connect-agent` 的跳转和连接，独立 Agent Web 入口为 `PM/apps/agent-web/src/main.tsx`。[派发预览](qa-evidence/workbench-p1/index.html#assignment)复用任务简报与知识计划，按上次交接标出规则变化和排除项。断网或必读项失权时停用派发。实际主机与模型仍在 Paseo 确认。
- [x] **P1 · R8 · 执行与回传。** `Bots/server/work-scope.ts`、`Workbench/server/workbench.ts`、`Workbench/server/ledger.ts`、`App/features/pm-container/execution-host.web.tsx`：用主机和 Agent ID 定位会话，用工作区、项目、任务及修订定位业务记录。原消息、工作卡、回合与成果能互查；上传失败只重试发布，不能重跑 Agent。[同构建核查](qa-evidence/workbench-p1/README.md#r8)用两个本地模型做受约束的跨月用例。并列实施自述和命令退出码，权限或部署文件建议第二人复核。换构建后旧结论失效，自主返工另验。
- [?] **Bots 待我处理。** `Bots/client/attention.tsx`、`Bots/client/risk-inbox.tsx`、`Bots/server/risk-watch.ts`：待答或待授权回原请求，风险回原工作。相同风险不重复提醒，旧提醒不能清掉新风险；主机共享的已阅状态不能当作个人通知已读。默认突出需我介入的原因，观察中的正常步骤留在详情。核对从同一风险展开原始回执、回到原话题、返回筛选列表。 [主线 R13.2](qa-evidence/usage-mainline/retest/README.md#r13-回查与收尾)已验证标为已阅不改 PM 未读，待补新旧风险交错与筛选恢复。
- [?] **PM 收件箱 `workspace-notifications`。** `页面/service/service-notifications.tsx`、`页面/service/pm-notification-hooks.ts`、`Web/views/pm/notification-inbox.tsx`：通知直达原任务、评论或变更，返回保留筛选与位置；未读、归档、撤销按本人和事件版本生效。在同一任务同时有提及和交付风险时，区分消息未读数与当前需处理的任务数。打开消息不等于处理请求，暂缓交付提醒不清未读，问题解决后历史通知仍能回原版。 [主线 R6.3](qa-evidence/usage-mainline/retest/README.md#r6-修改任务与协作)和 [R9.4](qa-evidence/usage-mainline/retest/README.md#r9-派工与处理收件箱)已回原评论答复。[Inbox 专项](qa-evidence/inbox/README.md)已验证归档撤销、过期撤销冲突、两条个人未读与一项任务的两个交付来源。外部 Agent 和 CI 的真实联动仍待验。
- [x] **P1 · R5 · 交付提醒 `workspace-delivery-alerts`、`project-delivery-alerts`。** `页面/service/inbox-delivery.tsx`、`页面/service/inbox-delivery-model.ts`：合并同一任务的待答、审批、执行失败与 PR/CI 风险，保留各条来源。处理后刷新首页、看板和提醒；不增加通知未读数，不把已读当作问题解决。工作台每个任务只列一行，标出待谁处理和回到原请求的入口。个人暂缓不影响其他成员，新风险仍可见。本机暂缓一小时。[工作台与收件箱](qa-evidence/workbench-p1/index.html#queue)共用来源与处理入口。
- [?] **P1 · R9 · 跨端恢复。** `App/notification-open/` 与 `Bots/index.client.tsx`：插件推送只打开原主机、安装实例和 `risk-inbox`，再从授权列表定位工作。用两台设备验证前台、后台、冷启动、拒绝推送、撤订、断网补读和撤权。跨模型返工见 R8。按[通知验收](notifications.md)保留结果。手机聚焦一个问题，显示改动背景、差异与失败项。回复前核实任务、会话和版本，在桌面按原位置接续。[Web 端已验证](qa-evidence/workbench-p1/README.md#r9)通知定位、单项补测、桌面回到原评论和撤权。[原生通知适配与风险提醒](qa-evidence/workbench-p2/README.md#r9)已测旧响应确认、新通知保留与主机撤权。iOS 和 Android 系统推送、前后台、冷启动和离线恢复仍待真机。

## 反馈与自动化试点

- [x] **P2 · R10 · 反馈归并。** 按插件计划 P0-02、08 从主动分享的 Bots 消息和 PM 评论选择来源，去重并生成可拆分草稿，由人决定关联或新建。撤权后更新计数并隐藏正文。[群聊引用与任务评论](qa-evidence/workbench-p2/index.html#feedback)验证三次投递、两条来源、拆分、取消、任务草稿和确认关联。
- [x] **P2 · R11 · 规则观察。** 复用插件计划 P0-03、04、10 的事件与预览，回放脱敏样本，对比拟操作、理由、需批准项与人工判断。试跑不写业务记录、不派发、不外送。[项目集成目录](qa-evidence/workbench-p2/index.html#rules)五例试跑未产生写请求。调整门槛后可再次对照。
- [x] **P2 · R12 · 小缺陷修复与复验。** R8、R10、R11 通过后限一个项目的非敏感文案。确认后修复并交同视口前后图，独立核查原版本。越界或缺证转人工，重放不重复修复，回传失败仅重试回传，保留签核、合并和部署授权。[任务内文案修复](qa-evidence/workbench-p2/index.html#repair)限单行 `ui-copy.txt` 的一个错字，使用 PM 候选文件、同尺寸预览和另一名成员的回执。[通过与退回](qa-evidence/workbench-p2/README.md#r12)均已验证。

## 插件安装

先记录目标主机、安装来源、插件 ID、版本和当前状态。以下几类安装互不替代，不能因页面有入口就判定已经安装。参见[宿主插件](plugins.md)和[集成目录](pm-plugin-automation-plan.md)。

- [ ] **宿主管理页与 CLI。** `App/plugins/gallery/install-sheet.tsx`、`App/plugins/gallery/installed-tab.tsx`、`packages/cli/src/commands/plugin/`、`packages/server/src/server/plugins/`：核对来源、版本兼容、失败原因和日志。用隔离主机演练安装、停用、启用、更新、卸载与恢复，界面和 `paseo plugin ls` 一致。
- [?] **内置 PM 入口。** `plugins/dovspace-pm/`、`packages/server/src/server/plugins/builtin/index.ts`：核实随宿主加载，检查命令中心、项目映射和页面跳转。用 `npm run pm:plugin:check` 检查编译，指定测试主机后用 `npm run pm:plugin:rpc` 验证服务响应。 [主线 R2.5](qa-evidence/usage-mainline/retest/README.md#r2-设置-agent)已核对注册、编译与入口，待补独立 RPC 和项目映射。
- [?] **目录插件 Workbench、Bots。** 核对 `Workbench/paseo-plugin.json`、`Bots/paseo-plugin.json` 及各自的客户端、服务端入口。目录插件可访问主机文件与凭据，须先获授权并审阅来源；在目标主机确认外部插件开关，再按实际路径安装。验收到 `running`，并实际打开任务面板和助手对话；升级不重复注册或丢失原会话。 [主线 R2.5](qa-evidence/usage-mainline/retest/README.md#r2-设置-agent)已在隔离主机打开两个 0.1.0 插件，待补升级与原会话恢复。
- [ ] **随包 Intelligent UI。** 在 `IUI/plugins/paseo/` 维护源码，构建后通过 `npm run ui:sync` 更新快照。检查 `packages/server/src/server/plugins/builtin/bundled-ui.ts`：手装版本优先，停用或卸载后升级不自动恢复；显式恢复 `bundled:dovspace-intelligent-ui` 不打开外部插件开关。
- [!] **PM 集成目录 `workspace-integrations`、`project-integrations`。** `页面/service/settings/settings-plugins.tsx`、`页面/service/settings/catalog-connections.tsx`：验证项目范围、连接授权、最近事件、失败重试和撤销。目录收录、连接验证、规则启用与执行成功分别展示，切换项目不沿用旧连接。从任务进来预选受权项目，先看该项目可用的连接、缺少的前提与最近失败，保留可搜索的完整目录和规则观察。首次查看、筛选与试跑不写配置。 [GitHub 只读连接验证受阻](pm-plugin-automation-plan.md#连接与提醒复核)，需获准的测试仓库和连接授权。页面入口与规则回放已有独立验证。
- [ ] **外部 Agent 的 PM 工具包。** `PM/plugins/dovspace-pm/` 与 `PM/packages/pm-cli/plugin-distribution.ts`：在独立私有目录生成、安装、更新、卸载；分别核对 Codex、Claude Code、Pi、OpenCode 的技能发现、MCP 登录和授权只读调用。与本仓库同名的内置插件分开验收。

## 项目 Skill、CLI 与 API

**2026-12-26 · 工作区管理员权限已恢复，PRJ-004 的真实工作流已通过。** 在本机开发实例 `sdk-20261226-evidence` 上验证。操作账号保留原有业务能力，工作区管理权限生效，所有者未变。见[权限与真实交付记录](qa-evidence/pm-agent-sdk/live-access.md#管理权限与真实交付)和[权限排查](developer/authentication.md#核对-agent-与-mcp-的写入权限)。

- [x] **开启 Agent 与 MCP 写入并实测。** 同一账号回读两项均为 `approved`。项目 Pi 在同一业务回合通过 `PM.session` 创建验收任务、等待启动审批、核对外部评论、勾选、汇报、回放、恢复、提交成果并经审批完成。11 条签名写入操作按原号核验成功。外部 Pi 通过本机受限 MCP 工具调用 Python SDK 复核并回写，使用同一操作者授权。
- [x] **真实项目 Agent 和外部 Agent 读取。** OpenCode 在提供候选列表后选择并加载 SDK Skill，原生记录及 PM 回执确认 `list` 和 `checklist` 在同一会话的不同回合成功。Pi 通过只读 MCP 测试工具调用操作者侧 Python SDK，核对任务修订与清单。未验证独立 OAuth 写入。
- [x] **定位权限与追踪问题。** `npm run pm:sdk:access` 实测当前授权。Chrome 验证 Paseo 设置搜索和独立 PM 的只读提示。隔离工作区验证管理员可逐项保存，项目成员禁用两项。修复 OpenCode 技能 ID 漏记后，正式服务按原回合查到 `completed`。

**2026-12-26 · 项目 Agent 与外部 SDK 的五项工作流已对齐。** [开发者手册](developer/agent-sdk.md#项目-agent-使用当前回合)列出 `PM.session`、MCP 参数和审批后续跑步骤。`sdk-20261226-parity` 已部署到双入口。见[版本、授权范围和逐项验证](qa-evidence/pm-agent-sdk/session-parity.md)。

- [x] **清单、恢复与回放。** 在同一授权会话按条目 ID 和审阅修订勾选、自动汇报、恢复检查点、读取增量和回放评论版本。验证了下一回合重新授权、显式交接及撤权拒绝。
- [x] **批量模板与正式提交。** 在隔离项目用已部署版本预览、创建任务和依赖、上传成果、登记版本、记录证据并按修订提交。重复执行核对原回执。提交后按审批流程另行完成任务。正式项目 `PRJ-004` 的清单和修订只读核对通过，工作区 Agent 与 MCP 仍为默认只读，未改授权或写入正式任务。

**2026-12-26 · PM 已部署，项目 Agent 和外部 Agent 已接入 SDK。** 本机 [PM](http://127.0.0.1:3224/pm/) 和 [Agent](http://127.0.0.1:3224/agent/) 已上线。Paseo 继续用 `3225`。详见[接入与授权](developer/agent-sdk.md#项目-agent-和外部-agent-接入)及[部署、版本和验证证据](qa-evidence/pm-agent-sdk/deployment.md)。

- [x] **正式部署。** 重新核对 Web 构建来源并完成 637 项离线回放。双入口使用同一套 API、Worker 和 Agent 服务。正式和集成网关就绪，Chrome 已打开四个入口，指定项目只读核对了任务、清单和版本索引。
- [x] **项目和外部 Agent 调用。** PM Chat 通过当前回合的授权工具和 `PM.session` 访问项目。Pi 已加载编译后的扩展。隔离项目中核对了创建、修改、状态审批、完成、查证和撤权。外部配置通过 Codex MCP、Pi 和 Python 完成验证，独立管理配置支持创建工作区和项目。正式项目未执行写入。

**2026-12-25 · Dovspace Agent SDK 后续功能已通过隔离验证。** 使用[开发者指南](developer/agent-sdk.md)和[运行包接入说明](../python/README.md)为项目 Agent 或外部 Agent 配置 Python、JSON 或本机 MCP。Codex 通过 MCP 建任务，Pi 注册命令通过 Python 启动、完成并回读同一任务。见[双账号、客户端、模板与请求量验证](qa-evidence/pm-agent-sdk/workflows.md)。验证基于 Linux、Paseo `9059becaf` 和 PM `2cf92662` 的工作区代码。当时的部署阻塞已在上方正式发布记录中解决。

- [x] **SDK P1 · 分发与权限。** 可构建独立 ZIP。PM 内置目录及插件分发包含配套 Skill。项目配置锁定目标，管理配置支持创建工作区、创建和激活项目。MCP 默认只读，写入需显式开启，同时核对成员权限和工作区策略。
- [x] **SDK P1 · 任务与交付。** 支持建任务、改标题和正文、分配、管理依赖、启动、知识检索、成果登记、证据、提交、展示和完成。分开查询原操作回执。正式审核与签名运行来源独立验证。
- [x] **SDK P1 · 清单、交接与增量。** 原生清单按修订和条目 ID 更新。旧条目首次修改时保存标识。不同账号可用项目评论交接检查点。8 项无变化时实测 2 次任务数据请求，2 项变化时 10 次。回放 582 Token，较 8 项全文和评论 2680 Token 减少 78.3%。
- [x] **SDK P2 · 可复用脚本。** [批量建任务与依赖、文本交付](../python/dovspace/workflows.py)默认预览。复用同一运行号和输入时，已发送的步骤只查回执，不重复提交。
- [ ] **模型与跨环境验收。** 待验证不提供候选列表或预置脚本时模型自主规划、外部独立 OAuth 委托写入、其他 Provider、跨物理主机交接及跨角色人工审核。长路径下的 Pi 输出标识、长回合客户端超时和大批回执的读取延迟仍需跟踪。

**2026-12-25 · Dovspace Agent SDK P0 已通过隔离验证。** [TypeScript 与 Python 入口](developer/agent-sdk.md)和[项目 Skill](../.agents/skills/dovspace-agent-sdk/SKILL.md)支持自动汇报、按修订勾选清单、批量读取、增量回放和跨会话恢复。8 个任务中有 2 个变化，按 `o200k_base` 计量，完整正文与评论为 2626 Token，批量摘要 955，增量回放 576，恢复全部任务 1024。见[对照条件、复验命令和限制](qa-evidence/pm-agent-sdk/README.md)。清单勾选不触发正式签核。后续客户端与增量验证见上方 SDK 分项。

**2026-12-25 · 中文开发者手册已整理。** 从[手册首页](developer/README.md)或[能力对照表](developer/capability-mapping.md)查 Skill、CLI、工具和 API。PM 接口附录已补齐 17 个操作。用 `npm run pm:docs:check` 核对五份参考表和指南引用，用 `npm run pm:docs:example` 在隔离项目比较同一修订的简报、正文分页与原进度回执。见[验证记录](qa-evidence/pm-developer-docs/README.md)。真实 Skill 调用、跨角色审核和平台验收仍按下方分项跟踪。

**2026-12-25 · P1 交付来源已通过隔离验证。** Pi 和本机 Qwen3 8B 分别执行了 `TASK-011` 的两个修订。工作台从「发布运行 → 查看发布回执」核对任务修订、Run、执行回合、原操作、发布 ID 和版本。两次独立发布均为 v1。旧修订只读，人工编辑后的 v2 不沿用原运行，回看 v1 仍可查证。撤权后原链接不可读。见[运行对照、截图和验证边界](qa-evidence/pm-publication/README.md)与[复验脚本](../scripts/pm/verify-agent-publication.mjs)。

**2026-12-25 · 三项 P0 已在隔离环境通过。** 用同一测试成员、项目 `PRJ-004` 和任务 `TASK-007` 对照「任务简报 → 项目知识 → 进度 → 成果 → 通知 → 原操作回执」。见[六步对照与截图](qa-evidence/pm-project-flow/README.md)和[复验脚本](../scripts/pm/verify-project-flow.mjs)。本次覆盖独立 PM Web、Skill 引用的 PM 工具、CLI 及宿主 API 客户端。两版成果使用测试数据，真实模型派发和人工签核仍按[跨页条件](#完成条件)单独验收。

| 已验证的 P0           | 结果                                                                                                                                                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| R1 · 项目范围与修订   | [工作命令](../scripts/pm/work.mjs)核对项目参数，PM CLI 核对现有任务、实体和插件请求目标。`task update`、`entity update` 必须传入审阅时的 `--revision`。任务从 `task read` 取 `data.sourceRevision`。缺失或过期时不覆盖新内容。 |
| R2 · 同一任务跨入口   | 网页、CLI 与工具核对相同任务和知识来源。收件箱打开原评论并答复时区，未读状态不变。工作台从只读 v1 切到 v2，故事板可追溯到同一任务。                                                                                            |
| R3 · 重复、超时与撤权 | 复用原操作不会重复创建进度评论。用旧进度回执写入或用过期游标续读均被拒绝。首版发布超时后按原命令查到回执，只写入一次。撤销项目权限后，旧链接、原工具结果和知识接口均未返回旧正文。                                             |

**分项进度。** 以下结果覆盖独立 PM Web、PM 原生协作服务、项目 CLI 和宿主客户端。Paseo 主机的回传记录单独核对。

- [ ] **Skill 内容与分发。** 项目故事和任务管理已补充来源版本和停止条件。PM Web 和 Agent Web 均已验证 [Pi 安装与新会话发现](qa-evidence/pm-publication/README.md#skill-安装与调用)。按 Provider 和执行目录核对原生清单，实际调用看本回合的可见记录。SDK 已验证 Codex 和 Pi 的发现及客户端显式调用。待补模型自主调用、其他 Provider 及其余 Skill 的来源与停止条件。展示建议由 `IUI/plugins/paseo/SKILL.md` 维护。
- [x] **CLI。** `task brief`、`progress get|report|result` 和 `gallery list|get` 已补齐。[隔离复验](../scripts/pm/verify-project-flow.mjs)覆盖分页、冲突、原操作查证和撤权。用 `--json-errors` 获取结构化错误，未确认写入返回非零退出码。见[操作说明](pm-integration.md#project-work)。
- [ ] **PM API 与 Agent 工具。** `pm_read_gallery` 按当前发布版本返回已核实的来源。Agent 工具卡直达对应成果，工作台可回查[指定版本的执行记录](workbench.md#回传与恢复)。待复验不同角色在审批中变更权限、审核人按原修订正式签核，以及同一任务从 Bots 派发到故事板的全过程。
- [x] **契约与宿主适配。** 两仓契约和内置插件编译通过。[传输层测试](../packages/pm-integration/test/http.test.ts)覆盖 SSE 断线后从完整事件续订、游标失效、重连撤权和取消。隔离服务撤权后，已建立的订阅停止。按[刷新步骤](pm-integration.md#refresh-the-contract)生成契约和插件副本。

## Dovspace 宣传站前端

### 官网补全

按[官网补全计划](dovspace-website-plan.md#p0-的交付顺序)逐批扩展 `PM/apps/marketing/`。先做 A35、A36 和原 A34，再做 A37，随后做 A38、A41–A43。A39、A40、A44 随每批检查。产品专题见下方 A45–A51，商业页面按材料是否齐备另排。[第一批实拍](qa-evidence/marketing/p0-1/index.html)覆盖首页、任务示例和文档中心。[第二批实拍](qa-evidence/marketing/p0-2/index.html)覆盖更新日志和导航。[第三批实拍](qa-evidence/marketing/p0-3/index.html)覆盖支持、成本、安全与隐私。[验证说明](qa-evidence/marketing/README.md#p0-第三批本地验收)记录本地构建、操作和未测项。

- [x] **A35 · 任务示例。** 从 `/demo/` 的三个章节和原图看清 TASK-005 的待办状态、未发送草稿和人工读回。周报返工单列。
- [x] **A36 · 文档中心。** 从 `/docs/` 直达评估、首次安装、已有账号、连接工具、核对结果和排障。命令只在原指南维护。
- [x] **A37 · 更新日志。** `/changelog/` 首条可回查来源、平台、验证方法和限制。区分开发中、可预览和已发布。[六条实拍](qa-evidence/marketing/p0-2/index.html)支持按状态筛选和复制链接。
- [x] **A38 · 支持与反馈。** 从示例、文档和页脚到 `/support/`。普通反馈与安全报告分流，验证排障路径和可用渠道。
- [x] **A39 · 导航和页脚。** 分批接入五个一级栏目和四组页脚。保留评估、GitHub、许可与对应源码。键盘和手机均能进入、关闭并返回。「更新」已接入[桌面和手机菜单](qa-evidence/marketing/p0-2/index.html#nav)。
- [x] **A40 · 旧链接。** 按[章节映射](dovspace-website-plan.md#a35a40--任务示例和旧链接)保留线上三个 Nova 入口及本地周报视角。直达、刷新、后退和无脚本访问均有正确内容。
- [x] **A41 · 使用成本。** `/plans/` 先列自托管和模型账单，再介绍云规划。能分清当前承担方和未开放方案。
- [x] **A42 · 安全与数据。** `/security/` 可分别找到项目授权、主机操作、模型外发、插件和备份说明，保留单操作者限制。
- [?] **A43 · 官网隐私。** 本地版已从页脚链接 `/security/#privacy`。按用户确认，先说明浏览官网、跳往 GitHub 和自托管的数据去向。[运营主体、隐私联系方式、代理与托管日志范围和保留期限](qa-evidence/marketing/README.md#数据和渠道的核对边界)待核实。
- [x] **A44 · 分批验收。** 每批按[检查步骤](dovspace-website-plan.md#a44--每批如何验收)核对路由、站点地图、元信息、两套图片来源和七档宽度，[十页技术检查](qa-evidence/marketing/README.md#十页技术检查)通过，另测 320 宽度。访客测试与实际发布另记。

### 官网专题

按[官网 P1](dovspace-website-plan.md#p1--产品专题和方法文章)扩展本地站点。[核对范围和环境](qa-evidence/marketing/README.md#p1-六页本地验收)区分网站操作、同一任务的隔离演练与独立的代码实验。

- [x] **A45 · [Agent 工作台](qa-evidence/marketing/p1/index.html#workbench)。** 从任务要求进入指定发布，切换两次交付，试写补测草稿并返回原处。
- [x] **A46 · [成果核对](qa-evidence/marketing/p1/index.html#review)。** 对照两份 CSV、程序差异、失败与复测命令。复验版由浏览器自动化操作测试账号审核，回读任务仍为进行中。
- [x] **A47 · [协作方法](qa-evidence/marketing/p1/index.html#method)。** 判断缺失的依据，分清会话、运行、交付和审核，用五个问题自查。
- [x] **A48 · [集成中心](qa-evidence/marketing/p1/index.html#integrations)。** 六个工具分别标注接入、核对日期、权限与费用。保留未核实的账号与远端状态。
- [x] **A49 · [产品手记](qa-evidence/marketing/p1/index.html#now)。** 三篇文章可直达和分享，另链更新日志。独立派工案例保留实际补丁。
- [x] **A50 · [关于项目](qa-evidence/marketing/p1/index.html#about)。** 按公开提交梳理项目与维护方式，分别提供普通反馈和安全指引。A43 仍待运营核实。
- [x] **A51 · [全站回归](qa-evidence/marketing/p1/checks.json)。** 16 页八档宽度，桌面和手机模拟下验证键盘、关闭脚本、原图、文件和旧链接。真人交接与发布另验。

### 团队采用与服务

按[官网 P2](dovspace-website-plan.md#p2--客户企业与开发者服务)完成静态站和本地演练。勾选覆盖[网页与测试样本](qa-evidence/marketing/README.md#p2-本地验收)，不代表客户同意、托管开通、品牌授权或正式签约。

- [x] **A52 · [客户案例](qa-evidence/marketing/p2/index.html#customers)。** 展示项目自身的周报返工、任务接续和迁移练习，区分样本结论与真实客户采用情况。
- [x] **A53 · [企业试点](qa-evidence/marketing/p2/index.html#enterprise)。** 自查四项准备条件，按角色复核交接，保留单操作者限制和回退方案。
- [x] **A54 · [迁移指南](qa-evidence/marketing/p2/index.html#switch)。** 本机预览表格、检查异常行和字段遗漏。脱敏样例经独立脚本在临时项目读回。
- [x] **A55 · [项目模板](qa-evidence/marketing/p2/index.html#templates)。** 三份正文分别在两个空项目验证。可下载[整组练习](qa-evidence/marketing/p2/index.html#project)，包含两项任务。
- [x] **A56 · [开发者指南](qa-evidence/marketing/p2/index.html#developers)。** 验证只读检查脚本、接口版本、当前与不匹配修订的任务简报。
- [x] **A57 · [服务状态](qa-evidence/marketing/p2/index.html#status)。** 四种情况的本机排查，展示隔离实例启动前后返回的 503 与 200，未接入生产监控。
- [x] **A58 · [品牌资源](qa-evidence/marketing/p2/index.html#brand)。** 五个下载文件比对原件，色值与简介可复制，外部使用范围待确认。
- [x] **A59 · [价格](qa-evidence/marketing/p2/index.html#billing)与[条款](qa-evidence/marketing/p2/index.html#terms)。** 区分软件许可、自托管和待定商业条件。没有付费入口，A43 仍待核实。
- [x] **A60 · [24 页复验](qa-evidence/marketing/p2/checks.json)。** 八档宽度、双端菜单、禁用脚本、旧入口、下载和离线包。保留 P0 与 P1 的原始实拍。

### 六页改版记录

**2026-12-25 · 六页本地 Web 验收。** [桌面和手机对照](qa-evidence/marketing/index.html)及[浏览器操作与版本](qa-evidence/marketing/README.md)覆盖七档宽度。宣传站沿用同一个跨月周报需求，各图来自不同隔离样例。案例展示独立核查与人工复核方法，尚未做跨页正式签核。按用户要求未上线。开发说明见 `PM/docs/guides/marketing.md`，以下路径相对 `PM/apps/marketing/`。

商业计划书的[讨论与来源](qa-evidence/marketing/brief.md)已纳入[项目体验与企业试点计划](pm-experience-roadmap.md#商业计划书讨论与开发顺序)。优先验证同一任务交接，再做可选来源的交接草稿和团队复盘。

- [x] **首页 `/`。** `src/pages/index.astro`、`src/components/ProductHero.astro`、`src/components/ProductShowcase.astro`、`src/components/WorkflowStory.astro`：用同一需求展示讨论、执行和人工验收；首屏能看到真实界面和团队评估入口。只用获准公开的隔离数据截图，同步 `public/screenshots/SOURCE.json`、替代文字和移动端图。
- [x] **开始使用 `/get-started/`。** `src/pages/get-started.astro`：首次配置、已有账号和团队评估分开，核对所有主按钮都能到达正确步骤。
- [x] **桌面 `/desktop/`。** `src/pages/desktop.astro`：明确运行方式、主机要求、升级和数据保留边界。
- [x] **下载 `/download/`。** `src/pages/download.astro`、`src/lib/release-inventory.ts`：按平台核实版本、签名、校验和来源；未经验证的安装项保持不可点击。
- [x] **套餐 `/plans/`。** `src/pages/plans.astro`：区分当前自托管、未来规划和模型供应商费用，不展示虚构用量或付费入口。
- [x] **安全 `/security/`。** `src/pages/security.astro`：解释项目成员权限、主机执行权限、插件信任和发送给模型的数据范围。
- [x] **全站验收。** `src/layouts/SiteLayout.astro`、`src/styles/site.css`、`src/pages/sitemap.xml.ts`：统一导航、页脚、标题和分享信息。PM 根目录执行 `pnpm typecheck:marketing`、`pnpm build:marketing`、`node apps/marketing/scripts/check-site.mjs`。用同一产物检查 390、768、900/901、1024、1440、1920 宽度，覆盖键盘、无脚本、减少动效、图片加载和死链。

## 完成条件

按[统一验收标准](developer/acceptance.md)记录每项的判据、实测依据、复验范围和适用的资源约束。保留各批原编号。下面是 Dovspace 页面和跨模块流程的专项要求。

- **逐页留证。** 记录页面标识、变更链接、平台、前后截图、操作结果与未测项。用隔离数据库运行 `npm run pm:pages:verify -- --only project-workbench` 等定向检查；路由可达后仍须实际操作。产品页覆盖中英文、深浅色、桌面和 390 × 844 窄屏，检查加载、空、部分可用、无权、离线、失败重试与键盘焦点。Web、Electron 和真机结果分列，原生端的 PM 外部浏览器入口单独验收。
- **跨页留证。** 沿跨月周报用例保留原消息、任务修订、两次执行、Inbox 处理、成果版本和人工审核记录。换账号、换项目、撤权后再打开旧链接，不能读到旧正文。只在隔离环境做写入和故障演练，不用真实项目发测试消息。
- **工程检查。** 按变更所在仓库执行类型、lint 和相关测试文件，附性能对照及未覆盖项。按 [QA 要求](qa.md)记录证据；截图、日志和链接不含凭据、私人对话或未授权项目内容。
