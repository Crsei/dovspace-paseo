# CLI 使用指南

[手册首页](README.md) · [完整参数索引](reference/cli-options.md) · [身份核对](authentication.md) · [命令失败时](troubleshooting.md)

## 选择命令入口

重复读取、汇报、勾选和增量回放可直接用 [Dovspace Agent SDK](agent-sdk.md)。运行 `npm run pm:sdk -- --help` 查看标准输入的动作和字段。

| 在哪里       | 命令前缀             | 适合的工作                                                     |
| ------------ | -------------------- | -------------------------------------------------------------- |
| Paseo 根目录 | `npm run pm:work --` | 本项目指定操作者和项目，任务、知识、进度与成果                 |
| PM 根目录    | `pnpm run pm`        | 独立部署或隔离环境中的 PM 项目、工作区、插件和管理操作         |
| PM 根目录    | `pnpm run pm agent`  | Agent 服务中的目录、会话、Provider、扩展、代码交付和运行       |
| Paseo 根目录 | `npm run cli --`     | [Paseo 主机、会话、插件与终端](../../public-docs/cli.zh-CN.md) |

在 Paseo 根目录用 `npm run pm:work -- --help` 离线查看完整 PM 帮助。帮助原文中 `pm` 是命令前缀，`TASK`、`ID` 等是参数占位符。`task brief` 等命令在独立 PM CLI 下需要 `--project`。使用 `pm:work` 时由配置补齐，指定其他项目会被拒绝。

## 先读再改

下列只读例子使用 Paseo 包装命令。先核对[实际授权](authentication.md#在本仓库操作真实项目)，将 `TASK_ID` 设成所选任务，再将 `REVISION` 设成已读到且审阅过的 `data.sourceRevision` 全值。

```bash
npm run pm:work -- task list --q 周报
npm run pm:work -- task read "$TASK_ID"
npm run pm:work -- task brief "$TASK_ID" --stage review --revision "$REVISION"
npm run pm:work -- knowledge list --query 时区
npm run pm:work -- progress get "$TASK_ID"
npm run pm:work -- gallery list --task "$TASK_ID" --limit 10
```

| 参数                            | 如何取值                                                                               | 何时停止                                             |
| ------------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `--revision`                    | 修改 Markdown 时用 `task read` 的 `data.sourceRevision`，完整 64 位十六进制值          | 内容已变先比较差异，不能自动替换新值                 |
| `--stage`                       | 简报可选 `analysis`、`development`、`review`、`recovery`                               | 与进度文件的 `stage` 枚举分开                        |
| `--body-offset`、`--body-limit` | 首段偏移 0，单次 1 至 48000。下一段沿用 `task.nextBodyOffset`                          | 偏移为空或修订改变时停止当前分页                     |
| `--after`                       | 进度读取用上页 `nextCursor`，每页 1 至 100 条底层评论                                  | 即使过滤后进度为空，仍按游标判断                     |
| `--cursor`、`--section`         | 成果用 `nextCursor`。可按 `all`、`summary`、`requirements`、`design`、`handoff` 取段落 | 游标失效从第一页重读，不能拼接不同版本               |
| `--file`                        | 按命令提供 UTF-8 文件。工具原请求和进度例子见[演练](workflows.md)                      | 文件不能包含另一项目的目标，私密字段遵循专用文件要求 |
| `--request-id`                  | 进度、评论等每次新操作事先保存一个 UUID                                                | 结果未知时用原 ID 查证                               |
| `--idempotency-key`             | 创建时提供或保留命令输出的原始键                                                       | 用 `creation-attempt get` 查证原尝试                 |

只有明确要修改并复核了版本时才执行下面的写入。`task update` 用于更新字段，`task body` 替换包含标题的 Markdown 正文，`task source` 替换含 frontmatter 的完整源文件。

```bash
npm run pm:work -- --json-errors task update "$TASK_ID" --revision "$REVISION" --title "$REVIEWED_TITLE"
```

成功时从结果读取新 `revision`。失败时保留原输入与错误，不自动重试。数值型 `data.contentRevision` 用在提交交付结果的业务载荷里，另将任务 `version` 作为对应的预期版本。见[交付与审核参数](reference/cli-options.md#规划交付与审核)。

## 输出与退出码

脚本可用 `npm run --silent pm:work -- …` 避免 npm 启动提示混入标准输出。除指定的 Markdown、二进制、事件流等命令外，优先按命令约定解析 JSON。以下为省略正文的示意片段。

```json
{
  "stage": "review",
  "task": { "taskId": "TASK-001", "projectId": "PRJ-001", "nextBodyOffset": null },
  "acceptanceCriteria": [{ "text": "2 月 28 日和 3 月 1 日各出现一次。" }]
}
```

- 直接的 `task brief`、`progress` 和 `gallery` 命令成功退出 0。未确认、冲突和参数错误退出 1。把 `--json-errors` 放在子命令前，从标准错误最后一行解析 `error.code`、`error.status`、`error.message`。本地错误的状态码可能为 `null`。
- `plugin call` 和 `plugin result` 即使退出 0，也可能返回待审批、不可见或结果未知。将完整标准输出保存到新的私有文件，通过 `plugin check` 再继续。它在本地检查 `visibility=visible`、`status=succeeded`、有 `result` 且无 `error`。
- `events watch` 的断开只结束观察。`agent generation stop` 等控制命令需要单独授权和明确目标。

## 分组速查

| 场景                         | 参考                                                                                                                                                                                                                       |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 项目、任务、文档、视图和迁移 | [核心命令](reference/cli-options.md#登录插件任务与-markdown-核心) · [文档来源](reference/cli-options.md#文档来源文件与附件)                                                                                                |
| 简报、进度、知识、通知       | [交付命令](reference/cli-options.md#简报进度与成果) · [知识](reference/cli-options.md#项目知识) · [评论与事件](reference/cli-options.md#评论变更通知与事件)                                                                |
| 账号、工作区与日常协作       | [成员管理](reference/cli-options.md#账号工作区组织与成员) · [个人与团队](reference/cli-options.md#个人记录会议与看板)                                                                                                      |
| 自动化、集成与运维           | [自动化](reference/cli-options.md#自动化) · [外部集成](reference/cli-options.md#集成)                                                                                                                                      |
| Agent 配置                   | [连接](reference/cli-options.md#agent-连接) · [Provider](reference/cli-options.md#provider-管理) · [MCP 与 Skill](reference/cli-options.md#mcp-与-skill-管理)                                                              |
| Agent 执行                   | [目录与会话](reference/cli-options.md#执行目录会话与消息) · [文件与终端](reference/cli-options.md#文件git终端与运行时) · [代码交付](reference/cli-options.md#代码交付工作流与预览) · [评估](reference/cli-options.md#评估) |
