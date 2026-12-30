# 中文开发者手册验证记录

2026-12-25，Linux x64，Node 24.21.0，PostgreSQL 16。Paseo 基于 `9059becaf`，PM 基于 `2cf92662`，均含工作区修改。PM OpenAPI 的 SHA-256 前缀为 `0951c698fd78`。对应[手册](../../developer/README.md)和[演练代码](../../developer/examples/project-flow.mjs)。

| 检查                                                         | 实际结果                                                                                                                                                          |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PM 根目录 `pnpm check:docs`                                  | 原附录缺少 17 个操作，仓库地图漏列展示组件。补齐后检查通过。附录按方法、路径和 operationId 逐条比对                                                               |
| PM 根目录 `pnpm contracts:check`                             | 118 个命令载荷类型，193 条路径，生成契约一致                                                                                                                      |
| Paseo 根目录 `npm run pm:docs:sync`、`npm run pm:docs:check` | 同步后复查五份参考表，覆盖 11 个内置 Skill、PM 与 Agent CLI 帮助、225 个 PM 工具、209 个 PM 操作、228 个 Agent HTTP 操作。手册中的 133 个相对链接通过             |
| 临时副本故障演练                                             | 缺少 Skill 参考表时检查退出非零且未补写文件。错误标题锚点、未知工具、路由、操作名和未覆盖的 Skill 均被识别                                                        |
| [字段查询](../../developer/examples/inspect.mjs)             | 可以查询 `taskBrief`、`callPmAgentTool`、`PmToolRequest`、`pm_task_brief` 和 `pm_report_progress`。未知工具返回非零                                               |
| `npm run pm:docs:example`                                    | 在隔离的 `PRJ-001 / TASK-001` 比较 CLI、HTTP 与工具返回的任务和标准，修订前缀 `8ad121e708dd`。按每页 20 字符读取后正文一致。按原 ID 和文件回查进度，仍只有一条 v1 |

演练未使用真实项目或模型。Agent HTTP 统计来自程序注册表，未逐条调用，也不覆盖 OAuth、独立 MCP 入口、内部路由或 WebSocket。检查文档与示例无需替换线上产物。检查时 3224 未监听，未验证部署和其他平台。
