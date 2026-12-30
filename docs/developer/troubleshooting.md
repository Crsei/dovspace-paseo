# 排错与恢复

[手册首页](README.md) · [身份与权限](authentication.md) · [业务演练](workflows.md)

先分清**读失败**和**写入结果未知**。读请求可以在权限和版本核对后重新获取。对已发出的写请求，先保存原请求、目标和唯一标识。不要换一个 ID 再发。

## 写入结果未知

| 发出的动作         | 留存的标识                         | 先做什么                                                                                                  |
| ------------------ | ---------------------------------- | --------------------------------------------------------------------------------------------------------- |
| 创建任务或实体     | `Idempotency-Key` 与对象类型       | `creation-attempt get KEY --kind task` 或 `--kind entity`                                                 |
| 修改任务字段或正文 | 审阅时的 `revision`、预期内容      | `task read ID` 或 `file ID` 对比来源。原内容已变时人工合并                                                |
| 评论、通知、知识   | 原 UUID                            | 对应的 `comment receipt`、`notifications receipt` 或 `knowledge receipt`，传 `--request-id`。知识另带项目 |
| 更新进度           | 原文件、任务、项目和请求 ID        | `progress result`，见[原回执字段](workflows.md#分享进度)                                                  |
| 调用外部工具       | 原文件、服务、身份和 `operationId` | `plugin result --file ORIGINAL.json`，再用 `plugin check --file RESULT.json` 检查完整结果                 |
| PM 业务命令        | `commandId`                        | `command receipt UUID` 或 `GET …/commands/{commandId}`                                                    |
| Chat 发消息        | 原会话与提交键                     | `agent message submission SESSION_ID ORIGINAL_KEY`                                                        |
| 协作运行           | `run.id`、`requestId`、原始输入    | `GET /api/collaboration/runs/:id`，核对原操作和回合                                                       |

`unknown`、`running`、`pending_approval`、不可见或查无回执时保留未决。审批由有权操作者处理。断线不会撤销已提交的副作用。

## 常见故障

| 现象                                       | 检查与处理                                                                                                                                              |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `401`、`access_required`                   | 区分 PM 登录与 Agent 访问。核对服务地址、凭据所属源及会话有效期，按对应入口重新登录                                                                     |
| `403`、`permission_denied`、`cross_origin` | 核对浏览器同源、当前操作者、工作区、项目授权和所需能力。撤权后停止订阅和显示旧内容                                                                      |
| `404`、`not_found_or_forbidden`            | 检查完整工作区、项目、任务和版本。服务可能隐藏无权访问的对象，不能据此重新创建                                                                          |
| `409`、`REVISION_CONFLICT`                 | 重新读任务源修订，展示差异，复核后再决定是否修改。评论编辑核对评论版本                                                                                  |
| `400`、`422`、`agent_tool_invalid_input`   | 用[字段查询脚本](examples/README.md)核对必填字段、枚举、空值和分页上限。不同工具的 `after`、`cursor`、`bodyOffset` 不可混用                             |
| `410`、`invalid_cursor`、`cursor_expired`  | 丢弃失效页或订阅检查点，重新获取授权快照，再从新游标开始                                                                                                |
| `429`、`503`、超时或响应损坏               | 限流时遵从服务提示。只读请求可退避。已经发送的写入先查原操作                                                                                            |
| `CLI_PROJECT_MISMATCH`                     | 核对任务或实体实际项目与工作配置。不要借另一个账号或插件绕过范围限制                                                                                    |
| `CLI_TOOL_UNCONFIRMED`                     | 核对实际工具返回的状态、可见性和错误，按原请求恢复                                                                                                      |
| `Private credential storage …`             | 检查私有目录和全部父路径。目录须本人所有且权限为 `0700`，文件为 `0600` 普通文件。拒绝符号链接和不安全的共享可写父目录。改用独立私有目录，保留原操作记录 |
| 安装后显示等待原生会话                     | 确认选中同一 Provider 实例、目录和修订。按需新开会话再核对。发现成功后仍需单独核对[调用记录](agent-api.md#核对技能调用)                                 |
| 已有成果却找不到运行                       | 比对发布 ID、版本、原操作和任务修订。手工编辑、来源不可用或无读取权限时不能沿用旧归属                                                                   |
| 网关正常但接口不存在                       | 区分 PM 与 Agent 前缀，比较实际 `/openapi.json` 和本地版本。就绪探针无法证明所有功能可用                                                                |

## 分享排错材料

可以保留脱敏后的入口、方法、错误码、HTTP 状态、修订前缀和是否收到原回执。不要公开完整日志、请求文件、访问令牌、Cookie、私人路径或真实项目正文。遇到任务已变或审批权变化时，说明谁还需要做什么决定。
