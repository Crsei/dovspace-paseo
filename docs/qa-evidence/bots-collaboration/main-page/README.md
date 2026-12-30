# Bots 主页面走查

[切换场景、宽度和原图](index.html) · [返回 R1–R5 计划](../../../bots-collaboration.md#bots-主页面改造计划) · [使用手册](../../../developer/bots.md)

2026-12-29 在 Linux 的 Chrome 上使用同一组「周报交付组」示例数据采集前后截图。桌面 1440 × 900，窄屏 390 × 844 触控模拟，均为浅色。Paseo 0.17.4 基于 `105d53142`，相邻 Bots 插件基于 `5095363`，两边都包含工作区修改。改前取开工时的实际文件，改后核对测试副本与写回的插件客户端相同。

| 项目        | 实际操作与结果                                                                                                                                          | 桌面                                                                                               | 窄屏                                                                                                                 |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| R1 新会话   | 选「规划任务」后修改内容，切换助手再返回，草稿独立且保留。首发后输入区顶部从 514 移到 785 px，窄屏从 465 移到 721 px。                                  | [原来](before/start.png) · [现在](after/start.png) · [首发后](after/sent.png)                      | [原来](before/phone-start.png) · [现在](after/phone-start.png) · [首发后](after/phone-sent.png)                      |
| R2 执行回执 | 默认收起执行详情，展开后核对文件版本和检查结果，再次收起。更多消息操作可展开和收起。                                                                    | [原来](before/receipt.png) · [现在](after/receipt.png) · [展开](after/receipt-full.png)            | [原来](before/phone-receipt.png) · [现在](after/phone-receipt.png) · [展开](after/phone-receipt-full.png)            |
| R3 群聊分工 | 在明远与阿岚的步骤间切换，从成员状态重新进入，返回后群聊草稿保留。桌面点「查看执行会话」，目标 ID 和标题与预置的执行记录一致。                          | [原来](before/team.png) · [现在](after/team.png)                                                   | [原来](before/phone-team.png) · [现在](after/phone-team.png)                                                         |
| R4 授权     | 从消息和顶部打开同一窗口。桌面连续两次拒绝同一模拟请求，只观察到一次拒绝请求，待处理提醒消失。未批准任何工具操作。                                      | [原来](before/permission.png) · [现在](after/permission.png) · [核对](after/permission-review.png) | [原来](before/phone-permission.png) · [现在](after/phone-permission.png) · [核对](after/phone-permission-review.png) |
| R5 待答问题 | 选择 UTC 后编辑，切换目标再返回，草稿保持。桌面检查确认前版本未变化，连续两次确认只新增一条补充说明。读回负责人林溪、请求回执与版本，另一目标未被修改。 | [原来](before/answer.png) · [现在](after/answer.png)                                               | [原来](before/phone-answer.png) · [现在](after/phone-answer.png)                                                     |

## 验证边界

使用隔离主机、示例助手、预置工作状态、模拟模型和模拟 PM。测试副本用固定编程回执核对展示，模拟提供方不挂载 MCP 工具。真实插件客户端经 Paseo 加载，截图中的英文流式回复来自模拟模型。没有访问真实项目内容或调用真实模型。

最初的 PM 测试服务缺少派工前的只读查询。补齐模拟 `pm_query` 后，答复触发负责人重新规划，记录了派工和运行事件。模拟模型返回普通文本，未提供计划所需的 JSON 和上一轮费用，预算保护终止了后续尝试。本次只验证答复、回执和启动，不代表重新规划成功或交付已通过。

在 Bots 仓库运行 `npm run typecheck`、`npx vitest run test/work-reply.test.ts --bail=1` 和修改文件的默认 Oxlint，3 个测试通过。Paseo 使用根目录的 `npm run typecheck` 和 `npm run lint`。另行对插件套用 Paseo 的规则集，有 538 条报告，改前同范围 585 条，主要涉及 JSX 内联函数、样式及嵌套层数。两个仓库的检查范围不同。

开发主机 6768 的 `dovspace-bots-dev` 已单独重载，CLI 返回 `running`。未重启守护进程。截图不含开发主机上的个人会话。未覆盖生产发布、Electron、原生设备或真实模型的端到端执行。
