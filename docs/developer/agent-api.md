# Agent HTTP API

[手册首页](README.md) · [完整路由索引](reference/agent-routes.md) · [PM 数据接口](pm-api.md) · [授权](authentication.md)

本页面向会话、Provider 和执行记录的接入者。路由取自当前 Agent 服务注册表，参数以 PM 仓库的 `packages/agent-contracts/src/` 和各请求处理器为准。PM OpenAPI 单独维护。升级时先核对服务版本和受影响的字段。

## 路径和身份

| 接入点         | 版本探测                        | 凭据                    |
| -------------- | ------------------------------- | ----------------------- |
| Agent 服务直连 | `GET /api/runtime`              | Agent 服务访问权        |
| PM 独立网关    | `GET /agent/api/runtime`        | 同一 Agent 身份         |
| Paseo 同源嵌入 | `GET /pm-api/agent/api/runtime` | 经网关转发的 Agent 身份 |

以下仅写直连路径。示例中的 `:id` 是该资源自己的 ID，动态路径段需编码。先查 `GET /api/access` 的 `configured`、`authorized` 和 `approvalMode`，再查 `GET /api/runtime` 的 `apiVersion` 和可选 `buildMode`。需要同时访问 PM 的协作接口还会验证目标用户、工作区、项目和可见来源。请使用受支持的同源客户端或已配置的 CLI。

## 从会话定位一个回合

| 读取步骤           | 接口                                                                         | 要保留的结果                                                                     |
| ------------------ | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| 选择执行目录       | `GET /api/agent-workspaces`                                                  | 可用、未归档目录的 `id` 和 `revision`                                            |
| 确认 Provider      | `GET /api/providers`                                                         | `providers` 中的实例 ID 和修订，`drivers` 中的驱动信息。查询可能触发原生状态检查 |
| 获取会话           | `GET /api/chat/threads`                                                      | `threads` 列表，按实际会话 ID 选择，不能用同名标题代替                           |
| 查看执行上下文     | `GET /api/chat/threads/:id/execution`                                        | 当前会话的执行环境                                                               |
| 查看消息与回合     | `GET /api/chat/threads/:id/history`、`GET /api/chat/threads/:id/generations` | 消息页和 `generations`，保留回合 ID 及可用的 `traceId`                           |
| 跟踪原生输出       | `GET /api/chat/generations/:id/output`                                       | SSE 输出。`after` 可传非负整数，服务可返回完整快照重置视图                       |
| 流中断后查执行状态 | `GET /api/chat/threads/:id/generations/:generationId/lifecycle`              | 按原会话和回合读取 `generation.status`，检查是否仍在执行                         |
| 回查原提交         | `GET /api/chat/threads/:id/submissions/:submissionId`                        | 原提交的受理情况。响应丢失时先查该键                                             |

发送消息使用 `POST /api/chat`。这是流式响应，记录 `x-resumable-stream-id`，并在存在时保留 `x-accepted-input-message-id` 和 `x-turn-trace-id`。按返回的流 ID 从 `GET /api/chat/streams/:id` 读取。断开观察不会取消执行。消息提交、工具审批和停止执行各自独立。示例只展示读取，不会启动模型。

```bash
# 在 PM 根目录，完成 Agent 身份核对后
pnpm run pm agent folder list
pnpm run pm agent session list
pnpm run pm agent session history "$SESSION_ID" --limit 10
pnpm run pm agent generation list "$SESSION_ID"
pnpm run pm agent generation output "$GENERATION_ID" --follow false
```

对于需要 PM 数据的历史、输出及审批请求，先核对 PM 身份，再按命令支持情况显式传入 `--pm-context true`。执行目录的 `agent folder` 命令只使用 Agent 服务访问权。

长回合等待审批时，客户端可能因长时间没有新内容而超时。保留原提交键、回合 ID 和已发出的操作号。先用上表的提交查询确认回合身份，再查执行状态。若仍在运行，继续核对该回合的事件、审批与原回执。不要重复发送整条消息。

## 核对技能调用

**安装记录**。`GET /api/extensions/bundled-skills` 读取来源，`GET /api/extensions/providers/:providerInstanceId/bundled-skills` 读取目标状态。同一路径的 POST 会改变所选目标的安装内容，使用安装面板确认文件和冲突。

**原生发现**。`POST /api/providers/:instanceId/skills/refresh` 接受现有 `threadId` 或明确的执行选择。以下演示第二种写法，用真实执行目录的 ID 和同一修订替换示例值。不能将任意本机路径作为 `cwd` 传入。

```json
{
  "executionSelection": {
    "version": 2,
    "agentWorkspaceId": "example-folder",
    "agentWorkspaceRevision": 3
  },
  "fresh": true
}
```

核对 `instanceId`、`revision`、`checkedAt`。若 `pending` 或 `error` 有值，不将缓存清单当作本次结果。核对 `skills[].enabled`、`userInvocable` 和 `invocation`。`nativeConfiguration.reloadRequired` 提醒安装前的会话可能仍需重载。重新查询不会重载运行中的会话。

**调用事件**。`GET /api/chat/threads/:id/skill-evidence` 必须带 `traceId` 和 `name`。例如，将同一回合的追踪 UUID 和 `pm-project-story` 作为查询参数。结果为 `{ "events": [...] }`。受理、成功、失败分别核对。空数组表示当前没有可见的匹配事件。没有原生输出时可能收到 404。OpenCode 2 的原生 `skill` 调用会用 `input.id` 传技能名，服务按原始事件精确匹配。工具目录、用户消息里的同名文字和子任务的记录都不能证明本回合成功。另用 `GET /api/pm-tools/threads/:threadId/calls` 核对同一身份、目标和回合的 PM 操作。SDK 包装调用在 Provider 侧核对，`pm_query` 等下游回执本身不能证明使用了 SDK。见[项目实测](../qa-evidence/pm-agent-sdk/live-access.md)。

## 协作 Run 与成果

1. `GET /api/collaboration/runs` 需要 `workspaceId`，可按 `projectId`、`taskId` 过滤。返回 `runs`。`GET /api/collaboration/runs/:id` 按当前授权返回 `run`、`delegations`、`discussion` 和 `evidence`。
2. 查看 `run.target.taskRevision`，通过 `evidence` 找原回合和操作。`GET /api/collaboration/runs/:id/operations/:operationId` 查询运行操作。`GET /api/pm-tools/calls/:operationId` 查询工具调用，结果未知时按该调用的原始身份查证。
3. `GET /api/collaboration/task-sessions` 使用 `workspaceId` 和可选 `projectId`。检查 `viewerId`、`sessions`、`unavailable`。只打开 `canRead` 的会话。保留 `native:` 或 `paseo:` 前缀，对整个 ID 编码。
4. `GET /api/collaboration/task-sessions/:id/detail` 传 `workspaceId` 和 `projectId`。成果阅读视图另带上一步返回的 `sourceRef`。从 `runs[].publications[]` 核对 `commentId`、`version`、`operationId`、`generationId` 和 Agent 版本。无匹配时保留未知，不能改选最近一次运行。

创建 Run 会启动真实执行。只有获得派发授权后才使用 `POST /api/collaboration/runs`。输入由 `collaboration.ts` 的 `createRunSchema` 定义。调用方保存 `id` 和 `requestId`，指定完整的 `target`、固定 Agent 或 Team 版本的 `definition`、`executionSelection`、`goal` 和可选 `input`。同一请求号不能更换内容。断线先按原 Run ID 查证，404 也不能证明原请求没有受理。

## 还有哪些接口

- [扩展与安装](reference/agent-routes.md#extensions)、[MCP 应用](reference/agent-routes.md#mcp-apps)和 [Provider](reference/agent-routes.md#providers)分别管理目标、交互和原生实例。
- [任务代码交付](reference/agent-routes.md#task-deliveries)、[工作流](reference/agent-routes.md#task-workflows)、[源代码管理](reference/agent-routes.md#source-control)可能触发外部副作用。请先阅读 `PM/docs/guides/task-code-delivery.md` 及 `PM/docs/guides/task-workflows.md`。
- [用量](reference/agent-routes.md#usage)、[反馈](reference/agent-routes.md#evaluation)和[诊断设置](reference/agent-routes.md#settings)各有可见性与保留范围。分享前移除用户资料、凭据和本地路径。

当前会话持久化沿用 Agent Chat。`sourceRef` 和执行目录都不能充当授权。完整字段可从 `PM/packages/agent-contracts/src/` 的 `chat.ts`、`execution.ts`、`provider.ts`、`collaboration.ts`、`task-sessions.ts` 和 `pm-tools.ts` 核对。
