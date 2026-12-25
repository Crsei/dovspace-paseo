---
name: dovspace-agent-sdk
description: 在授权项目用 Dovspace Agent SDK 编写和分配任务、管理依赖、恢复上下文、勾选清单、提交成果和完成任务。需要独立管理配置时可创建 PM 工作区和项目。适用于需要少量上下文的重复操作。仓库本地计划和正式审核另行处理。
---

# Dovspace Agent SDK

在 Paseo 仓库根目录使用 Node 24 和 Python 3。先按[项目操作规范](../../../docs/pm-integration.md#project-work)核对操作者、工作区和项目。对真实项目写入前，确认用户已授权该动作，浏览器中身份、目标任务及修订一致。不要替换凭据或把私人记录写入共享报告。

```bash
PYTHONPATH=python python3 -B - <<'PY'
from dovspace import PM, compact
pm = PM.current()
print(compact(pm.resume(max_bytes=6000)))
PY
```

- 首次没有检查点时，用 `pm.tasks(ids).read()`，传明确的任务 ID 列表。需要原文再用 `pm.task(id).brief("review")`。先在脚本内筛选，向模型只返回所需字段。
- 已有检查点时，`pm.changes()` 找变化，`pm.tasks(ids).replay()` 核对变更及证据版本。遇到 `truncated`、来源缺口或未读项，缩小范围继续查。确认交接范围后才用 `pm.checkpoint(ids)` 保存下一基线。不要在恢复前覆盖它。
- 获准汇报时用 `task.report(stage="checking", completed=[...], remaining=[...], evidence=[...])`。只列已核实事实。结果未知时只用 `task.report_result()` 查原请求。
- 勾选前用 `task.checklist.read()` 取条目 ID、原修订。按证据选项，先 `complete_many(keys, revision=rev, dry_run=True)` 再按同一版本写入并回读。冲突先重审，`VERIFY_EDIT` 用 `task.checklist.result(operation_id)` 对比。勾选不等于正式签核。

- 创建任务用 `pm.create_task(title, description=body, criteria=items, request_id=key)`，保留真实 ID。获准编辑、分配、启动或完成时，用 `task.update`、`assign`、`start`、`complete` 并传入审阅时的 `revision`。缺少依赖、证据或权限时报告缺口。结果未知先查 `pm.result(key)`。
- 外部 Agent 用独立的 `PM.current(profile)`，或者已配置的 `dovspace_read`、`dovspace_help` 和经授权开启的 `dovspace_write`。仅在明确要求在授权范围内管理 PM 工作区和项目时用独立的 `PM.account(profile)`。不要用它替换本仓库的 `pm:work` 身份。
- 用 `dovspace.workflows.seed` 或 `deliver` 预览任务计划或交付步骤，确认授权后传 `apply=True`。计划运行 UUID 与输入保持一致。分享检查点会公开版本元数据，需要获得分享许可。需要绑定 Chat 运行的发布继续使用原会话工具。

在 PM Chat 项目回合内，使用宿主提供的 `PM.session(workspace_id, project_id, bridge=bridge_url)`。当前回合可直接执行上述清单、检查点、回放和交付步骤，也可用 MCP 的 `seed` 和 `deliver`。状态操作出现 `APPROVAL_REQUIRED` 时等待 PM 操作者审批，再查原操作并回读。单次暂存上限 512 KiB，仅提供可共享内容。不要把回合地址、私有资料或凭证写入任务。

[参数、示例和恢复规则](../../../docs/developer/agent-sdk.md)
