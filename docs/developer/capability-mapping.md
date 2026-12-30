# 同一项工作有哪些入口

[手册首页](README.md) · [Skill 选择](skills.md) · [PM 工具索引](reference/pm-tools.md) · [PM 操作索引](reference/pm-operations.md) · [Agent 路由](reference/agent-routes.md)

**先选动作，再看需要的身份。** 例如，审阅需求可以使用 `pm-requirement-review`。它可以根据已有材料写建议，也可以在获准后用 `pm_task_brief` 取简报。脚本可直接走 `task brief` 或 `taskBrief`，无需调用模型。

下表的 CLI 子命令接在 `pnpm run pm` 后。HTTP 栏使用 OpenAPI 的 operationId。`callPmAgentTool` 的工具名见同一行，参数通过 `arguments` 传入。标注“核心”的接口未全部写入 OpenAPI。各入口的分页参数和返回结构可能不同。

## 项目、任务和交付

[Agent SDK](agent-sdk.md) 提供 Python、JSON 和本地 MCP 入口。账号配置负责创建工作区、创建和激活项目。项目 Agent 使用当前回合的 `PM.session`，外部 Agent 使用绑定的项目配置。两者都可按授权执行清单、检查点恢复、增量回放、批量计划和正式交付。项目会话调用下表中的 PM 工具，外部 SDK 还使用[原生核心接口](pm-api.md#sdk-使用的核心接口)。知识和进度使用 `pm_knowledge_list`、`pm_knowledge_get` 和 `pm_report_progress`。

| 动作                     | 可选 Skill                         | PM 工具                                            | CLI 子命令                             | PM HTTP 操作或路径                                                                  |
| ------------------------ | ---------------------------------- | -------------------------------------------------- | -------------------------------------- | ----------------------------------------------------------------------------------- |
| 确认工作区和项目授权     | `project-management`               | 先按连接列出授权目标                               | `workspace list`、`workspace identity` | `listWorkspaces`、`getWorkspaceIdentity`                                            |
| 列出可见任务             | `issue-management`                 | `pm_query`                                         | `task list`                            | 核心 `GET …/core/items`                                                             |
| 读取任务和修订           | `issue-management`                 | `pm_read`                                          | `task read`                            | `getEntity`                                                                         |
| 读取版本、清单和历史位置 | `dovspace-agent-sdk`               | `pm_read_task_state`、`pm_read_review_state`       | `plugin call`                          | `callPmAgentTool`                                                                   |
| 按修订勾选清单           | `dovspace-agent-sdk`               | `pm_set_task_checklist`                            | `plugin call`                          | `callPmAgentTool`                                                                   |
| 按阶段读取简报           | `pm-requirement-review`            | `pm_task_brief`                                    | `task brief`                           | `taskBrief`                                                                         |
| 对照正式依赖             | `pm-plan-draft`                    | `pm_read_relations`                                | `context`                              | 核心 `GET …/core/context/{id}` 提供 Markdown 上下文，结构化关系走 `callPmAgentTool` |
| 查询项目知识             | `project-management`               | `pm_knowledge_list`、`pm_knowledge_get`            | `knowledge list`、`knowledge get`      | `projectKnowledge`，用 `action` 选择操作                                            |
| 提出知识修订             | `project-management`               | `pm_knowledge_propose`                             | `knowledge propose`                    | `projectKnowledge`。保存和审核由人操作                                              |
| 创建或编辑任务           | `issue-management`                 | `pm_create_task`、`pm_update_task`                 | `task create`、`task update`           | 核心 `POST …/core/items`、`PATCH …/core/entities/{id}`                              |
| 查任务讨论和版本         | `issue-management`                 | `pm_read_comments`、`pm_read_comment_history`      | `comment list`、`comment history`      | `getTaskComments`、`getTaskCommentHistory`                                          |
| 汇报或回查进度           | `issue-management`                 | `pm_report_progress`                               | `progress report`、`progress result`   | `callPmAgentTool`、`reconcilePmAgentTool`                                           |
| 阅读成果                 | `pm-project-story`                 | `pm_read_gallery`                                  | `gallery list`、`gallery get`          | `callPmAgentTool`                                                                   |
| 发布或编辑成果评论       | `issue-management`                 | `pm_create_comment`、`pm_edit_comment`             | `comment create`、`comment edit`       | `executeCommand`，使用 `CreateTaskComment` 或 `UpdateTaskComment`                   |
| 读取个人通知             | `pm-project-digest`                | `pm_read_notifications`                            | `notifications inbox`                  | `getNotificationInbox`，读取不会确认已阅                                            |
| 暂存文件并登记版本       | `dovspace-agent-sdk`               | `pm_stage_upload`、`pm_register_artifact`          | `plugin call`                          | `callPmAgentTool`                                                                   |
| 记录证据或提交结果       | `dovspace-agent-sdk`               | `pm_record_evidence`、`pm_submit_work_item_result` | `evidence record`、`submission create` | `executeCommand`，使用 `RecordEvidence` 或 `SubmitWorkItemResult`                   |
| 对照标准、正式签核       | `pm-evidence-review` 只做分析      | `pm_read_review_state` 只读，签核由人完成          | `review record` 仅限实际人工审核后     | `executeCommand`，使用 `RecordReview`                                               |
| 核对业务命令             | 无需 Skill                         | 按原命令 ID 查询                                   | `command receipt`                      | `getCommandReceipt`                                                                 |
| 核对外部工具操作         | 无需 Skill                         | 使用原请求文件                                     | `plugin result`、`plugin check`        | `reconcilePmAgentTool`                                                              |
| 跟踪变更                 | `pm-project-digest` 可总结已读资料 | `pm_read_change_history` 查历史                    | `changes list`、`events watch`         | `getChanges` 查增量，`subscribeEvents` 订阅事件                                     |

“可选 Skill”表示它能帮助处理这一阶段的材料。各 Skill 的只读限制仍然有效。只读工具也可能留下访问记录。工具参数、范围和最低能力见[工具索引](reference/pm-tools.md)，使用前再核对当前 `available`。

## 执行和来源

下列路径使用 [Agent 直连前缀](agent-api.md)。PM 网关将 `/agent/api/*` 转发到相应的 `/api/*`。

| 要查的事实                 | CLI 或页面                                    | HTTP 入口                                                                    |
| -------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------- |
| 当前执行目录               | `agent folder list`                           | `GET /api/agent-workspaces`                                                  |
| 会话与消息                 | `agent session list`、`agent session history` | `GET /api/chat/threads`、`GET /api/chat/threads/:id/history`                 |
| 某回合的原生输出           | `agent generation output`                     | `GET /api/chat/generations/:id/output`                                       |
| 此 Provider 是否发现 Skill | 安装面板选执行目录后核对                      | `POST /api/providers/:instanceId/skills/refresh`                             |
| 该回合是否有 Skill 事件    | 工作台的发布回执                              | `GET /api/chat/threads/:id/skill-evidence`                                   |
| PM 原生协作 Run            | 工作台的会话与运行                            | `GET /api/collaboration/runs/:id`                                            |
| 指定成果的原操作           | 工作台的发布运行                              | `GET /api/collaboration/runs/:id/operations/:operationId` 或回执中的工具链接 |
| Paseo 主机回传             | 工作台的 Paseo 来源                           | PM 操作 `listPaseoRuns`，单独核对主机及任务绑定                              |

如果两个入口给出的结论不同，先比对身份、工作区、项目、任务修订、发布 ID 和版本，再检查分页与授权。参见[同一任务演练](workflows.md)。
