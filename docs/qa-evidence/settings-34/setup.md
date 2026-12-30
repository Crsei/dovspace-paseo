# 接入所需资料与配置

请先指定要使用的服务、工作区、项目范围和负责接入的管理员。按需选择，所有入口默认关闭。原有成员、管理员、项目授权和旧草案不会自动转成第三方授权。

服务端私密配置由部署负责人写入。**不要在聊天中发送密码、令牌、私钥、验证码、会话材料或真实断言。** 对外接入只转发所需的 HTTPS 路径。回调、目录或仓库接收地址须从提供方可达。请勿把开发主机、整个网关或 Agent 端口直接开放到公网。启用前确认代理保留所需的原始请求体和请求头、关闭敏感日志，并先使用测试身份和测试目标。

## 第 24–37、45、46、64 项 Slack 投递

旧版本这 17 项都同时缺 PM 投递实现和 Slack 安装授权。PM 现有通知路由可复用，但原先未绑定 Slack 身份、没有频道核验、发送队列或送达状态。此次新增的是管理员自有 Slack App 的机器人直连。每套 Worker 绑定一个 PM 工作区和一个 Slack 工作区。部署及授权后仍须本人或管理员选择并启用，不导入旧草案，不更改 PM 成员权限。

### 需要提供的内容

1. 部署人员在 Worker 私密环境指定 `PM_SLACK_ENABLED=true`、`PM_SLACK_WORKSPACE_ID`（现有 PM 工作区 UUID）、`PM_SLACK_TEAM_ID`（Slack 工作区 ID，T 开头）、`PM_SLACK_BOT_TOKEN`（在该 Slack 工作区安装应用后签发的 xoxb 机器人令牌）。凭据只进 Worker 密钥配置。请勿把令牌发到聊天、代码库或网页上。
2. Slack 管理员授予机器人 `chat:write`。私信另需 `users:read`。公开频道另需 `channels:read`，私有频道另需 `groups:read`。调整 scopes 后在目标工作区重新授权。频道需明确邀请机器人。共享频道和跨工作区成员不支持。
3. PM 工作区管理员在已授权应用中允许 Slack 写入、批准来源 `https://slack.com`，满足当前集成开关、审查、健康检查和审批要求。零数据保留策略开启时暂停投递。工作区策略关闭或权限变更均会在发送前重查。恢复授权前请复核已有启用项。
4. 只发送新事件的类别和登录 PM 提示，无业务正文、项目名、成员名或链接。系统保留订阅、去重标识及最近投递状态，Worker 清理超过 30 天的完成记录。未确认发送结果不自动重投。Slack 明确限流按 Retry-After 延后，最多尝试四次。状态“Slack 已接收”仅表示平台确认收件。

| 项                         | 已实现的触发或操作                                          | 还需用户选择                                                                                                  |
| -------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| 24 启用 Slack 通知         | 本人验证成员 ID，10 分钟私信验证码，确认后仍默认关闭        | 本人 U 或 W 开头 ID，私信验证码，选至少一类后开启                                                             |
| 25 任务分配                | 指派给我的任务、新分配和团队分配提醒                        | 在 24 选择任务分配                                                                                            |
| 26 状态变化                | 本人负责或收件箱可见的任务状态和完成变化                    | 在 24 选择状态变化                                                                                            |
| 27 评论与回复              | 收件箱实际路由给本人的评论事件                              | 在 24 选择评论与回复                                                                                          |
| 28 提及                    | 收件箱确认提及本人                                          | 在 24 选择提及                                                                                                |
| 29 表情回应                | 可见项目中他人对任务评论的回应                              | 在 24 选择表情回应                                                                                            |
| 30 关注的内容              | 已关注任务产生收件箱通知                                    | 先关注任务，再在 24 选择关注的内容                                                                            |
| 31 文档变更                | 可见项目的正式文档创建或修订                                | 在 24 选择文档变更                                                                                            |
| 32 进展更新                | 可见项目记录变更和个人汇报提醒                              | 在 24 选择进展更新，按需配置项目提醒                                                                          |
| 33 提醒与截止日期          | 已分配或已通知任务的截止日变化、SLA 提醒                    | 在 24 选择提醒与截止日期，按需配置 SLA                                                                        |
| 34 自动化                  | 本人自动化执行结果和路由给本人的自动化事件                  | 在 24 选择自动化                                                                                              |
| 35 应用与集成              | 本人集成连接变更，管理员另收授权及审批动态                  | 在 24 选择应用与集成                                                                                          |
| 36 账单                    | PM 预算、阈值提醒和套餐申请审批动态，限相关管理员           | 管理员在 24 选择账单，按需配置预算。外部支付账单不在 PM 内                                                    |
| 37 评审                    | 可见项目中他人通过或要求修改的评审                          | 在 24 选择评审                                                                                                |
| 45 发送项目更新至 Slack    | 已验证频道接收工作区项目记录动态与日程当天 09:00 的汇报提醒 | 管理员配置 46，按需配置汇报日期、周期间隔和时区，再显式开启                                                   |
| 46 目标频道名称或 ID       | 校验本地、存续、机器人已加入的频道，保存稳定 ID             | 公开频道名称或频道 ID。名称最多查前 5 页，每页 200 条，私有或未找到时请用 ID                                  |
| 64 战略计划 Slack 通知频道 | 在已核验频道发送目标变化提示和周期提醒，首次采样建立基线    | 管理员提供独立的频道名称或 ID，明确开启，按需配置战略计划周期与时间。两类周期提醒均使用项目提醒时区，默认 UTC |

同一事实满足多个个人类别时只发送一次。个人收件箱只处理新的未读、未归档事件。查询过去 24 小时内、最近一次启用或调整类别之后的活动，周期提醒只处理当天到期项。服务端只能确认 Worker 配置和心跳，实际令牌、成员和频道权限会在核验与发送时向 Slack 复核。

官方依据见 [auth.test](https://docs.slack.dev/reference/methods/auth.test/)、[users.info](https://docs.slack.dev/reference/methods/users.info/)、[conversations.list](https://docs.slack.dev/reference/methods/conversations.list/)、[conversations.info](https://docs.slack.dev/reference/methods/conversations.info/)、[chat.postMessage](https://docs.slack.dev/reference/methods/chat.postMessage/) 和 [Slack 限流说明](https://docs.slack.dev/apis/web-api/rate-limits/)。

## 第 38–44、65–69 项仓库接入

这 12 项原来都缺 PM 端的对接逻辑。已有的自动化连接和评审链接工具不能直接提供事件分发、个人筛选、合并和回链。新接入独立启用，不沿用已有凭据或把本地草案直接转成授权。已配置的旧团队映射仍可导出。

所有仓库开关默认关闭。个人在「代码与评审」保存偏好，管理员在「GitHub → 提交、评审与回链」查看 GitHub.com 或 GitLab.com 项目和仓库，批准并打开同步。第 40–44 项通过该用户的「我的评审提醒」查看，每个仓库显示最近 30 条，不会发送邮件或移动推送。旧草案不自动生效。

| 编号及选项                  | PM 已实现的行为                                                                                                                             | 在共用接入条件之外需要提供或启用的内容                                                                                                                                                                                                                    |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 38 自动将草稿 PR 转为待评审 | 验证作者、项目权限、同仓库来源、当前草稿和 SHA，打开、重开、推送后调用 [GitHub GraphQL](https://docs.github.com/en/graphql/reference/pulls) | GitHub Pull request 事件，作者账号映射、计划编辑权、个人开启、可读写 PR 的令牌、服务端 allowReady                                                                                                                                                         |
| 39 合并策略                 | 以个人策略预选，或逐次选择，检查 PR/MR 与完整 SHA 后明确确认。GitHub 支持仓库默认、压缩、变基、合并提交，GitLab 支持默认或压缩              | allowMerge、工作区管理员兼交付评审权，平台的 PR/MR 读取和合并权限、允许相应策略的分支规则，操作时输入编号与核对过的 SHA。[GitHub 合并 API](https://docs.github.com/en/rest/pulls/pulls) 和 [GitLab 合并 API](https://docs.gitlab.com/api/merge_requests/) |
| 40 评论与评审               | 按全部、排除机器人、关闭筛选，限 PR/MR。GitLab 未标明人类身份的事件仅进入「全部」                                                           | GitHub 的 issue_comment、pull_request_review、pull_request_review_comment，或 GitLab 评论与合并请求事件                                                                                                                                                   |
| 41 个人评审请求             | 按被请求人的账号映射投递，只显示本人提醒                                                                                                    | GitHub pull_request 的 review_requested 或 GitLab 合并请求中的新增评审人                                                                                                                                                                                  |
| 42 GitHub 团队评审请求      | 按团队实时名单投递，可限制至 10 人及以下。人数达到 1000 时保守拒绝，防止按截断名单投递                                                      | GitHub 组织、团队评审请求事件、能读取[团队成员](https://docs.github.com/en/rest/teams/members)的令牌                                                                                                                                                      |
| 43 检查失败                 | 检查未通过时链接到 PR 或提交                                                                                                                | GitHub 的 check_run、check_suite 或 GitLab Pipeline 失败事件                                                                                                                                                                                              |
| 44 移出合并队列             | 处理被移出队列的 PR，链接到原 PR                                                                                                            | GitHub 仓库启用合并队列，接收 [pull_request 的 dequeued 动作](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)                                                                                           |
| 65 合并时关联或创建任务     | 按标题或分支名中的 TASK-编号关联本项目，已有链接优先复用，未引用编号时新建任务。幂等命令保留回执                                            | 合并事件、管理者计划编辑权、工作区批准写入。无需额外仓库 API 令牌                                                                                                                                                                                         |
| 66 关联提交和任务           | 解析 push 中的提交消息，关联当前项目的有效 TASK-编号                                                                                        | 推送事件、提交消息包含 TASK-编号，无需额外仓库 API 令牌                                                                                                                                                                                                   |
| 67 将 PR 负责人视为所有者   | 复查平台当前唯一负责人及其项目范围，仅填写尚未分配的任务                                                                                    | 编号映射、读取 PR/MR 的令牌、负责人可读该项目、管理者计划编辑权及批准写入                                                                                                                                                                                 |
| 68 私有仓库评论回链         | 合并后查验仓库可见性和 SHA，仅发布任务编号及链接。拒绝内部可见性                                                                            | 可信 PM HTTPS 根地址 backlinkOrigin、仓库读取及评论发布权限、工作区批准写入                                                                                                                                                                               |
| 69 公共仓库评论回链         | 额外要求部署端和工作区显式允许公开，不发送标题和正文                                                                                        | 第 68 项的配置、allowPublicBacklinks、管理员确认公开工作区与任务编号。使用 [GitHub 评论](https://docs.github.com/en/rest/issues/comments) 或 [GitLab MR 评论](https://docs.gitlab.com/api/notes/)                                                         |

### 共用接入条件

- 提供平台、完整仓库路径和平台数字仓库 ID、目标 PM 工作区 UUID、项目 PRJ 编号、平台用户数字 ID 与 PM 用户 UUID 的一对一映射。第 38、42、44 项限 GitHub。当前固定使用 GitHub.com 与 GitLab.com，未开放自建域名。
- 每个仓库配置独立回调 ID 和密钥，选择上表所列[GitHub 事件](https://docs.github.com/en/webhooks/webhook-events-and-payloads)或 [GitLab 事件](https://docs.gitlab.com/user/project/integrations/webhook_events/)。需公网可达的 HTTPS 地址，指向 PM 的 POST `/api/v1/repository-events/{id}`，内容类型 application/json，保留原始请求体和平台事件标头。[GitHub 签名验证](https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries)使用 X-Hub-Signature-256，GitLab 使用 X-Gitlab-Token。每次最多 2 MiB、200 个引用任务的提交、每条最多 20 个任务编号，仅处理事件自带的提交。
- 管理员在工作区应用权限批准来源 https://api.github.com 或 https://gitlab.com，按需开通读写。还需允许导入、自动化、Webhook、对应仓库与来源。在零保留、禁止外联或审批不符时不会开启。映射或发起管理员的授权版本变动后需重审规则。
- 密钥和令牌由部署管理员通过私有文件配置，不应发送到对话。将 PM_REPOSITORY_BINDINGS_FILE 指向 PM API 运行用户独占、绝对路径、0600 的 JSON 文件，重启 API 加载。示例只展示字段名和占位符，按实际需要开启权限，令牌由部署端负责更新。

```json
[
  {
    "id": "<随机绑定 UUID>",
    "workspaceId": "<工作区 UUID>",
    "projectId": "PRJ-001",
    "host": "github",
    "repository": "owner/repo",
    "repositoryId": 1234,
    "webhookSecret": "<仓库独立的至少 24 字符随机密钥>",
    "identities": { "12345": "<PM 用户 UUID>" },
    "token": "<按需配置的最小权限令牌>",
    "allowReady": false,
    "allowMerge": false,
    "backlinkOrigin": "https://pm.example.org",
    "allowPublicBacklinks": false
  }
]
```

## 第 85 项 Google 登录与第 87 项 SAML 单点登录

本轮之前，两项均没有可用的身份验证与绑定流程。原有邮箱密码和通行密钥照常可用。新增入口默认关闭。仅在对应部署配置有效、工作区管理员用当前密码确认启用后，原有成员才可使用当前 PM 密码确认绑定自己的外部身份。绑定后可登录整个 PM 账号，沿用账号已有的工作区和项目授权。系统不按邮箱自动绑定或创建账号，也不改变任何成员角色。解除绑定、停用入口都不会主动撤销现有 PM 会话，必要时另到会话页管理。

### 两项共用

1. 确认用于登录的工作区 UUID 和独立浏览器入口。部署负责人在 PM API 指定 `PM_FEDERATION_WORKSPACE_ID`、`PM_FEDERATION_ORIGIN`。后者须是无路径、无末尾斜杠的 HTTPS 来源，且应与允许的公开来源一致。HTTPS 设置 `COOKIE_SECURE=true`。仅本地开发支持 HTTP 的 `localhost`，如 `http://localhost:3224`。使用独立窗口，嵌入页不直接开始跳转。
2. 一个部署绑定一个工作区、每种方式各一组身份提供方。其他工作区保持原有登录方式。回调路径须原样到达 PM 网关，不能由反向代理转到通用 PM API 或静态 Web，不能记录回调查询、断言或请求正文。不要直接公开整台本机 Agent 主机。
3. 密钥由管理员保存在部署主机的权限受限文件中，API 配置只填写绝对文件路径。私密文件仅供服务账号读取，例如权限 0600。不要向聊天、工单、前端或源代码提供密钥、密码、授权码、断言或真实令牌。更新配置后需要按正常部署流程重启 PM API，再在「工作区安全 → 外部身份登录」确认配置与启用状态。
4. 保留邮箱密码回退。成员权限版本、PM 密码凭据版本或相关信任配置变化后，旧绑定可能失效。使用邮箱密码登录，检查配置，先解除旧绑定再重新绑定。信任配置标识变化须重新启用并重新绑定。

### 85　Google 登录

- 需要指定 Google Cloud 项目、Web 类型 OAuth 客户端 ID、允许使用的账号或测试用户、OAuth 同意屏幕。可选明确限定的 Workspace 托管域名。客户端密钥由部署负责人直接写入主机私密文件。
- 设置 `PM_GOOGLE_CLIENT_ID`、`PM_GOOGLE_CLIENT_SECRET_FILE`，可选 `PM_GOOGLE_HOSTED_DOMAIN`。登记精确回调 `<PM_FEDERATION_ORIGIN>/pm-api/api/v1/auth/federation/google/callback`。这是 GET 回调。
- 登录使用授权码、S256 PKCE、state、nonce，申请 `openid email`。服务端验证 Google 签名、签发者、目标客户端、有效期、已验证邮箱及可选托管域。绑定使用稳定的 sub，不使用邮箱进行账号猜配。
- [Google OpenID Connect 文档](https://developers.google.com/identity/openid-connect/openid-connect)

### 87　SAML 单点登录

- 需要企业 IdP 的准确 Entity ID、HTTPS 登录地址及有效的 RSA 签名公钥证书。需要给 PM 服务提供方指定独立 Entity ID，并在服务主机配置成对的 RSA 签名私钥和公钥证书。不要向聊天提供任何私钥。
- 设置 `PM_SAML_IDP_ISSUER`、`PM_SAML_ENTRY_POINT`、`PM_SAML_IDP_CERT_FILE`、`PM_SAML_SP_ENTITY_ID`、`PM_SAML_SP_CERT_FILE`、`PM_SAML_SP_PRIVATE_KEY_FILE`。
- 从工作区安全页或 `<PM_FEDERATION_ORIGIN>/pm-api/api/v1/auth/federation/saml/metadata` 下载服务方元数据，交给 IdP 管理员登记。ACS 为 `<PM_FEDERATION_ORIGIN>/pm-api/api/v1/auth/federation/saml/acs`。使用 SP 主动发起、签名的 Redirect 登录请求、HTTP POST 返回、持久 NameID、签名的 Response 和 Assertion。IdP 须回传 RelayState、InResponseTo、受众、Recipient、Destination 及有效的时间条件。
- 支持已签名的未加密断言。没有实现 IdP 主动登录、加密断言、多 IdP 或跨服务统一登出。目录同步另由 SCIM 管理。
- [Node-SAML 官方实现及配置](https://github.com/node-saml/node-saml)

## 第 88 项　SCIM 用户同步

工作区管理员决定是否允许目录管理新成员。仅支持已核实的本地 PM 账号，每个账号只映射一个目录用户名。指定项目必须存在且可用。服务端不会接管历史成员或手工授权。同步只授予指定项目的 `domain.read`。管理员授权版本改变后请复核映射。应先核对已有授权和负责的工作，再在目录端停用账号。

1. 指定工作区 UUID、仍有管理权的操作人 UUID 及其授权版本、每个目录用户的用户名（邮箱格式）、对应 PM 用户 UUID 和允许读取的项目编号。不要把管理员本人列入映射。
2. 生成独立的高强度随机 Bearer 令牌，例如 32 字节随机数的十六进制文本。原文仅存入目录服务。PM API 通过 `PM_SCIM_CONFIG_FILE` 指向权限为 0600 的绝对路径。下方仅示意字段，填入令牌原文的 SHA-256 小写十六进制摘要。
3. 目录服务填写公开 HTTPS 根地址加 `/api/v1/scim/<workspaceId>/v2`。通过 PM 网关也可使用 `/pm-api/api/v1/scim/<workspaceId>/v2`。本机回环地址无法由外部目录访问。管理员在工作区安全里开启。先在测试成员上确认筛选、创建、停用、恢复和角色范围。
4. 接口支持 Users 查询、创建、替换、修改和删除。等值筛选支持 userName、externalId 和 id。PATCH 可更新 active 或 displayName，名称只更新目录记录。停用、删除使用 PM 离开工作区流程，可能需要交接。项目范围变化时先停用再按新映射启用。手工改过授权、同步结果待核对时请按原命令回执排查，切勿盲目重试。关闭开关会停止后续同步，保留当前授权。暂不支持组、自动建号和任意角色映射。参见 [SCIM 协议](https://www.rfc-editor.org/rfc/rfc7644.html)。

```json
{
  "workspaceId": "<工作区 UUID>",
  "operatorId": "<操作人 UUID>",
  "operatorVersion": 1,
  "tokenSha256": "<64 位十六进制摘要>",
  "bindings": [
    { "userName": "member@example.org", "actorId": "<用户 UUID>", "projectIds": ["PRJ-001"] }
  ]
}
```

## 第 89 项　Claude 签发的 MCP 身份验证

先由组织管理员确认 [Claude 自动连接的适用条件](https://support.claude.com/en/articles/15537633-auto-connect-your-organization-s-apps-to-claude)，并确认目标连接器接受自托管 PM 且能发送匹配的 [MCP 企业托管授权](https://modelcontextprotocol.io/extensions/auth/enterprise-managed-authorization) 断言。常规 Claude API 密钥不能用于此接口。

- 由 PM API 的 `PM_CLAUDE_MCP_FILE` 指向 0600 私有 JSON 文件的绝对路径。需要公开 PM HTTPS 来源、组织的准确 issuer、客户端 ID、经组织核验的签名公钥和稳定的身份映射。issuer 仅接受 anthropic.com、claude.com、claude.ai 及其子域的 HTTPS 地址。公钥由部署方核验和轮换。填写带 kid、alg 的 RS256 或 ES256 公共 JWK，禁止提供私钥。
- 由管理员允许 MCP 和 Agent 读取并在工作区安全中启用。原成员必须有目标项目读取权且符合 Agent 使用策略。每个 sub 只映射一个账号与项目。服务地址为 `<origin>/api/v1/managed/<workspaceId>`。在此地址后追加 `/mcp` 为资源地址，追加 `/token` 为令牌端点。允许 HTTPS 代理转发这两个路径与对应的 `/.well-known/oauth-authorization-server` 和 `/.well-known/oauth-protected-resource` 发现路径，保留 Authorization 请求头，关闭敏感日志。
- 仅支持 JWT Bearer 授权交换。ID-JAG 的 typ 为 `oauth-id-jag+jwt`。iss、sub、client_id 须匹配，aud 为服务地址，resource 为资源地址，scope 为 `pm:project:read`。要求 jti、iat、exp，有效期最长五分钟。只提供 `pm_project_summary`，返回项目编号和未归档任务数。停用或映射变化后原令牌不可继续使用。与常规 Agent MCP 分开，暂未证实实际 Claude 组织可为自定义 PM 签发该格式。

```json
{
  "workspaceId": "<工作区 UUID>",
  "origin": "https://pm.example.org",
  "issuer": "<组织确认的 HTTPS 签发地址>",
  "clientId": "<组织客户端 ID>",
  "keys": [
    {
      "kid": "<公钥 ID>",
      "alg": "ES256",
      "kty": "EC",
      "crv": "P-256",
      "x": "<公钥 x>",
      "y": "<公钥 y>"
    }
  ],
  "bindings": [{ "subject": "<签发方 sub>", "actorId": "<用户 UUID>", "projectId": "PRJ-001" }]
}
```

## 第 55 项　强制零数据保留

本地保护可单独启用。打开「Agent 编程」中的开关并发布工作区限制后，当前会留存记录的 PM 运行器会拒绝新运行、交互式 Agent 访问、自动化外部连接和 Git 同步。排程跳过对应时段。Slack 投递和新仓库同步也受限。已开始的操作、历史资料、独立终端、成员关系、登录和备份仍需单独管理。

如果希望继续执行，需要确定允许使用的模型、接口、数据类别和保留边界，核验对应的供应商条款及部署环境的日志、缓存和备份策略。当前未提供无持久化的运行环境，不能宣称端到端零保留。参见 [Anthropic 的接口数据保留范围](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention)。
