# Workbench P0 · 从试用到复验

[前后对照和交接截图](index.html) · [开发清单](../../dovspace-tasks.md#workbench-与-storyboard) · [操作和证据格式](../../workbench.md#试用与补测)

2026-12-26，在 Linux Chrome 138.0.7204.92、简体中文、浅色、Asia/Shanghai 下核对。桌面 1440 × 900，手机为浏览器 390 × 844 模拟。每组来自同一隔离数据库、同一任务、同一发布与相同操作阶段。主图为开发工作树，3224 组保留该入口原有的三栏布局。各组左边改前、右边改后。

| 原清单          | 验收结果                                                                                                                    | 桌面                           | 手机                          | 本机 3224 版本                                                           |
| --------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | ----------------------------- | ------------------------------------------------------------------------ |
| R1 指定版本试用 | 初始为静态沙箱，显式运行后改日期，往返核对和说明仍保留输入。切到另一份同为 v1 的发布需重新授权                              | [对比](experience-desktop.png) | [对比](experience-mobile.png) | [桌面](3224/experience-desktop.png) · [手机](3224/experience-mobile.png) |
| R2 业务结果     | 界面有两天，CSV 只有 2 月 29 日。第 2 项标出冲突并保留原件。缺文件、错项目、失效修订和无关联观察有定向测试                  | [对比](evidence-desktop.png)   | [对比](evidence-mobile.png)   | [桌面](3224/evidence-desktop.png) · [手机](3224/evidence-mobile.png)     |
| R3 补测请求     | 先选第 2 项，核对后取消并放弃。再选第 2、3 项，草稿没有第 1、4 项。模拟服务端已提交、客户端未收到响应，按原回执找回唯一评论 | [对比](retest-desktop.png)     | [对比](retest-mobile.png)     | [桌面](3224/retest-desktop.png) · [手机](3224/retest-mobile.png)         |
| R4 原版回查     | 修复版包含 2 月 29 日、3 月 1 日，排除 3 月 2 日。可从请求打开指定首版和原评论。截图在正式审核前采集                        | [对比](recheck-desktop.png)    | [对比](recheck-mobile.png)    | [桌面](3224/recheck-desktop.png) · [手机](3224/recheck-mobile.png)       |

## 同一任务的记录

[隔离记录](journey.json)保存任务、修订、讨论、派发、会话、两次执行、发布、文件、证据、补测评论、审核与故事引用的标识。两次交付分别发布为 v1，以发布 ID 区分。环境销毁后这些 ID 仅供对照。

- Bots 使用真实的 TeamRooms、TeamDispatch 和 Workbench 本地台账。仅讨论没有派发，重复发送同一派发只启动一次。受控测试适配器代替模型与主机执行，浏览器运行两份隔离周报应用，分别对照表格和生成的 CSV。模拟回执中断并核对台账。未调用真实模型或在运行中的主机启动会话。
- [收件箱](inbox.png)打开原提问，隔离成员确认上海时区，脚本按同任务读回答复。历史链接打开[首版失败](first-failure.png)，无编辑选项。通过[浏览器操作审核表单](review-confirm.png)，隔离账号核对四项并在服务端写入当前正式提交的审核记录。未在真实项目代用户签核。
- [故事引用](story.png)打开首版后[返回原章节](story-return.png)。[Paseo 内嵌页](embedded.png)从修复版回查[首次失败](embedded-first.png)。[撤权后重新打开](revoked.png)不能查看正文，文件接口拒绝访问。
- 默认构建关闭独立 Display。另以 `VITE_PM_DISPLAY=true` 打开 [Display](display-enabled.png) 并核对[原版本阅读](display-original.png)。未覆盖 Electron、iOS、Android 真机及真实跨模型协作。会话与持久化沿用现有 Agent Chat，统一设计仍待收口。

## 复验与发布

Paseo 基于 `9059becaf`，PM 基于 `6b8cb61e`，均含原有工作树修改。入口 HTML 的 SHA-256 前缀为改前 `d5a3933e3f02`、改后 `1517b014f38e`、Display 开启 `20e2538f99bc`、Paseo 导出 `8dd866e68e3a`。Node 24.21.0，临时 PostgreSQL 16、PM API 和 Worker。

用 [PM 页面验证](../../pm-integration.md#verification) 所需环境，另准备相邻的 dovspace-bots 和 dovspace-workbench。两次 PM Web 构建分别保存到不同目录，避免覆盖运行中的服务。将变量改为自己的导出目录。

```sh
WB_ORIGINAL=/path/to/before WB_CURRENT=/path/to/after \
WB_DISPLAY=/path/to/display-enabled WB_PASEO=/path/to/paseo \
WB_OUT=/tmp/wb-evidence node scripts/pm/verify-delivery.mjs
```

[定向复验](../../../scripts/pm/verify-delivery.mjs)只使用本轮创建的测试账号。可省略改前、Display 和宿主导出以缩小范围。`WB_READER_ONLY=1` 用于只验证两个版本的阅读器。执行边界见[测试适配器](../../../scripts/pm/delivery-bots-fixture.mjs)。

**本地入口。** 3224 从原发布副本单独移植阅读器改动，复用原全局样式，保留旧资源与回退入口。[静态资源校验](deployed.json)与[入口抽查](smoke.json)分别记录新增资源、健康检查和浏览器加载。3224 的交互测试使用该入口的两份静态产物与隔离服务。3225 和 8081 使用另一份集成前端，工作树另含任务看板、成员与设置等并行改动，本轮未覆盖。未重启守护进程。
