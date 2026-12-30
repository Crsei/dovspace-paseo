# 跨月周报 · 从同名项目找到原任务

[前后对照图册](index.html) · [任务清单](../../dovspace-tasks.md#按设计哲学改造页面) · [设计原则](../../dovspace-design-principles.md) · [上轮连接与账号](../weekly-access/README.md)

先找到 1 月 2 日到期的「周报导出 · 产品」，再从空日历找回原任务。默认界面显示项目编号、完成数、依赖与下一步。常用视图可以固定。要和服务端逐项对照时，再切到专业模式复制原文。

2026-12-26，Linux、Chrome 138、Node 24.21.0、上海时区。桌面为 1440 × 900，手机为 390 × 844 浏览器视口。九组前后对照使用同一隔离工作区的 20 条记录，前后修订一致。[50 张页面记录](planning.json)均无整页横向溢出。表格仍可在内部横向滚动。图册末尾的交付流程另用新建任务。

| 场景     | 桌面                      | 手机                     | 观察点                          |
| -------- | ------------------------- | ------------------------ | ------------------------------- |
| 项目首页 | [对照](projects-1440.png) | [对照](projects-390.png) | 同名项目显示编号，常显排序方向  |
| 项目菜单 | [对照](menu-1440.png)     | [对照](menu-390.png)     | 项目页面、任务视图和固定入口    |
| 全部对象 | [对照](views-1440.png)    | [对照](views-390.png)    | 4 个里程碑、6 个项目、10 个任务 |
| 保存视图 | [对照](saved-1440.png)    | [对照](saved-390.png)    | 范围、状态、前置任务            |
| 树形图   | [对照](tree-1440.png)     | [对照](tree-390.png)     | 不同状态的子任务归在同一父项下  |
| 关系图   | [对照](graph-1440.png)    | [对照](graph-390.png)    | 依赖总数、节点状态              |
| 我的任务 | [对照](mine-1440.png)     | [对照](mine-390.png)     | 个人范围及下一步                |
| 日历     | [对照](month-1440.png)    | [对照](month-390.png)    | 空月里的 4 条未完成任务         |
| 时间线   | [对照](timeline-1440.png) | [对照](timeline-390.png) | 当前时段、未排期、范围外        |

## A20 · 按截止日期比较

1. 两端都从项目首页点一次「按截止日期」。[桌面](due-1440-after.png)和[手机](due-390-after.png)的第一张卡片都是 PRJ-001，已完成 1/5。切到最晚在前，首项变为同名的 PRJ-002。无日期的 PRJ-003 和 PRJ-006 在末尾。
2. 顶栏搜索全局，侧栏定位项目，列表输入框只筛选当前结果。筛选「周报导出」后切到[列表](rows-390-after.png)，进入项目再返回仍保留搜索、视图和最早在前。检查收藏、仅显示收藏、取消收藏及归档筛选。在隔离 PM 实际[归档](archive.png)并恢复 PRJ-006。
3. 用 108 个项目、324 条任务复测连续搜索。每格各取 30 次，按输入至匹配结果绘制耗时排序取第 29 个值。下表是桌面浏览器的 P95，单位为毫秒。[240 次原始数据](performance.json)只覆盖卡片和列表。内嵌列表增加 8 毫秒，四组都低于[建议目标](../../dovspace-tasks.md#projects-性能)的 200 毫秒。冷开、浏览、摘要和真机性能未在本批重测。

| 入口          | 卡片改前 | 卡片改后 | 列表改前 | 列表改后 |
| ------------- | -------: | -------: | -------: | -------: |
| 独立 PM       |       80 |       67 |      111 |       88 |
| Paseo 内嵌 PM |       69 |       66 |       90 |       98 |

## A21 · 项目去向与任务视图

桌面保留项目文字入口，手机菜单分成 6 个项目页面与 7 种任务视图。两端在列表中点「固定列表」，搜索「核实导出边界」，切到[看板](filtered-390-after.png)、日历，再点星标列表。关键词与目标任务 TASK-003 仍在。固定只在当前标签页、账号、工作区成员版本及项目内有效。

[边界检查](edges.json)从旧链接 `?tab=tree&entity=TASK-002` 和 `?tab=dependencies&entity=TASK-002` 打开指定任务。用 [Workbench 侧栏的路由函数](rail.json)往返核对概览、工作台、任务列表、知识库，并检查故事与成果归入工作台。未改动插件侧栏。交付流程另外实际打开[旧成果链接](legacy-display.png)并比对发布和任务编号。

## A22 · 读懂对象与核对修订

「周报核对」只含 PRJ-001 的 5 条任务。自动模式说明范围与 1 条前置依赖。自定义状态「等待复核」按配置显示。TASK-002 的前置任务为 TASK-003，单查后者显示[无前置任务](independent.png)。

切换到专业模式，选择 TASK-002。[桌面](inspect-1440-after.png)和[手机](inspect-390-after.png)都实读剪贴板，逐字比较编号、原始状态 `weekly_check` 与服务端完整修订。切换模式和[英文界面](language.png)时，查询串、选中的任务与记录修订未改变。另用[英文深色模式](dark.json)检查两种宽度各 8 个页面，示例见[手机日历](month-390-dark.png)和[桌面表格](views-1440-dark.png)。

## A23 · 从空日历返回任务

项目有 5 条任务，已完成的 1 条不进入未完成日程。12 月当前时段为 0。[未排期](unscheduled-390-after.png)展开 TASK-001、002、003。范围外的 TASK-004 从 2024-02-29 跨至 03-01，点日期可定位。日历按截止日显示，时间线按区间是否相交判断。

两端选中[周六 3 月 2 日](weekend-390-after.png)，输入「周报」，打开 TASK-004，返回[原月份和筛选](returned-390-after.png)。此时范围内 1 条、未排期 2 条、已过滤 1 条。清空筛选后从未排期打开 TASK-001，返回仍在 3 月。时间线也能展开同一组 3 条任务。注入一条读取错误时显示[日程未读全](partial.png)。整个查看过程未改写任务日期。

## 跨月周报闭环

1. 从[首页问题](draft-home-1440.png)进入[任务草稿](draft-review-390.png)，只在桌面确认创建一次。按截止日期进入 PRJ-001，从[日历未排期](source-planning.png)打开原任务。用[入口记录](origin.json)和[交付回执](journey.json)核对工作区、项目、任务和修订。
2. Bots 先讨论，再确认一次派发。通过[收件箱](inbox.png)答复按上海时区计算，含 3 月 1 日。从[手机首页](home-390-after.png)回到[任务详情](detail-390-after.png)。
3. 首版页面有 2 月 29 日与 3 月 1 日，导出的 CSV 只有前一天。从第 2 条验收标准打开[原件](check-1440-after.png)，手机查看[补测草稿](retest-390-after.png)，桌面发送补测评论。修复版 CSV 包含首尾两天，排除 3 月 2 日。
4. 两份发布都叫 v1，按发布 ID 和证据 ID 分别回查。工作区和项目详情均能重新打开首版。第二份经[四项审核](review-confirm.png)后回读为 `passed`。从[故事板](story.png)查看首版并[返回原章节](story-return.png)，从[内嵌 PM](embedded-detail-1440-after.png)核对修复版。[撤权后](revoked.png)页面不再显示项目，原文件请求被拒绝。

## 构建、发布与范围

- [构建指纹](builds.json)区分工作区改前、改后、合入并行改动后的复测及 3224 的独立版本。两仓均有未提交修改。图册展示工作区构建，侧栏等处包含并行 UI 更新。之后再次构建，另留[双端操作记录](current-planning.json)、[新建任务修订](current-origin.json)与[完整交付复验](current-journey.json)。
- 3224 使用独立的静态发布版本，保留原来的项目卡片、独立故事页和一步审核。按当前可用源码和构建配置逐个比对原资源，移入本批修改后，用同一份候选产物完成[双端操作](release-planning.json)、[特殊情形](release-edges.json)与另一套隔离数据库的[入口核对](release-origin.json)和[交付审核](release-journey.json)。该版本用浏览器返回项目列表，没有工作区版的「仅显示收藏」快捷键。另见发布副本的[桌面排序](release-due-1440.png)、[手机菜单](release-menu-390.png)、[桌面视图](release-views-1440.png)及[手机日历](release-month-390.png)。
- 绑定旧链接的复验发现，发布副本原有跳转只保留返回地址。补齐对象、查询和哈希后，两个旧入口均能直接打开 TASK-002。手机曾在收起未排期弹层后立即定位超时，脚本改为等待关闭完成，再验证跳转和返回。
- [发布记录](release.json)核对 964 个文件，新增 119 个资源，保留旧文件，原子切换入口。只读检查 3224 的入口资源及两种宽度的公开登录页。本次 Web 发布未重启后端，未替换 3225 或 8081 的 PM 页面。
- 页面比较与交付演练分开使用隔离数据。任务写入、审核及撤权走隔离 PM 服务和 PostgreSQL。执行使用确定性测试适配器，读取不全由受控响应模拟。未操作真实项目，未接入真实模型，未测 Electron、iOS、Android 真机及真人无提示发现率。

## 复测

按[周报构建说明](../weekly-review/README.md#复现)准备两个 PM Web 构建、Expo Web、Chrome 和隔离数据库。使用[页面脚本](../../../scripts/pm/weekly-planning.mjs)及[交付脚本](../../../scripts/pm/verify-delivery.mjs)。页面脚本只向临时工作区写样本，交付脚本先从首页建原任务。

```sh
export WB_CURRENT=/path/to/pm-after
WB_ORIGINAL=/path/to/pm-before WB_OUT=/tmp/planning-pairs node scripts/pm/weekly-planning.mjs
PLAN_EDGES=1 WB_OUT=/tmp/planning-edges node scripts/pm/weekly-planning.mjs
PLAN_DARK=1 WB_OUT=/tmp/planning-dark node scripts/pm/weekly-planning.mjs
WB_WEEKLY=1 WB_PLANNING=1 WB_PASEO=/path/to/expo-web \
  WB_OUT=/tmp/planning-journey node scripts/pm/verify-delivery.mjs
```

复测本次 3224 的静态副本时，令 `WB_CURRENT` 指向该副本。页面脚本增加 `WB_RELEASE_FORM=1`。交付脚本使用 `WB_WEEKLY=1 WB_PLANNING=1 WB_RELEASE_FORM=1 WB_QUICK=1`，不加载 Expo Web。

Paseo 的类型检查与 lint 通过。PM Web 工作区和发布副本的类型检查和受影响文件 lint 通过。项目列表、讲解模式、看板控制、任务集合与日程 5 个测试文件共 29 项通过。图册在两种宽度逐组检查了图片解码、键盘切换与整页宽度。
