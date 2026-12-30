# Dovspace Agent SDK

[手册首页](README.md) · [配套 Skill](../../.agents/skills/dovspace-agent-sdk/SKILL.md) · [CLI](cli.md) · [上下文实测](../qa-evidence/pm-agent-sdk/README.md)

用 Python、Node 或 MCP 将任务读写、工作区与项目创建、交接和交付交给脚本。第一次接手一组任务用 `read`，只关心变化用 `changes`，查看依据用 `replay`，接续工作用 `resume`。只向模型返回本次判断需要的字段。

## 项目 Agent 和外部 Agent 接入

### 项目 Agent 使用当前回合

在 PM Chat 中先向宿主的 `pm_list_workspaces` 传 `{"arguments":{}}` 确认用户授权范围，核对目标。当前回合列出 `dovspace_read` 时可直接传入以下参数。用返回的 `nextCursor` 作为下一页的 `after`，每页最多 20 项。项目身份由服务核实，工作目录不代表 PM 授权。

```json
{
  "target": { "workspaceId": "00000000-0000-4000-8000-000000000001", "projectId": "PRJ-001" },
  "action": "list",
  "params": { "limit": 10 }
}
```

允许执行脚本时，按回合提示将 `PYTHONPATH` 指向 SDK 解压目录。`bridge_url` 只使用当前回合提供的本机地址。已由宿主设置 `AGENT_PM_TOOL_BRIDGE` 时可省略 `bridge`。不要把地址记进任务、检查点或后续会话。

```python
from dovspace import PM, compact

pm = PM.session(workspace_id, project_id, bridge=bridge_url)
items = pm.list_tasks()
if items:
    print(compact(pm.task(items[0]["id"]).read()))
```

项目模式复用 PM Chat 当前回合的身份、签名工具、审批和原操作回执。服务端固定 SDK 来源。工具参数不能指定配置目录、服务地址、凭证或执行身份。新回合重新获取地址并验证授权。用 `PM.session` 建立连接后，可直接使用下文的任务、清单、回放与交付方法，无需在 Agent 上另行登录。

| 工具             | 用途       | 动作                                                                                                             |
| ---------------- | ---------- | ---------------------------------------------------------------------------------------------------------------- |
| `dovspace_read`  | 项目与任务 | `list`、`read`、`brief`、`knowledge`、`checklist`                                                                |
| `dovspace_read`  | 回放和核对 | `changes`、`replay`、`resume`、`result`、`editResult`、`reportResult`                                            |
| `dovspace_write` | 任务与协作 | `createTask`、`update`、`assign`、`dependency`、`start`、`complete`、`note`、`report`、`publish`、`setChecklist` |
| `dovspace_write` | 保存和交接 | `checkpoint`、`shareCheckpoint`、`acceptCheckpoint`                                                              |
| `dovspace_write` | 模板和交付 | `seed`、`deliver`、`stage`、`register`、`evidence`、`submit`                                                     |

**写入前确认权限。** 宿主需开放写工具，成员需相应项目权限。在本仓库用 `npm run pm:sdk:access` 检查操作者权限、策略和工具目录。找不到「已授权应用」或下拉框不可选时，按[工作区权限说明](authentication.md#核对-agent-与-mcp-的写入权限)核对管理员和委托范围。以当前工具目录和 PM 的逐步检查为准。遇到撤权、回合失效、项目不符或 `SESSION_ACTION_UNAVAILABLE` 时停止。创建工作区、创建和激活项目仍用[独立账号配置](#创建工作区项目和任务)。

**保留操作号。** 写工具的 `params.requestId` 使用 UUID。Python 可自动生成，跨进程执行时建议预先保存。遇到 `APPROVAL_REQUIRED` 时等待 PM 操作者处理。用 `pm.result(key)` 或 `dovspace_read` 的 `result` 查原操作，模板用预览中的步骤号。项目回执的 `status` 表示操作结果，`taskStatus` 表示该回执中的任务状态。重新读取任务后再决定下一步。`start` 和 `complete` 分别请求 `in_progress` 和 `done`，自定义工作流可能拒绝。

**核对任务状态。** 在默认工作流中，项目工具的新任务状态为 `todo`，`getEntity` 和 `task read` 的 `data.status` 可能为 `draft`。核对任务 ID、项目和 `sourceRevision`，按 `pm_read_workflow` 返回的状态与允许转换执行。遇到[长回合流超时](agent-api.md#从会话定位一个回合)时先确认原执行状态。

#### 在同一会话接续任务

首次选定任务时先运行 `pm.tasks(ids).read()`。核对范围并获准保存后，调用 `pm.checkpoint(ids, "weekly")`。下一回合在原 Chat 会话内建立新连接，读取差异。

```python
from dovspace import PM, compact

pm = PM.session(workspace_id, project_id, bridge=bridge_url)
changes = pm.changes("weekly")
if changes["truncated"]:
    raise RuntimeError("请分组检查变化")
if changes["total"]:
    changed_ids = [item["id"] for item in changes["items"]]
    print(compact(pm.tasks(changed_ids).replay("weekly", max_bytes=6000)))
else:
    print("所选任务没有变化")
```

若要接手全部任务，用 `pm.resume("weekly")`。这些读取保留原基线。项目模式按 PM 服务、会话、操作者、工作区和项目隔离检查点。换会话或操作者时用[显式交接](#跨-agent-交接)。任务变更后按[清单示例](#勾选任务清单)勾选，重新审阅修订，再按[计划和交付模板](#可复用的计划和交付脚本)提交。可查看[完整 Python 验证流程](../../scripts/pm/verify-sdk-session.py)和[隔离项目完整验证](../qa-evidence/pm-agent-sdk/session-parity.md)。正式工作区的项目 Agent 和外部调用见[实测边界](../qa-evidence/pm-agent-sdk/live-access.md)。

**Pi 1.1.0 启动参数。** `--no-tools` 会同时禁用 PM 扩展。若只需关闭内置工具并保留已授权扩展，使用 `--no-builtin-tools`。排查时检查实际会话中的工具目录。不要更改由宿主明确要求禁用全部工具的会话。若深目录下的原生输出报 `id` 超过 512 字符，先核对回合是否已受理。新建验证会话时，可为专用 Pi 实例配置路径较短的私有 `--session-dir`。不要迁移其他会话或更改共享配置。

### 外部 Agent 使用独立配置

先按[可分发包快速接入](../../python/README.md)安装。构建机检出两仓并安装依赖，运行 `npm run pm:sdk:build`。将 `dist/dovspace-agent-sdk.zip` 解压到目标机的专用目录。ZIP 内有 Python 包、独立 Node 程序、stdio MCP、Skill、许可文件和文件摘要。目标机无需检出仓库。普通调用不依赖第三方 Python 包。PM 服务需支持[原生清单和任务版本接口](pm-api.md#sdk-使用的核心接口)。部署旧版时先核对实例，避免缺少工作区写入策略检查。

| 入口                              | 适用范围                                                                                                                                            |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PM.current("project")`           | 绑定账号、服务、工作区和单个项目。适用于外部 Agent。管理调用或改选目标都会失败                                                                      |
| `PM.account("owner")`             | 独立的账号配置。显式选择有权访问的工作区和项目后才能进入任务操作                                                                                    |
| `PM.current()`                    | 仅限本仓库，沿用 `pm:work` 绑定的操作员和项目。可分发包不会默认选中它                                                                               |
| `agent-mcp.mjs --profile project` | 本地 MCP 默认只读。启动时加 `--allow-writes` 开放授权写入。管理入口另用 `--profile owner --account`。工具参数不能更换配置名、目标绑定或指定主机目录 |

登录使用本人终端和有限期会话，任何请求都重新检查身份。配置名、私有目录和本机锁用于减少误操作。有任意主机文件读取或命令执行能力的程序仍可能访问同一系统用户的其他资料。不同信任范围要分开账号、系统用户或执行环境。不要把管理配置交给只允许操作项目的 Agent。

MCP 客户端向 `dovspace_help` 传 `{"action":"createTask"}` 查询写工具的字段。向 `dovspace_read` 传 `{"action":"read","params":{"ids":["TASK-001"],"maxBytes":6000}}`。向 `dovspace_write` 传 `{"action":"createTask","params":{"title":"核对跨月报表","criteria":["首尾各一条"],"requestId":"47e9114a-edd7-454d-a76a-a1fa4650c131"}}`。示例编号仅供演示。每个新命令生成并保存自己的 UUID，后续查询沿用它。

PM [内置 Skill](reference/skills.md#dovspace-agent-sdk)提供通用操作说明，项目会话由服务端加载运行包，外部主机单独配置 SDK 和本机 MCP。本仓库的[同名 Skill](../../.agents/skills/dovspace-agent-sdk/SKILL.md)还要求核对本项目身份，两份不要覆盖安装。PM 的 Custom Python 隔离容器没有直接网络访问能力。需要 Chat 签名、审批或执行来源的动作使用当回合授权工具。SDK 不能代签或生成运行证明。

## 在本仓库运行

在 Paseo 根目录使用 Node 24.21.0 和 Python 3。按[首次使用](README.md#第一次使用)安装两仓依赖。SDK 使用相邻的 `../project-management-agent-v4`。Python 通过标准输入传递 JSON 给 [Node 入口](../../scripts/pm/agent-sdk.mjs)，本地 TypeScript 负责访问 PM、校验修订、保存回执和裁剪结果。普通调用只需要 Python 标准库。

```bash
export PYTHONPATH="$PWD/python${PYTHONPATH:+:$PYTHONPATH}"
npm run pm:sdk -- --help
```

要按 Token 限额输出或重跑实测，在当前 Python 环境中安装 `tiktoken`。首次使用 `o200k_base` 可能需要下载分词表，离线环境请先准备缓存。仅指定 `max_bytes` 不需要分词依赖。

真实操作前按[项目操作步骤](authentication.md#在本仓库操作真实项目)核对用户、工作区和项目。使用无参数 `PM.current()` 时通过 `pm:work` 的工作配置验证账号和授权。实际写入前还要取得该动作的授权，在浏览器核对相同身份、项目和任务修订。不要把令牌写入 Python 文件或将结果原文发给无权读取的人。

## 创建工作区、项目和任务

以下示例使用已授权的命名配置。变量 `workspace_key`、`project_key` 等是调用方为每个操作分别生成并持久保存的 UUID。每个代码段独立执行，核对前一步结果后继续。

```python
from dovspace import PM

account = PM.account("owner")
created = account.create_workspace("报表协作", request_id=workspace_key)
ws = account.workspace(created["workspaceId"])
print(ws.projects())
```

新工作区不带样例。若工作区的 Agent 权限只读，管理员需在 PM「设置 → 已授权应用」审核写入权限。SDK 不修改授权。`account.workspaces()` 列出当前账号的工作区及权限。创建项目需要 `planning.edit` 且成员不限于既有项目。激活需要 `planning.lifecycle`。本地目录模式可按管理员指定的目录规则传 `local_directory`，默认使用 PM 的项目存储。这里创建的是 PM 业务对象，Agent 会话的执行目录和会话生命周期另行管理。

```python
project = ws.create_project("跨月周报", goal="核对导出", request_id=project_key)
# 审阅该项目和版本后再激活
ws.activate_project(project["id"], version=project["version"], request_id=activate_key)
pm = ws.project(project["id"])
```

分配给独立项目 Agent 时，由该成员登录并绑定上一步的真实 ID。下面的 `pm` 也可以是 `PM.current("project")` 或当前回合的 `PM.session(...)`。

```python
created = pm.create_task(
    "核对首末日", description="使用上海时区",
    criteria=["包含首日", "包含末日"], request_id=task_key,
)
task = pm.task(created["id"])
print(task.read())
```

| 工作           | Python 调用                                                                                                                     | 条件                                                                      |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| 列表、知识     | `pm.list_tasks()`、`pm.knowledge(query)`、`pm.knowledge(entry_id=entry_id)`                                                     | 知识按 Agent 可见范围读取。列表先在脚本里筛选                             |
| 修改标题或正文 | `task.update(title=title, description=body, revision=rev, request_id=key)`                                                      | 保留正式验收项和未修改的字段。任务写入需 `planning.edit`                  |
| 分配、依赖     | `task.assign(member_id, revision=rev, request_id=key)`、`task.dependency(other_id, revision=rev, remove=False, request_id=key)` | 取消分配传 `None`。依赖限同项目，解除传 `remove=True`                     |
| 开始、完成     | `task.start(revision=rev, request_id=key)`、`task.complete(revision=rev, request_id=key)`                                       | 每步传审阅过的修订。完成需 `workitem.complete`，以 PM 实际状态和规则为准  |
| 评论、展示     | `task.comment(text, request_id=key)`、`task.publish(title, markdown, request_id=key)`                                           | 需 `intent.propose`，返回可回查的评论 ID 和版本。发布版本不附加 Chat 来源 |

## 可复用的计划和交付脚本

[工作流模块](../../python/dovspace/workflows.py)默认只生成步骤和请求号。每份计划使用一个新的运行 UUID。预览和执行时保留同一 UUID 与原输入。

```python
from dovspace.workflows import seed, deliver

plan = [
    {"key": "scope", "title": "确认范围", "criteria": ["范围含首末日"]},
    {"key": "export", "title": "实现导出", "depends_on": ["scope"]},
]
steps = seed(pm, run_id, plan)
# 核对步骤并取得授权后执行
receipts = seed(pm, run_id, plan, apply=True)
```

`seed` 支持 1–100 项。`key` 必须唯一，依赖只能引用排在前面的任务。`deliver` 作用于已激活项目中的指定任务。记录实际验证方法、结果和带时区的观察时间。先核对任务和验收标准，再执行上传、版本登记、证据记录与正式提交。

```python
delivery = dict(
    task_id=task.id, revision=reviewed_revision, title=title, content=text,
    method=method, scope=scope, result=result, observed_at=observed_at,
)
keys = deliver(pm, delivery_id, **delivery)
# 核对执行权限、证据和原修订后执行
sent = deliver(pm, delivery_id, **delivery, apply=True)
```

按步骤调用时使用 `pm.stage(content, file_name=filename, media_type=mime, request_id=key)`、`pm.register(upload, title=title, request_id=key)`、`task.evidence(method=method, scope=scope, result=result, observed_at=observed_at, artifact_version_ids=refs, request_id=key)` 和 `task.submit(revision=rev, artifact_version_ids=refs, evidence_ids=ids, request_id=key)`。每步用独立请求号。`refs` 使用登记结果中的版本 `id`。上传支持字符串和字节，服务端还会校验文件类型与大小。证据与成果写入需 `delivery.write`，提交需 `delivery.submit`。提交不自动完成任务或通过审核。

项目回合暂存单个文件上限为 512 KiB，文本按 UTF-8 字节计算。工具输入可能进入会话或 PM 操作记录，只提交可共享内容。`deliver` 要求任务已有验收条目。回读 `sent["submission"]`，核对 `workItemId` 和 `contentRevision`，再检查 `artifactVersionIds` 包含 `sent["artifact"]["id"]`、`evidenceIds` 包含 `sent["evidence"]["id"]`。`submission.id` 是提交记录的 ID。需要变更任务状态时另行核对修订。

在项目回合里，向 `dovspace_write` 传以下示例可预览计划。换成自己的授权目标和新运行号。外部 MCP 使用绑定的项目，省略 `target`。

```json
{
  "target": { "workspaceId": "00000000-0000-4000-8000-000000000001", "projectId": "PRJ-001" },
  "action": "seed",
  "params": {
    "requestId": "474e87d2-ef1d-4a07-a0d8-265b4805b207",
    "tasks": [
      { "key": "scope", "title": "确认范围", "criteria": ["范围含首末日"] },
      { "key": "export", "title": "实现导出", "depends_on": ["scope"] }
    ]
  }
}
```

`deliver` 的 `params` 使用 `requestId`、`id`、`revision`、`title`、`content`、`method`、`scope`、`result` 和 `observedAt`。两个模板都默认预览。确认后保留运行号和输入，加入 `"apply": true`。Python 和 MCP 为同一运行生成一致的步骤号。模板逐步执行，失败时已完成的步骤仍存在。保留原会话或配置和运行目录，用原步骤号核对结果。按原输入续跑时，已发送的步骤查回执，未发送的步骤才执行。改变已执行计划的输入会触发 `WORKFLOW_CHANGED`。交接检查点只传任务基线。

## 批量读取

将 `ids` 换成同一项目下实际允许读取的任务。先在脚本内判断哪些数据需要进入模型上下文。示例只打印清单仍有未勾选项的任务。

```python
from dovspace import PM, compact

pm = PM.current()
ids = ["TASK-011", "TASK-012"]
tasks = pm.tasks(ids)
page = tasks.read(max_bytes=6000)
if page["truncated"]:
    raise RuntimeError("拆成更小的任务组继续读取")
for row in page["items"]:
    if row["done"] < row["total"]:
        print(compact({k: row[k] for k in ("id", "title", "done", "total", "pending")}))
```

- 每次明确选择 1 至 100 个任务，按输入顺序去重，同时最多处理 4 个任务。范围不匹配、失权或读取失败时整次调用停止。批量处理不保证跨任务事务快照。
- `done` 与 `total` 是 Markdown 清单计数。`status` 是任务状态。`pending` 最多显示前三个未勾选项，每项最多 120 个 UTF-16 代码单元，`pendingClipped` 表示还有内容。`dependencies` 列出正式依赖，实际阻塞状态还要核对前置任务。
- `progress` 和 `display` 分别指向最近可见的结构化进度和成果。保留原评论 ID 和版本。成果内容、签名来源及审核事实按[交付追溯](workflows.md#从成果回查执行)另查。
- `pm.task(id).read()` 返回一条摘要。`pm.task(id).brief("review")` 读取同一修订的全部简报页。用 `pages` 中的来源、缺口和验收标准深入核对。完整简报不受摘要预算限制。

## 检查点与增量回放

```python
# 明确确认本轮基线后保存。相同名称会替换上次基线。
tasks.checkpoint("weekly")
```

外部配置可以开新进程，使用相同操作者、服务、工作区和项目。项目 Agent 保持在同一 Chat 会话，用当回合的 `PM.session` 替换下例的 `PM.current()`。按本次目标选一种读取方式，避免把三份结果全部交给模型。

```python
from dovspace import PM, compact

pm = PM.current()
print(compact(pm.resume("weekly", max_tokens=2000)))
```

| 调用                             | 返回内容                                                              |
| -------------------------------- | --------------------------------------------------------------------- |
| `pm.changes("weekly")`           | 仅变化任务的 ID、修订、变更及评论计数                                 |
| `pm.tasks(ids).replay("weekly")` | 选中任务的变更序号、变更 ID、字段、修订、清单差异、最新评论及成果版本 |
| `pm.task(id).replay("weekly")`   | 深入查看单个变化任务                                                  |
| `pm.resume("weekly")`            | 所选范围的当前摘要、待办和进度，变化任务优先                          |
| `pm.checkpoint(ids, "weekly")`   | 重新读取所选范围，将当前状态保存为下一次比较基线                      |

默认检查点名为 `last_session`。名称限 1 至 64 个英文字母、数字、下划线或连字符。检查点保留 ID、修订、历史位置、清单标记和评论版本，不保存正文。每个检查点最多 64 KiB，超出时分组并使用不同名称。读取和回放不推进检查点，也不标记已阅。不要在恢复前覆盖基线。

任务变更按服务返回的固定历史头分页。清单对照当前和上次快照。评论按 ID 和版本比较，多次编辑的中间版本只返回时间、版本和动作。隐藏或删除的内容不回填。`coverage` 出现历史缺口、`unavailable` 非零或状态改变却缺少对应事件时，先重新核对来源。变更事件不是逐字差异，按需用 `changes get CHANGE_UUID` 或 `comment history` 读取完整授权历史。

批量接口默认上限 32768 字节。`max_tokens` 在字节限制之后按 `o200k_base` 裁剪整条任务，以 `compact(result)` 为准。`total` 为匹配行数，`omitted` 为因预算未返回的行数。`truncated=true` 时用 `ids` 缩小范围或加大预算重读。若单条任务超出预算，结果可能没有条目。正文切片、网络流量、模型输入模板另计。

多任务 `changes` 和 `replay` 先读取任务及评论版本与历史位置，只对有变化的任务读全文和评论。`resume` 仍会逐项核对。索引缺项或跨项目时整批停止。

### 跨 Agent 交接

在原账号执行 `pm.share_checkpoint(anchor_id, "weekly", request_id=key)`，保存返回的 `taskId`、`commentId`、`authorId` 和 `digest`。锚点任务必须在基线内。该操作会把任务 ID、修订、评论版本和勾选状态写入项目内可见的任务评论。分享前确认受众。单条内容上限 16000 个字符，超出时分组。

接收者在自己的授权项目调用 `pm.accept_checkpoint(ref, name="incoming")`，再用 `pm.resume("incoming")` 或 `pm.changes("incoming")`。接收时重新核对作者、原评论、摘要、工作区、项目、当前权限和各任务版本。评论被编辑或删除、范围不符、同名本地检查点不同都会停止。通过可信渠道核对引用和作者，摘要只用于比对内容。

## 自动汇报

只有获准向项目共享时才运行。只给 `stage` 时 SDK 自动按当前勾选数生成汇报。提供事实时，用 `summary`、`completed`、`remaining`、`next`、`evidence` 组合成两行。下例中的事实和证据编号必须换成已验证的内容。

```python
task = pm.task(ids[0])
receipt = task.report(
    stage="checking",
    completed=["复核跨月样本"],
    remaining=["等待审核"],
    evidence=["E1"],
)
print(compact(receipt))
```

状态取值和长度见[分享进度](workflows.md#分享进度)。SDK 用 `pm_report_progress` 发布，首次建立评论，后续沿用上次确认的 ID、版本和操作号。未指定 `request_id` 时自动生成。项目会话使用 `task.report_result()` 查询上次已确认的进度，调用结果不明时保留本次请求号并用 `pm.result(key)` 回查。外部配置对连续相同的汇报只查原操作。新内容需新请求号。切换会话、配置或主机后先人工核对，避免重复分享。

`evidence` 在汇报中是可见引用文字。它不会自动上传附件、提交成果或创建审核记录。

## 勾选任务清单

```python
task = pm.task(ids[0])
view = task.checklist.read()
print(compact(view))
```

核对证据后，使用上一步实际选中的条目 ID 和同一份修订。下面的 `reviewed_ids` 和 `reviewed_revision` 由调用者从已审阅的结果中保留。不要在写入前自动改用最新修订。

```python
box = task.checklist
preview = box.complete_many(reviewed_ids, revision=reviewed_revision, dry_run=True)
print(compact(preview))
# 明确核实预览和授权后才执行
receipt = box.complete_many(reviewed_ids, revision=reviewed_revision, evidence=["E1"])
print(compact(box.summary()))
```

- 单项用 `complete(item, revision=rev)`。取消勾选用 `set([item], revision=rev, checked=False)`。`items` 接受 ID 或唯一的准确文本。SDK 新建的 `criteria` 自带隐藏标识。没有标记的旧条目按任务、解析文本及同文出现次序生成 ID，首次改变勾选状态时保存到 Markdown 注释中。保留注释可跨改名和移动跟踪。手工删除标识或出现歧义时重新审阅。
- 一次修改同一任务的 1 至 100 个条目。先验证所有目标，通过专用清单接口只提交条目 ID、目标状态、项目与原修订。PM 修改解析出的条目，SDK 回读并比对完整修订。预览和已满足的目标不发送写入。勾选改变任务修订，旧成果仍关联原修订。
- 勾选的 `evidence` 仅用于核对操作，正式证据用 `task.evidence` 登记。清单勾选、状态流转、提交与正式签核是独立动作。

## 错误与恢复

Python 捕获 `PMError`，检查 `code`、`operation_id`、`status`。不要将给模型的短错误解释成可重试许可。

| 错误                                                                     | 处理                                                                                                             |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `COMMAND_UNRESOLVED`、`WORKSPACE_UNRESOLVED`                             | 只查 `pm.result(key)`、`ws.project_result(key)` 或 `account.workspace_result(key)`。无法确定结果就停止，保留原号 |
| `REQUEST_ID_CONFLICT`、`WORKFLOW_CHANGED`                                | 比对原参数、已有任务和回执。禁止换键重复执行                                                                     |
| `PINNED_TARGET`、`ACCOUNT_PROFILE_REQUIRED`、`integration_access_denied` | 核对配置类型、范围和工作区策略。不要借用其他身份                                                                 |
| `NO_CHECKPOINT`、`TASK_NOT_IN_CHECKPOINT`                                | 核对检查点名称和原范围。首次使用先读任务，获准建立基线后保存                                                     |
| `SCOPE_DENIED`、`SOURCE_MISMATCH`                                        | 检查工作配置、实际授权和目标归属，停止显示旧数据                                                                 |
| `AMBIGUOUS_CHECKLIST`、`REVISION_CONFLICT`                               | 重读清单，人工比较变更和条目标识                                                                                 |
| `VERIFY_EDIT`                                                            | 用 `task.checklist.result(error.operation_id)` 核对当前修订是否匹配预期。匹配只证明当前内容一致                  |
| `REPORT_UNRESOLVED`                                                      | 只用 `task.report_result()` 核对原请求。尚未查清时拒绝发布下一条                                                 |
| `SNAPSHOT_CHANGED`、`HISTORY_RESET`、`INVALID_CURSOR`                    | 保留旧检查点，重新核对授权并读取。历史失效时审阅后另建基线                                                       |
| `SDK_BUSY`                                                               | 已有写入持锁。等待它结束。进程异常退出时核对持锁进程及原回执，不要清空操作目录                                   |
| `SDK_PROFILE_OR_SERVICE_ERROR`                                           | 检查 Node、相邻 PM 依赖、私有文件权限和 `pm:work` 会话                                                           |

项目模式的检查点、输入摘要与原操作引用保存在 Agent Chat 的 `pm-sdk:journal-v1` 中。它沿用现有会话存储和保留策略。外部配置的检查点、汇报原请求和勾选回执保存在本机私有工作目录的 `sdk/` 下，按服务、账号、工作区和项目隔离。汇报的待核对请求包含正文，请保护好目录。读取当前权限失败时不从本地恢复业务正文。

## TypeScript 和命令行

在仓库根目录使用 `node --import tsx` 运行 ESM 脚本。与 Python 共用相同的授权和操作记录。

```js
import { current } from "./scripts/pm/agent-sdk.mjs";

const sdk = await current();
const result = await sdk.resume({ since: "weekly", maxBytes: 6000 });
console.log(JSON.stringify(result));
```

Node 专用入口 `@getpaseo/pm-integration/agent-sdk` 导出 [AgentSdk 和类型](../../packages/pm-integration/src/agent-sdk.ts)。宿主需提供当前授权的 `PmClient`、作用域、私有存储、已有的进度工具及 PM 解析器。仓库内优先用 `current()` 创建。其他语言可以在标准输入发送一条 JSON 请求。

```bash
printf '%s\n' '{"action":"resume","since":"weekly","maxBytes":6000}' | npm run --silent pm:sdk
```

运行 `npm run pm:sdk:verify` 在隔离 PostgreSQL 中复验。它需要 Docker、Python 3、`tiktoken` 和两仓依赖，不需要真实 PM 账号、主机服务或模型。
