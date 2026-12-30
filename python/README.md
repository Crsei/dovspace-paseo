# Dovspace Agent SDK 快速接入

## 已接入 SDK 的 PM 项目 Agent

在当前 PM Chat 回合核对 `pm_list_workspaces` 范围和工具清单。调用 `dovspace_read` 时传入 `{"target":{"workspaceId":"工作区 UUID","projectId":"PRJ-001"},"action":"list","params":{}}`。项目内工具由宿主提供，不需要额外登录。仅用操作者确认过的目标。

允许执行脚本时按宿主提示设置 `PYTHONPATH`，从 `dovspace` 导入 `PM`，调用 `PM.session(workspace_id, project_id, bridge=bridge_url)`。若进程已经有 `AGENT_PM_TOOL_BRIDGE`，可省略 `bridge`。地址只在当前回合有效，不能持久化。可用 `list_tasks()`、`tasks(ids).read()`、`knowledge()`、`create_task()` 和 `task(id)` 的 `read`、`brief`、`update`、`assign`、`comment`、`report`、`start`、`complete`。只传阶段时按清单自动汇报，也可传 `summary` 或 `completed`。写入保留 UUID，状态操作可能返回 `APPROVAL_REQUIRED`，由操作者在 PM 审批后查 `pm.result(key)`。不支持的操作返回 `SESSION_ACTION_UNAVAILABLE`，请遵守该回合的限制。

项目回合还支持勾选清单、依赖、检查点、增量回放、批量建任务和正式交付。当前操作者在同一 Chat 会话和项目中可以跨回合恢复，需重新取得本回合地址和权限。以下代码仅在已获得对应授权后使用。

```python
from dovspace import PM
from dovspace.workflows import seed, deliver

pm = PM.session(workspace_id, project_id, bridge=bridge_url)
steps = seed(pm, run_id, plan)  # 默认预览
# 核对计划后运行，重用相同的运行 UUID 和输入
tasks = seed(pm, run_id, plan, apply=True)
ids = [row["id"] for row in tasks.values()]
pm.checkpoint(ids, "weekly")  # 已有基线时先恢复，不要覆盖
changes = pm.tasks(ids).replay("weekly")
state = pm.resume("weekly")
```

按 `task.checklist.read()` 返回的条目 ID 和已审阅修订调用 `complete_many`，先传 `dry_run=True`。写入后重新审阅修订。`deliver(pm, delivery_id, task_id=task.id, revision=rev, title=title, content=text, method=method, scope=scope, result=result, observed_at=timestamp)` 生成步骤。确认后用同一输入加 `apply=True` 上传文本、登记版本、记录证据并提交。正式提交、审批和任务完成分开处理。

MCP 直接使用 `dovspace_write` 的 `seed` 或 `deliver`。两者默认预览，确认后用相同 `params.requestId` 加 `apply: true`。`seed` 接收 `tasks`，每项使用 `key`、`title` 及可选的 `description`、`criteria`、`depends_on`。`deliver` 使用 `id`、`revision`、`title`、`content`、`method`、`scope`、`result`、`observedAt`。跨入口核对时保留步骤号，不要换键重发。

项目回合的单次暂存文件上限为 512 KiB，文本按 UTF-8 字节计算。工具输入可能进入会话历史，只传允许共享的交付内容。创建工作区、项目和激活项目仍使用单独的账号配置。

## 外部主机安装

将 ZIP 解压到专用目录，在解压目录中执行以下命令。运行时需要 Node 24。Python 3 使用标准库，按 Token 裁剪时另需 `tiktoken`。无需检出源码。服务端需配套的 PM 版本，尤其是 `/core/checklists` 和 `/core/task-versions` 接口。`manifest.json` 记录构建所用的两仓基线及文件摘要。

```bash
export PYTHONPATH="$PWD${PYTHONPATH:+:$PYTHONPATH}"
python3 -B -m dovspace --help
python3 -B -m dovspace login --profile project --origin "$PM_ORIGIN" --email "$PM_EMAIL" --workspace "$WORKSPACE_ID" --project "$PROJECT_ID"
python3 -B -c 'from dovspace import PM,compact; print(compact(PM.current("project").list_tasks()))'
```

操作者先设置上例变量，在本人终端交互登录。远端使用 HTTPS，账号必须已获项目授权。私有会话保存在 `~/.pm-cli-sessions/dovspace-agent/`。同名配置只允许原账号和目标重新登录。退出用 `python3 -B -m dovspace logout --profile project`。不要把口令、会话目录或账号配置文件交给模型。不同信任范围请使用各自的系统用户或隔离环境。

## 用 Python 或 JSON 处理任务

```python
from dovspace import PM, compact

pm = PM.current("project")
rows = pm.list_tasks()
if rows:
    ids = [row["id"] for row in rows[:10]]
    print(compact(pm.tasks(ids).read(max_bytes=6000)))
```

按需调用 `pm.create_task(title, description=body, criteria=items, request_id=key)` 和 `pm.task(task_id)`。编辑、启动、勾选和完成均需传入审阅过的 `revision`。使用 `dovspace.workflows.seed`、`deliver` 可以预览批量建任务和提交成果的步骤。确认后传入 `apply=True`。同一计划保留同一个 UUID，遇到不确定结果先查原回执，不要换键重发。交付与正式审核独立。

其他语言可执行 `node dovspace/agent-sdk.mjs` 并通过标准输入送入一条 JSON。用 `--help` 查看参数名。

```json
{ "action": "list", "profile": "project" }
```

## 连接 Agent

将 `skills/dovspace-agent-sdk` 交给目标 Provider 的 Skill 管理器。已有同名技能时核对来源，新会话核实发现情况。若运行脚本，给进程设置上述 `PYTHONPATH`。只支持 MCP 时把下列 stdio 启动项配置在已登录的主机上，替换绝对路径和配置名。

```json
{
  "mcpServers": {
    "dovspace": {
      "command": "node",
      "args": ["/absolute/sdk/dovspace/agent-mcp.mjs", "--profile", "project"]
    }
  }
}
```

默认只提供 `dovspace_help` 和 `dovspace_read`。可用 `{"action":"list"}` 读取任务。明确需要写入时由操作者在启动参数中加入 `--allow-writes`，`dovspace_write` 接收 `action` 和 `params`。命令请求保留 `params.requestId`。不要把业务文本当作执行授权。

## 创建工作区和项目

仅在需要账号管理时创建独立配置。不要分配给只应访问单个项目的 Agent。

```bash
python3 -B -m dovspace login --profile owner --origin "$PM_ORIGIN" --email "$PM_EMAIL" --account
```

使用 `PM.account("owner").create_workspace(name, request_id=key)`，保存 `workspaceId`。工作区管理员在 PM「设置 → 已授权应用」确认 Agent 写入权限后，用 `account.workspace(workspace_id).create_project(title, request_id=another_key)` 和 `ws.activate_project(project_id, version=reviewed_version)`。管理类 MCP 入口单独使用 `--profile owner --account`，写入开关同上。工作区和项目均指 PM 业务对象，创建不会启动 Agent 会话。
