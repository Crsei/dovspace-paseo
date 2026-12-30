# 从周报需求到成果复核

[手册首页](README.md) · [能力对照表](capability-mapping.md) · [隔离演练](examples/README.md)

假设周报只导出了 2 月 28 日，漏了 3 月 1 日。我们要判断问题来自日期范围还是时区，并让审核人能回到当时的需求和成果。若需求来自群聊，先看[如何从 Bots 原消息发起工作并跟踪返工](bots.md#从讨论到返工)。

先在 Paseo 根目录运行 `npm run pm:docs:example`。它在隔离项目验证简报读取、分页和进度查证。本页其余步骤是实际工作时的操作指南。真实写入、派发、审核需分别获得授权。

## 确认需求

完成[身份与项目核对](authentication.md#在本仓库操作真实项目)。以下命令在 Paseo 根目录执行，所有变量来自同一工作区、同一项目。用实际任务 ID 设置 `TASK_ID`。将审阅过的完整 `data.sourceRevision` 保存为 `REVISION`。

```bash
npm run pm:work -- task read "$TASK_ID"
npm run pm:work -- task brief "$TASK_ID" --revision "$REVISION" --stage analysis
npm run pm:work -- knowledge list --query 时区
npm run pm:work -- knowledge get "$KNOWLEDGE_ID"
```

- 让 `pm-requirement-review` 识别缺失的边界。例如，“包含起止日”仍缺少按哪个时区计算的决定。
- 通过 `pm_task_brief` 或 `GET …/brief` 对照同一份简报。比较任务 ID、修订、逐条标准和来源。另一份知识文档有独立的版本与 `currentRevision`。
- 如需询问负责人，回到原讨论。`notifications inbox` 只读。通过 `comment list` 和 `comment history` 核对回复及修订，确认时区决定后再改任务。改变任务修订后需要重新读取简报。

## 分享进度

仅在被明确指派、获准分享时使用。先将下面的 JSON 保存到新的私有文件，`CHECKPOINT` 指向此文件。生成一次 UUID，例如运行 `node -p "crypto.randomUUID()"`，在发送前把结果和文件路径一起保存。将这个 UUID 设为 `ORIGINAL_ID`。

```json
{
  "stage": "checking",
  "summary": "已复现跨月导出遗漏 3 月 1 日",
  "next": "按确认后的上海时区核对起止两天",
  "previous": null
}
```

`stage` 允许 `working`、`checking`、`blocked`、`finished`、`stopped`。`summary` 和非空的 `next` 各用一行、1 至 320 个字符，不能包含反引号。没有下一步时传 `null`。进度可被项目成员看到，避免写入私有对话、路径和凭据。

```bash
# 初次写入，只执行一次
npm run pm:work -- progress report "$TASK_ID" --file "$CHECKPOINT" --request-id "$ORIGINAL_ID"
```

若未收到确认，保留原文件和原 ID，只执行原操作查询。

```bash
npm run pm:work -- progress result "$TASK_ID" --file "$CHECKPOINT" --request-id "$ORIGINAL_ID"
npm run pm:work -- progress get "$TASK_ID"
```

下一次实际进展写新文件，使用新的请求 ID。把上一次成功响应中的下列字段放入 `previous`，才能更新同一条进度。

| 新文件字段             | 来自上次确认回执      |
| ---------------------- | --------------------- |
| `previous.id`          | `items[0].id`         |
| `previous.version`     | `items[0].version`    |
| `previous.operationId` | `receipt.operationId` |

若只有评论正文或 `progress get` 的结果，先找回原操作。不要从列表猜操作 ID，也不要用 `previous: null` 绕过冲突。

## 发布成果与反馈

在需要分享实际成果时，使用工作台认可的完整 `pm-display` 代码块。以下是待审核样例，替换为有依据的实际结果再发布。

````text
```pm-display markdown 跨月周报复验
约定时区为 Asia/Shanghai。待核对两天的导出条数和原始样例。
```
````

有发布授权时，可以把完整内容交给 `pm_create_comment`、`comment create` 或 `CreateTaskComment`。这是同一动作的三种入口，选择一个。人工发出的评论保留人工来源。若需要真实运行来源，应由绑定该任务修订的 Agent 通过受信任的服务完成发布，正文写入 Run ID 无法建立这种关联。

从 `gallery list` 的 `items[].id` 取得 `ENTRY_ID`。发布项形如 `display:<评论 UUID>`。使用实际项目号、任务号和该评论的 UUID 回查历史。

```bash
npm run pm:work -- gallery list --task "$TASK_ID"
npm run pm:work -- gallery get "$ENTRY_ID" --task "$TASK_ID"
npm run pm:work -- comment history "$TASK_ID" "$COMMENT_ID" --project "$PROJECT_ID"
```

`gallery get` 返回当前可见版本。精确回看旧版要在工作台选择对应版本，或读有权查看的评论历史。两次独立发布都可能是 v1。同一发布的人工编辑可以是 v2。

## 从成果回查执行

1. 在工作台选择成果及版本，打开「发布运行 → 查看发布回执」。在 `pm_read_gallery` 的 `properties` 中按 `field` 查找 `taskRevision`、`runId`、`operationId`。缺少归属时保留未知。
2. 按[会话与运行查询](agent-api.md#协作-run-与成果)核对原任务修订、Agent 版本、Run、回合、原操作、评论 ID 和版本。旧修订只读，人工修改后的版本不能沿用创建者的执行来源。
3. 让 `pm-evidence-review` 逐项核对两天是否各出现一次、时区是否符合决定、证据是否属于这一版。执行结束、发布成功、提交结果、正式审核和任务完成分别记录。
4. 需要正式提交时先核对 `task read` 中的标准、数值 `contentRevision` 和当前版本。审核人依据实际材料决定后才能记录审核。最后用 `pm-project-story` 整理返工原因和结果，说明尚未核实的部分。

## 对照已验证的记录

- [简报、知识、进度、成果、通知和原操作](../qa-evidence/pm-project-flow/README.md)使用隔离任务 `TASK-007`。
- [两次真实运行、人工修订与撤权](../qa-evidence/pm-publication/README.md)使用另一份隔离任务 `TASK-011`。这份证据验证来源匹配，模型正文仍需审核。

不能把这两份记录合并为同一任务从 Bots 派发到人工签核的证明。
