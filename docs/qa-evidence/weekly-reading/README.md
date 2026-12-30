# 跨月周报 · 查到约定，找到原件，核对谁改了什么

[前后对照图册](index.html) · [任务清单](../../dovspace-tasks.md#按设计哲学改造页面) · [设计原则](../../dovspace-design-principles.md) · [上轮项目与日程](../weekly-planning/README.md)

搜索「结束日」能找到团队决定，打开首次交付的 CSV 能回到第 2 条验收标准，动态里能看懂谁采纳了哪个方案。需要追溯时，版本、原事件和命令编号都可以核对。

2026-12-27，Linux、Node 24.21.0、Chrome 138，上海时区。桌面视口 1440 × 900，手机视口 390 × 844。前后图来自两个工作区构建，用同一套[隔离数据](sources.json)和相同权限。[改前 20 个状态](reading-before.json)、[改后 36 个状态](reading-after.json)、[英文深色 20 个状态](reading-dark.json)均无整页横向溢出。图册的故事与返回步骤使用独立交付演练中等待正文加载完毕的截图。文件表格允许内部横向滚动。

| 页面       | 桌面                       | 手机                      | 观察点                     |
| ---------- | -------------------------- | ------------------------- | -------------------------- |
| 知识库检索 | [对照](search-1440.png)    | [对照](search-390.png)    | 结束日、来源、草稿与必读   |
| 文档集合   | [对照](documents-1440.png) | [对照](documents-390.png) | 搜索位置、外部目录管理     |
| 进入知识库 | [对照](library-1440.png)   | [对照](library-390.png)   | 最近更新与目录             |
| 共享纪要   | [对照](notes-1440.png)     | [对照](notes-390.png)     | 带着关键词切换             |
| 文件卡片   | [对照](files-1440.png)     | [对照](files-390.png)     | 上传人、版本和对应交付     |
| 文件列表   | [对照](rows-1440.png)      | [对照](rows-390.png)      | 从交付名称打开原文件       |
| 历史文件   | [对照](preview-1440.png)   | [对照](preview-390.png)   | 当时的任务、证据与文件内容 |
| 项目活动   | [对照](activity-1440.png)  | [对照](activity-390.png)  | 提议、采纳、评论的对象     |
| 活动详情   | [对照](record-1440.png)    | [对照](record-390.png)    | 按中文筛选，逐项核对命令   |
| 工作区动态 | [对照](feed-1440.png)      | [对照](feed-390.png)      | 同一动作名、操作者与项目   |

## A25 · 从结束日找到共享资料

- 在工作区文档选择 PRJ-001。默认先检索和浏览最近内容。「文档来源设置」仍可管理外部目录。输入「结束日」，正文含这个词的《跨月导出的核对步骤》可以命中。搜索只读已授权 PM 文档正文，外部目录沿用已读的名称与路径。
- 用同一关键词查决定和纪要。四条检索结果包括一份 PM 文档、一条必读决定、一份草稿和一篇明确共享的纪要。草稿不计为必读。共享纪要使用故事板既有规则，要求生效、允许 Agent 读取、自有正文和明确共享标记。
- 切到共享纪要，打开《跨月周报的日期约定》，从[共享故事](flow-story-390.png)返回后[手机关键词](restored-390-after.png)与[桌面关键词](restored-1440-after.png)仍是「结束日」。沿用当前标签页内按账号、工作区、成员版本和项目隔离的查询记录。会话与持久化仍沿用 Agent Chat 的既有方式，统一设计待确认。
- 用隔离执行器中未共享的会话原句检索。允许公开条目按相似关键词命中，逐一验证结果属于获准读取的知识目录、正文没有该句。检索和阅读期间页面没有请求会话详情，知识接口仅出现只读操作。另查不匹配的独立词，出现[空结果](private-390-after.png)。未访问真实私聊。

## A26 · 从历史文件回查交付

同名的两份 `weekly.csv` 分别属于首次交付与复验版，两次发布都叫 v1。在首份文件上另加一个没有发布的文件 v2。界面按交付正文的明确引用匹配文件版本，证据还要匹配同一工作区、项目、任务和文件版本。文件版本和发布版本独立。

1. 通过文件卡片或列表中的首次交付打开文件 v1，进入 TASK-001 后返回，再点「核对此版证据」。核对[第 2 条冲突](evidence-390-after.png)的任务、发布、版本、证据标识。浏览器返回仍为[原文件 v1](file-return-390-after.png)，日期只含 2 月 29 日。
2. 主动切到[未发布的文件 v2](unlinked-390-after.png)，没有关联交付。打开另一份[复验版 CSV](second-390-after.png)，只出现第二次发布的证据，2 月 29 日和 3 月 1 日两行均可见。两份文件的预览分别检查可见高度。
3. 模拟[交付暂时不可读](incomplete.png)时文件仍可核对，重试[恢复原关联](recovered.png)。[失效版本](missing.png)与[错项目链接](wrong-project.png)不打开其他版本。

## A27 · 核对提议和采纳

项目活动与工作区动态共用动作名称。读取同项目有权查看的变更标题，按评论标识回查所属任务。列表显示「提出了变更 · 跨月日期范围」「采纳了方案 · 跨月日期范围」「评论了 · 周报导出支持跨月日期范围」。采纳产品方案和正式审核分别记录。

按「采纳了方案」筛选并按 Enter，原事件 `ProductChange:approved`、精确时间、命令编号与隔离服务相符。关闭后焦点回原行。[工作区的原始记录](raw-1440-after.png)与项目活动使用同一命令。未识别的[未来事件](unknown.png)保留原值。变更详情[读取失败](object-unavailable.png)时只显示已知对象类型。仅有变更流元数据时不补造命令编号。

## 跨月周报闭环

[首页草稿](draft-review-390.png)确认创建一次。用项目和日历[未排期入口](source-planning.png)打开原任务，核对[入口修订](origin.json)。Bots 先讨论再派发，从[收件箱](inbox.png)答复上海时区并包含结束日。

首版页面两天，CSV 漏了 3 月 1 日。手机查看[补测草稿](retest-390-after.png)，桌面发送一次。修复版补齐两天且排除 3 月 2 日，再核对两份同名 v1。在[四项审核](review-confirm.png)后回读 `passed`。从[故事板](story.png)回查首版并[返回原章节](story-return.png)，同时检查[旧成果入口](legacy-display.png)及 [Paseo 内嵌详情](embedded-detail-1440-after.png)。

本轮接着用同一任务和两次交付核对 A25–A27。分别比对[交付回执](journey.json)、[资料、文件与活动标识](flow-sources.json)。测试成员[撤权](revoked.png)后，重新打开旧文件、知识条目和活动页均无法读取项目内容，原文件 API 拒绝访问。独立前后对照与端到端演练使用不同临时数据库，各自按标识核对。

## 构建与验证范围

- [构建记录](builds.json)列出两仓提交基线、入口与文件指纹。两仓均有未提交修改。使用隔离 PostgreSQL 16、PM 服务和受控执行器。提交、采纳、评论、审核、权限变更都只发生在临时工作区。未调用真实模型，未改动真实项目。未测 Electron、原生 iOS、Android 真机或真人无提示发现率。
- [工作区边界检查](edges.json)和[发布副本边界检查](release-edges.json)另覆盖[加载](loading.png)、[离线](offline.png)与[恢复](back-online.png)。故障和新事件由受控响应注入。中途遇到浏览器网络变更和加载超时。发布副本一次注入读取错误后等待提示超时，另在独立隔离工作区重跑故障分支。按实际修订与阶段构造产品提议，避免沿用示例中的固定「进行中」。文件弹窗已修正窄屏内容被压缩的问题。
- PM Web 工作区与发布副本构建、类型检查及受影响的 lint 通过。项目动态、文件引用、文档检索、交付模型 4 个文件共 53 个定向测试通过。Paseo 类型检查与 lint 通过。图册检查图片解码、键盘切换与两种宽度。
- [3224 记录](release.json)对应在用的独立静态版本。发布前检测到网关切换，按新版本重新构建并复验。对照部署清单保留当前法律说明、独立故事页、原有审核表单及旧指纹资源。候选产物在隔离环境验证[双端页面](release-pages.json)、[文件与活动标识](release-page-sources.json)、[关联记录](release-flow-sources.json)和[周报回执](release-journey.json)。示例有[桌面动态](release-activity-1440.png)、[手机文件](release-preview-390.png)、[手机共享故事](release-story-390.png)。公共入口只读检查页面和资源。此次未重启后端，未替换 3225 和 8081 的 PM 页面。

## 性能复测

[原始数据](performance.json)按页面分别新建 Chrome 上下文，1440 × 900，每版各跑 3 次，交替次序，取导航开始到第一条内容显示后两帧的毫秒中位数。用首条知识、指定 CSV 预览内容和首条活动作为测量点。延后读取的关联信息单独做交互检查。样本量小，结果仅描述这次隔离运行。

| 页面     | 改造前 | 改造后 | 变化 |
| -------- | -----: | -----: | ---: |
| 知识库   |   1828 |   1820 |   −8 |
| 文件预览 |   3299 |   3431 | +132 |
| 项目活动 |   3080 |   3212 | +132 |

## 复测入口

按[构建说明](../weekly-review/README.md#复现)准备 PM Web 前后版本、Expo Web、Chrome 和隔离数据库。[页面脚本](../../../scripts/pm/weekly-reading.mjs)负责对照和边界用例，[交付脚本](../../../scripts/pm/verify-delivery.mjs)负责跨页交接。

```sh
export WB_CURRENT=/path/to/pm-after
WB_ORIGINAL=/path/to/pm-before WB_OUT=/tmp/reading-pairs node scripts/pm/weekly-reading.mjs
READ_EDGES=1 WB_OUT=/tmp/reading-edges node scripts/pm/weekly-reading.mjs
READ_PERF=1 WB_ORIGINAL=/path/to/pm-before WB_OUT=/tmp/reading-perf node scripts/pm/weekly-reading.mjs
WB_WEEKLY=1 WB_PLANNING=1 WB_READING=1 WB_PASEO=/path/to/expo-web \
  WB_OUT=/tmp/reading-flow node scripts/pm/verify-delivery.mjs
```

对 3224 静态副本使用同一交付脚本，设置 `WB_CURRENT` 为副本目录，移除 `WB_PASEO`，另加 `WB_RELEASE_FORM=1 WB_QUICK=1` 检查桌面审核。
