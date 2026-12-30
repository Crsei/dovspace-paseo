# PM HTTP API

[手册首页](README.md) · [按操作查参数](reference/pm-operations.md) · [PM 工具](reference/pm-tools.md) · [Agent 服务](agent-api.md)

用 PM 接口取得项目数据、任务修订、附件、业务命令回执和变更流。用 Agent 接口查询模型执行和会话。两端都要验证调用者对目标的实际权限。

## 找到地址与定义

| 场景                       | 当前账号                 | 契约                                                                   |
| -------------------------- | ------------------------ | ---------------------------------------------------------------------- |
| 直接访问 PM 服务或 PM 网关 | `/api/v1/auth/me`        | `/openapi.json`                                                        |
| 通过 Paseo 同源嵌入        | `/pm-api/api/v1/auth/me` | 按[网关配置](../pm-integration.md#same-origin-embed)核对 PM 服务的契约 |

下文按直连路径书写。`W` 代表 `/api/v1/workspaces/{workspaceId}`，`P` 代表 `W/projects/{projectId}`。将每个动态路径段分别编码，查询参数使用 `URLSearchParams`。将认证交给[已核对的会话](authentication.md)，写入时拒绝意外重定向。

[操作索引](reference/pm-operations.md)来自 `PM/docs/contracts/openapi.yaml`。例如，定位 `callPmAgentTool` 后会看到请求类型 `PmToolRequest` 和成功返回类型 `PmToolCallRecord`。可以逐层查原始字段。

```bash
node docs/developer/examples/inspect.mjs api callPmAgentTool
node docs/developer/examples/inspect.mjs schema PmToolRequest
node docs/developer/examples/inspect.mjs tool pm_task_brief
```

契约未列出所有 Markdown 核心路径。`GET W/core/items`、`PATCH W/core/entities/{id}` 等见 `PM/docs/architecture/pm-api.md` 的核心接口章节。优先使用受支持的 CLI。不要把内部服务间的 `/api/v1/internal/*` 用作浏览器或第三方接口。

## SDK 使用的核心接口

使用 [`PM.session`](agent-sdk.md#项目-agent-使用当前回合) 时，宿主通过 `callPmAgentTool` 调用 `pm_read_task_state` 和 `pm_read_review_state` 核对修订、评论版本和历史位置。清单预览与写入均绑定审阅时的修订，提交给 `pm_set_task_checklist` 的是条目 ID。`pm_stage_upload` 暂存内容后用 `pm_register_artifact` 登记成果版本。将版本 ID 传给 `pm_record_evidence` 和 `pm_submit_work_item_result`。字段见[工具索引](reference/pm-tools.md)。

外部 SDK 使用的以下操作属于 PM 原生服务。它们尚未进入 OpenAPI 生成表，使用前请核对实例版本。`x-pm-agent-sdk: 1` 仅附加工作区 Agent 写入限制，不提供身份或签名来源。

| 操作                         | 请求和返回                                                                                                           |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `GET W/core/checklists/{id}` | 传 `projectId`，返回 `revision`、条目 ID、行、文本和勾选状态                                                         |
| `PUT W/core/checklists/{id}` | 传 `Idempotency-Key` 以及 `projectId`、`revision`、`items` 和 `checked`。仅修改指定清单 ID，旧修订或歧义拒绝整批写入 |
| `POST W/core/task-versions`  | 传 `projectId`、`taskIds`，返回任务修订及评论版本。与 `readTaskAttention` 联合使用，最多 100 个任务                  |

[SDK](agent-sdk.md) 先检查当前项目和任务修订，再把该修订对应的实体版本传给命令。丢失响应时使用原操作号查询。

## 取得同一修订的简报

1. `GET /api/v1/auth/me` 确认 `actor.id` 与邮箱。用 `GET /api/v1/workspaces` 核对授权列表，用 `GET W/identity` 核对工作区。
2. `GET W/entities/{id}` 读取指定任务，确认所属项目。保留 `data.sourceRevision`、`version` 和 `data.contentRevision` 各自的含义。
3. `GET P/tasks/{taskId}/brief` 传入必需的 `revision` 和 `stage`。下一页使用原修订和 `task.nextBodyOffset`。检查 `gaps`、`truncation` 和 `dispatchable`。正文读取完整后，仍可能有其他来源缺口。

[TypeScript 分页示例](examples/read-task-body.mts)用宿主的 [PmClient](../../packages/pm-integration/src/client.ts) 从偏移 0 开始取正文。每页校验授权目标、修订与下一偏移。要引用证据，还应保留响应的 `sources` 和各条目的 `sourceRefs`。运行 `npm run pm:docs:example` 可以对照分页拼接结果和同一次读取的完整正文。

## 调用 PM 工具

`GET W/agent-tools` 返回当前目录。先检查 `tools[].name`、`available`、`write`。本地注册表只能说明存在这个定义。外部 HTTP 客户端调用 `POST W/agent-tools/call` 时，使用真实工作区、项目、任务和审阅过的修订。下面的 ID 和摘要均为演示值。

```json
{
  "operationId": "00000000-0000-4000-8000-000000000101",
  "executionRoot": "external",
  "name": "pm_task_brief",
  "target": {
    "workspaceId": "00000000-0000-4000-8000-000000000001",
    "projectId": "PRJ-001"
  },
  "arguments": {
    "projectId": "PRJ-001",
    "taskId": "TASK-001",
    "revision": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "stage": "review",
    "bodyOffset": null,
    "bodyLimit": null
  }
}
```

外部调用不附带 Chat 的 `threadId`、`messageId`、`generationId` 或自造的执行来源。CLI 的 `plugin call --file` 输入由 CLI 自行添加 `executionRoot`，文件只保留 `operationId`、`name`、`target` 和 `arguments`。

工具调用成功后核对 `status`、`error`、可见性和非空结果，从 `result.brief.task` 读取任务。专用 `taskBrief` 接口直接返回 `task`。若响应丢失，把原请求原样提交到 `POST W/agent-tools/result`，保留同一身份、目标和 `operationId`。查询仍不确定时停止。参见[可运行对照](examples/project-flow.mjs)。

## 命令与回执

`POST W/commands` 接收业务命令。下例说明获准后怎样创建一条评论。请先生成并保存自己的 `commandId`，每个新动作只发送一次。编辑原评论要改用 `UpdateTaskComment`，同时带上 `payload.commentId` 和以评论 ID 为键的 `expectedVersions`。

```json
{
  "commandId": "00000000-0000-4000-8000-000000000201",
  "commandType": "CreateTaskComment",
  "projectId": "PRJ-001",
  "targetId": "TASK-001",
  "payload": { "content": "请确认导出使用项目时区还是本机时区。" }
}
```

核对返回的 `CommandReceipt`。只有原命令确认 `committed` 后才按 `result` 继续。超时先 `GET W/commands/{commandId}`。确需恢复时依据原命令状态及能力使用 `POST W/commands/{commandId}/recover`。创建核心对象的 `Idempotency-Key` 另用 `W/core/creation-attempts/{key}` 核对。两种标识不可互换。

## 订阅与撤权

用 `GET W/changes` 获取增量，`GET W/events` 建立 SSE。订阅保持原项目范围，按服务返回的检查点保存游标。短暂中断后从最后一个完整事件续订。仅收到半个事件时保留上一个检查点。不要将其他工作区或项目的游标带入新订阅。

收到 HTTP 200 后仍可能收到 `stream_error`。权限拒绝或游标失效时停止重连，清除不可见数据，重新核对授权并读取快照。详见[传输层测试](../../packages/pm-integration/test/http.test.ts)与[排错](troubleshooting.md)。
