# 正式 Workbench · 六阶段验证

[打开截图对照](index.html) · [原计划](../../workbench-experience.md) · [使用指南](../../workbench.md#生成展示) · [入口校验](deployed.json)

2026 年 12 月 27 日在 Linux 上验证。Paseo 基于 `105d53142`，PM 基于 `6b8cb61e`，均含工作树改动。桌面 1440 × 900，窄屏 390 × 844。截图使用隔离项目，真实账号的页面和私有回执未收录。表中时间为本机当晚首次通过相应验证的时间，后续修正按下方复验记录归档。

| 阶段           | 能做什么                                                     | 截图与结果                                                                                                                                                                                              |
| -------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P0.1 · 20:24   | 默认把本版可操作内容放在主区。保留任务原链接和版本。         | [桌面改前](p01-reader-1440-before.png) · [改后](p01-reader-1440-after.png) · [窄屏改前](p01-reader-390-before.png) · [改后](p01-reader-390-after.png)                                                   |
| A1、A2 · 20:24 | 任务卡可查完整标题与标准，缩略预览可展开。                   | [悬停任务卡](p01-task-1440-after.png) · [触屏展开](p01-task-390-after.png) · [完整预览](p01-preview-1440-after.png)。验证 Shift+Tab、Esc、点击和原链接。                                                |
| P0.2 · 20:28   | 按当前修订生成候选，有冲突可改选。                           | [自动找到应用](p02-match-1440-after.png) · [缺件](p02-missing-390-after.png) · [数据图表](p02-draft-390-after.png)。错版输入清除候选。                                                                  |
| P0.3 · 20:38   | 确认后上传、登记、发布，在原任务核对回执并打开原件。         | [确认前](p03-confirm-390-after.png) · [响应丢失](p03-unknown-1440-after.png) · [回读](p03-readback-1440-after.png) · [新文件](p03-posted-390-after.png)。中断后仅创建一份评论。                         |
| P1.1 · 20:38   | 离线重放、协作、性能、架构展示。                             | [请求样本](p11-api-390-after.png) · [时间线](p11-timeline-1440-after.png) · [同条件样本](p11-perf-390-after.png) · [架构](p11-graph-390-after.png)。接口样本在本地匹配 200 与 400，切说明返回保留参数。 |
| P1.2 · 20:43   | 多入口阅读、触屏、键盘、全屏与返回。                         | [独立 PM](p12-pm-light-1440-after.png) · [Paseo 内嵌](p12-embedded-dark-390-after.png) · [Electron 45](p12-electron-1440-after.png)。原生端尚缺真机。                                                   |
| P2 · 20:44     | 账号在本浏览器选择一个项目试点。关闭生成与调整首屏互相独立。 | [统计](p2-metrics-390-after.png) · [停用](p2-disable-1440-after.png) · [回退](p2-fallback-390-after.png)。确认可返回试用，复开生成和清空计数。                                                          |

## P0.2 材料校验

[选型与发布测试](../../../scripts/pm/verify-workbench-experience.mjs)配合 PM 的 `experience/delivery-draft.test.ts`。八类各核对成功、缺件、错修订，另验同 ID 不同范围、采集条件不匹配和敏感字段、多意图、正文任务引用边界，共 28 项。缺件不把同任务其他版当成本版。首轮进入浏览器时发现卡片附带内部标记，已从展示层去掉。原始源码仍能核对。

[只读 CLI](../../../scripts/pm/workbench-candidate.mjs)复用 Web 的选型、校验与卡片解析。在原项目对同一任务修订分别得到缺材料和带工时图表的草稿，未发布。执行者可提供已登记、同一目标的 `dovspace.check.v1`、`pm-display/viewport@1` 材料。已确认的共享数据也可从 `dovspace.presentation.v1` 记录中的 `taskRevision` 与 `material` 读取。缺乏真实执行依据时，用表单导入供核对的数据，不为生成展示而编造证据。真实模型和外部 API 未参与这些测试。

## P0.3 同任务复验

[流程脚本](../../../scripts/pm/verify-delivery.mjs)在隔离 PostgreSQL、PM API、Worker、Bots 协作和受控执行适配器中完成。[记录](journey/journey.json)含一次受理派发、收件箱时区答复、两个独立 v1、补测请求、正式提交、审核及章节引用。首版画面含两天而 CSV 漏掉 3 月 1 日，修复版包含首尾两天且排除次日。浏览器完成测试账号的审核表单。真实项目没有被修改或签核。

[首版冲突](journey/evidence-1440-after.png) · [补测草稿](journey/retest-390-after.png) · [复验](journey/recheck-1440-after.png) · [原版回查](journey/first-failure.png) · [审核](journey/review-confirm.png) · [故事返回](journey/story-return.png) · [撤权](journey/revoked.png)

## P1.2 和 P2 的边界

- Chrome 138 分别检查独立与内嵌、中文浅色与英文深色、桌面与手机视口，共八组。使用真实 PM Web 构建和隔离账号。Chrome 早期偶发未附着到内层沙箱，按停止和重开处理，完整复验通过。Electron 用[独立窗口](../../../scripts/pm/workbench-electron.cjs)加载同一 Web 包，未替换已安装客户端。
- 移动入口保留 `pmPath` 中的发布、版本和返回地址。三项定向测试覆盖合法链接、拒绝不安全地址与普通入口。未连接 iOS 或 Android 真机，触屏仿真不能验证系统浏览器接管。
- 统计默认关闭。每次生成器打开按推荐种类计入分母，发布后计入采用数。另记缺件、授权问题、恢复与用户选择的未采纳原因。首次操作按阅读器挂载至首次内容操作的时间统计，包含思考时间。只在浏览器保存汇总，不含标题、任务 ID、文件和会话。未采集真实成员的使用数据。
- 正式项目使用专用 Chrome 只读复核已有 TASK-051 v1 卡片、原任务地址、文件摘要、授权运行、全屏与重置。原发布未绑定的历史修订继续提示未知。会话与持久化仍沿用当前 Agent Chat 机制。

## 交付检查

浏览器在 1440 和 390 像素宽度逐一切换图册的阶段、操作和视口。每次都能加载全部 80 张原图，页面没有横向溢出。图册按交互状态归类，点选「P0.1 → 悬停与点按」可以直接对照任务卡与缩略图的展开效果。

Paseo 的类型检查和 lint 通过。PM 两个候选的 Web 类型检查、相关文件 ESLint 和导入边界检查通过。契约核对覆盖 118 种命令载荷和 193 条路径，未改动 PM 写入协议。PM 的 28 个生成与任务引用用例、Paseo 的 3 个原生链接用例均通过。

## 从点击发布到可以运行

用同一份隔离周报在 3225 对应的原版和新版之间交替。每次都使用新的 Chrome 浏览器上下文，关闭动效，先打开最近发布。从点击标题计时，直到有大小的静态框和可用的运行按钮同时出现，再取下一帧。排除首次预热，保留每组 20 次。表中为中位数和 P95，单位为毫秒。不含打开项目的耗时、用户阅读时间或启动脚本的耗时。

| 视口       | 改造前      | 最终版本    |
| ---------- | ----------- | ----------- |
| 1440 × 900 | 447.5 / 474 | 439 / 468   |
| 390 × 844  | 416 / 436   | 418.5 / 460 |

[首次样本](timing-initial.json)中，桌面和窄屏中位数分别升至 699 和 666.5 毫秒。检查加载资源时发现试用网页还会引入 Markdown 渲染器。改为打开说明再加载后，[第一轮复测](timing-interim.json)写完数据后进程被终止。表格使用随后完整退出的[独立复测](timing.json)。窄屏 P95 比改造前增加 24 毫秒，桌面减少 6 毫秒。各轮受共享主机负载影响，结果仅代表本组样本。

窄屏有一次上传后已读回发布，点「打开本版」出现加载错误。保留错误画面后以相同发布步骤复测，多次在新隔离库中通过，未再次出现，根因尚未确认。单独诊断时记录到隔离环境的会话事件接口返回 404，并在另一轮捕获临时数据库并行启动时 Chrome 的 ERR_NETWORK_CHANGED，页面提供了「重新读取」。上述两条线索都不足以推断首次失败原因。隔离数据库分组顺序启动并复验。组合执行时还发现测试在已有更新发布的历史版本寻找生成按钮。将试点开关验证移至写入新版本之前，保留旧版只读限制。

## 构建和复现

独立入口使用不同的页面版本。先分别复建原版并核对每个文件。最后一轮保留旧哈希资源和上一版入口。未重启服务，未改变数据库或运行中的 Agent。以上均为本机部署，外部分发仍受 PM 的 ARTIFACT-NOTICES 限制。

| 本机版本               | 3224           | 3225 与 8081   |
| ---------------------- | -------------- | -------------- |
| 原版                   | `72cbfb12e1c7` | `244f8035cedb` |
| 初次切换               | `c7265f557366` | `36eb90146e9b` |
| 移除卡片内部标记       | `2e0cd6e1d844` | `ca28b6d171f3` |
| 按需读取说明和窄屏图钉 | `005155b6c9dc` | `65b5653350f8` |

本页的 80 张截图覆盖[统一页面与内嵌](p01-p02-p03-p11-p12-p2.json)、[经典布局](classic/p12-p2.json)、[Electron 窗口](electron.json)与[同任务业务流程](journey/journey.json)。最后一项用了完整开发工作树构建 `f6e3a9e2aa5e`。前三项已用最终版本更新。另保留[首轮界面记录](p01-p02-p03-p11-p12.json)、[经典入口](classic/p2-p12.json)、[桌面与回退](electron-p2.json)、[卡片清理复验](p02-p11.json)。

需相邻 PM、Workbench、Bots 仓库、Node 24、Chrome、Docker、对应版本的 PM Web 和 Paseo Web 导出。以下命令不会登录真实项目。每组使用新的隔离数据，不能复用真实 PM 的 Cookie。

```sh
export WB_CURRENT=/path/to/pm-web WB_PASEO=/path/to/paseo-web
WB_ORIGINAL=/path/to/previous-web node scripts/pm/verify-workbench-experience.mjs p01 p02 p03 p11 p12 p2
WB_ORIGINAL=/path/to/previous-web node scripts/pm/verify-workbench-experience.mjs timing
node scripts/pm/verify-workbench-experience.mjs p12 p2
WB_ELECTRON=/path/to/electron xvfb-run -a node scripts/pm/verify-workbench-experience.mjs electron
node scripts/pm/verify-delivery.mjs
```
