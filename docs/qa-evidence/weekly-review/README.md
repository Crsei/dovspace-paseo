# 跨月周报 · 从首页草稿到证据复核

[打开交互图册](index.html) · [任务清单](../../dovspace-tasks.md#按设计哲学改造页面) · [设计依据](../../dovspace-design-principles.md) · [交接记录](journey.json) · [测量数据与版本](measurements.json)

2026-12-26，Linux、Node 24.21.0、Chrome 138.0.7204.92、中文浅色、上海时区。比较图来自同一隔离数据库、账号、任务修订、发布和视口。桌面 1440 × 900，手机 390 × 844，缩放 100%。首次交付在 2024 年 2 月 29 日至 3 月 1 日的页面里显示两天，CSV 只有 2 月 29 日。修复后两边都包含这两天，排除 3 月 2 日。

| 画面     | 桌面对照                                                                             | 手机对照                                                                          | 观察                                                    |
| -------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- | ------------------------------------------------------- |
| 首页     | [并排](home-1440.png) · [前](home-1440-before.png) · [后](home-1440-after.png)       | [并排](home-390.png) · [前](home-390-before.png) · [后](home-390-after.png)       | 能从一句话开始，同一任务的待答与失败归并为一行          |
| 任务详情 | [并排](detail-1440.png) · [前](detail-1440-before.png) · [后](detail-1440-after.png) | [并排](detail-390.png) · [前](detail-390-before.png) · [后](detail-390-after.png) | 从四个编号改为先看第 2 条的具体冲突，在原处打开本版文件 |

## A1 · 固定样本

- **首次进入。** 改前首页有开始设置、新建项目与新建任务，缺少单独记录问题的地方。改后直接输入，先保留在这个标签页。回访时核对草稿，打开指定发布时先核对任务和版本。走查由脚本指定目标和步骤，没有招募真人，无法给出独立发现率或用户求助次数。
- **任务与会话。** PM 样本含开发、测试和核查三个会话，开发会话的问题涵盖时区、结束日和输出文件。受控事件分别表示待回答、他人审批与失败。真实 Bots 分派代码和 Workbench 台账使用隔离测试适配器，两次执行分别提供漏日和修复后的应用与 CSV。浏览器关闭离线状态后可恢复草稿，测试成员撤权后原链接和文件读取被拒绝。[撤权后](revoked.png)
- **看板。** 另用相同项目生成器准备三张卡、长标题和末列唯一命中。在独立浏览器上下文冷开 5 次，等到目标卡片可见，中位数 5,567 ms。预热后搜索 30 次，从填写查询到非命中项消失、目标卡片可见并经过两帧，P95 为 126 ms。[末列命中](last-column.png) · [离线](offline.png)。普通 Playwright 标签页会强制焦点，另用独立 Chrome 核实可见、隐藏、恢复三种状态。后台 60 秒观察到 0 个新请求。未据此推断重绘为零。
- **宿主。** [三道问题](chat-questions.png)经前两题到[末题填写](chat-third.png)，另用模拟提供方生成含长段落、表格、代码和 120 组差异的[核查回复](chat-report.png)。[刷新恢复](chat-replay.png)后滚动位置均为 3,577 px。长回复路径主线程用时 1,865 ms，重开 2,245 ms，其中主线程 1,513 ms。两次的布局偏移分别为 0.222 和 0.222。这里包含页面启动工作。纯模型基准重放 2,000 条历史与 200 次增量，近期窗口与全量历史的整批均值分别为 8.35 和 3.96 ms。数字只作基线，A12、A13 独立验收。
- **内嵌 PM。** [改前首页](embedded-home-1440-before.png)与[详情](embedded-detail-1440-before.png)来自独立的改前采样。[改后首页](embedded-home-1440-after.png)与[修复版详情](embedded-detail-1440-after.png)来自本轮审核后的宿主回查。两个阶段数据不同，未混作等条件对照。测量文件中的请求数是每个浏览器页面从创建起的累计值，包含静态资源，滚动值取可滚动元素的最大偏移。

## A16 · 先保存问题，再决定是否共享

在工作区首页离线写下「跨月周报为什么少一天？」。恢复并刷新后文字一致，未选项目可打开工作区创建草稿，返回未创建任务。选择周报项目，选中标题、问题和四条标准，排除末尾私人备注。进入项目创建页后核对范围。手机停在草稿，桌面主动确认一次。数据库新增一项任务，正文不含私人备注。另行验证「复制并打开对话」携带项目并复制原话，粘贴与发送仍由用户决定。

[桌面选段](draft-home-1440.png) · [桌面创建前](draft-review-1440.png) · [窄屏选段](draft-home-390.png) · [窄屏创建前](draft-review-390.png)

## A17 · 一项任务，各自回到原请求

待答和失败同属一项任务。打开[桌面来源](expanded-1440-after.png)或[手机来源](expanded-390-after.png)，首要动作指向提问的原会话。移除待答事件后失败仍在，未轮到本人的审批留在会话区。另用单元测试区分同号跨工作区任务、同号跨项目任务及未绑定会话。通过首页进入个人概览，个人分配与可见项目范围分开。

## A24 · 核对原件与补测

从第 2 条打开[原件对照](check-1440-after.png)，核对 URL 中的发布 ID、版本和证据 ID，重开后[编辑中的补测单](retest-1440-after.png)仍保留追加文字。另用 503 模拟[证据读取不全](partial.png)。对照[手机核对](check-390-after.png)和[手机草稿](retest-390-after.png)，未确认不发送。桌面确认后只产生一条指向首次发布的补测评论。两份独立发布均为 v1。在项目详情和工作区详情分别切回旧发布，检查只读、冲突、浏览器后退、发布选择与焦点。

## 跨页验收与范围

[收件箱](inbox.png)中打开原提及，测试成员答复采用上海时区并包含 3 月 1 日。再次读取确认回复人和任务修订。修复版提交后由隔离账号在[正式审核表单](review-confirm.png)核对四项，服务端回读审核指向这次提交，结论为 `passed`。从故事打开明确引用的首次交付，再[返回原章节](story-return.png)。未替真实项目成员签核。受控 Agent 状态变化与 Inbox 中实际写入的测试评论分开验证。

主对照采用中文浅色。补充检查了英文深色的[桌面首页](home-dark-1440.png)、[桌面详情](detail-dark-1440.png)、[手机首页](home-dark-390.png)和[手机详情](detail-dark-390.png)。两种宽度都用键盘展开待办、打开原件并定位证据冲突。

图册展示工作区构建。3224 的在用版本保留独立故事页和一步审核表单，单独移植本批改动后，使用另一套隔离数据在桌面宽度[复验相同流程](release-journey.json)。两次均回读到首版失败、修复版通过、正式审核通过和撤权生效。[3224 发布校验](release.json)覆盖 927 个构建文件，保留旧静态资源，切换入口后新浏览器可以打开登录页。3225 和 8081 的入口未变。没有在真实项目中创建任务或签核。

未调用真实模型或生产 CI，未测试桌面客户端、iOS 和 Android 真机、跨设备推送。宿主会话沿用 Agent Chat，未改动统一持久化方案。

## 复现

以 Paseo `e878fcc22` 和 PM `6b8cb61e` 为起点，均包含未提交改动。版本文件记录入口摘要、工作树状态摘要和相关源文件摘要。精确还原需要对应工作树或留存构建，不能只用这两个提交号。

1. 用 Node 24 在 PM 的 `apps/web` 将两个阶段分别构建到独立空目录。使用 `DOVSPACE_ISOLATED_CHECKS=1 PM_ENABLE_LAB=false node_modules/.bin/vite build --outDir <绝对路径>`。另从 Paseo 的 `packages/app` 导出 Expo Web。三个环境变量分别指向含 `index.html` 的目录。Chrome 与 Docker PostgreSQL 16 只使用隔离账号、临时端口和一次性数据库。
2. 在 Paseo 根目录运行[交接验收](../../../scripts/pm/verify-delivery.mjs)与[页面检查](../../../scripts/pm/weekly-pages.mjs)。输出目录用 `WB_OUT` 指定。不要把真实账号或工作目录接入夹具。

```sh
export WB_ORIGINAL=/path/to/before WB_CURRENT=/path/to/after WB_PASEO=/path/to/paseo
WB_WEEKLY=1 WB_OUT=/tmp/weekly-check node scripts/pm/verify-delivery.mjs
WB_BOARD=1 WB_OUT=/tmp/weekly-board node scripts/pm/weekly-pages.mjs
WB_HIDDEN_ONLY=1 WB_OUT=/tmp/weekly-visible node scripts/pm/weekly-pages.mjs
WB_EDGES=1 WB_ORIGINAL="$WB_CURRENT" WB_OUT=/tmp/weekly-edges node scripts/pm/weekly-pages.mjs
```

3. 宿主单独运行[三题与长回复用例](../../../packages/app/e2e/browser/weekly-baseline.spec.ts)和[流式基准](../../agent-stream-performance.md#measuring)。本次浏览器用例用临时端口托管上一步的 Expo 导出，指向隔离测试守护进程。仅运行目标文件。
4. 单独复验仍使用一步审核表单的 3224 发布副本时，在新终端运行以下命令。`WB_CURRENT` 指向静态构建副本，所有操作仍使用一次性数据库。

```sh
WB_RELEASE_FORM=1 WB_QUICK=1 WB_WEEKLY=1 WB_CURRENT=/path/to/release-copy \
  WB_OUT=/tmp/weekly-release node scripts/pm/verify-delivery.mjs
```
