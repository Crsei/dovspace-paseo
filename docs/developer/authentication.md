# 身份、目标与权限

[手册首页](README.md) · [CLI](cli.md) · [排错](troubleshooting.md)

启用[统一账号服务](../../services/account/README.md)后，在欢迎页或「设置 → Dovspace 账号」登录。只想使用本机时，保留默认配置即可。已接入的团队需要先在原 PM 工作台确认双方身份并绑定，再单独保存团队入口。切换设备后选择该入口，项目仍按当前 PM 授权显示。参见[开发计划](../dovspace-account-plan.md)和[联调记录](../qa-evidence/dovspace-account/README.md)。

同一个浏览器页面可能同时读取 PM 项目和 Agent 执行信息。先确认自己正在使用哪个入口，再选择该入口的凭据。不要把 PM Cookie、Agent 访问令牌、MCP 授权或插件服务身份相互替换。

| 入口                   | 作用域                             | 如何确认                                                              |
| ---------------------- | ---------------------------------- | --------------------------------------------------------------------- |
| PM Web 和 PM HTTP      | 账号、工作区、项目及业务能力       | `GET /api/v1/auth/me`、`GET /api/v1/workspaces`、工作区 `identity`    |
| PM CLI                 | 所选服务的登录身份                 | `account me`、`workspace list`、`workspace identity`                  |
| Paseo 的 `pm:work`     | 私有工作配置固定的身份和项目       | 对照[项目操作说明](../pm-integration.md#project-work)和浏览器中的目标 |
| Agent Web 和 Agent CLI | Agent 服务的本机操作者             | `GET /api/access` 或 `agent status`。访问 PM 数据时还要满足 PM 授权   |
| 外部 Agent 与 MCP      | 当前连接及批准的工作区、项目、工具 | 查看当前连接的工具清单及授权目标                                      |
| Workbench 目录插件     | 主机服务身份及项目映射             | 核对主机、工作区、项目和目标执行目录                                  |

## 在本仓库操作真实项目

按[开发范围](../../CLAUDE.md#pm-development-scope)使用指定工作区和已授权项目。私有工作配置记录 `origin`、`actorId`、`email`、`workspaceId`、`projectId`，不含密码或令牌。文件位置和权限见[配置说明](../pm-integration.md#project-work)。

```bash
npm run pm:work -- account me
npm run pm:work -- workspace identity
npm run pm:work -- workspace list
npm run pm:work -- entity list --entity project
```

对照配置中的操作者 ID、邮箱、工作区 ID 和项目授权。项目编号可能跨工作区重复。写入前在浏览器确认同一账号、同一工作区和项目，再核对任务归属及当前修订。任一项不符或无法核实就停止。个人通知和工作区发现保留原有范围。

首次登录或续期用 `npm run pm:work -- login`。包装命令拒绝环境里现成的 `PM_SESSION_TOKEN`、`PM_EMAIL` 和 `PM_PASSWORD`，避免混用其他会话。登录只选定操作者，不自动为 Agent 或插件配置凭据。

**方式 A 的专用浏览器。** 首次使用或浏览器登录过期时，在开发机的 Paseo 仓库根目录运行 `npm run pm:browser -- login`。在自己的终端输入 PM 密码，输入时不回显。看到 `PM_BROWSER_OK` 表示 Chrome 重启后仍能打开指定项目。以后 Agent 每次执行方式 A 时自行运行 `npm run pm:browser -- check`。核对失败时停止写入，保留只读整理结果。详见[专用浏览器与排错](../pm-integration.md#dedicated-pm-browser)。

## 核对 Agent 与 MCP 的写入权限

Paseo 左侧「设置 → 工作区管理 → 开发者与应用」打开的是一组设置。右侧顶部选择「已授权应用」。也可以在设置里搜索「已授权应用」或「工作区权限上限」。独立 PM 的路径是「设置 → 开发者与应用 → 已授权应用」，地址为 `/pm/<工作区 ID>/settings/applications`。页面中的「MCP 连接器」管理连接，工作区的权限上限在「已授权应用」。

在本仓库完成上方的身份核对后，运行 `npm run pm:sdk:access`。命令只读取当前 `pm:work` 账号和项目，打印工作区设置直达地址。地址包含工作区 ID，排查日志对外分享前请删去。按以下顺序核对。

1. **检查谁能修改。** `canEditWorkspacePolicy` 来自 PM 的 `settings.admin`。`membership.workspaceWide` 和 `membership.canManageAccess` 应同时为 `true`，即覆盖整个工作区并持有 `access.manage`。不要按显示名或角色标签判断。若控件为灰色，先确认页面完成加载且没有错误，再请工作区管理员处理。仅需开启两项策略时，由已有管理员操作即可。
2. **检查策略。** 管理员在「工作区权限上限」将「Agent · PM 工具」和「MCP · 委托访问 PM」分别选为「允许已授权的写入」。逐项确认，等待上一项保存后再设置下一项。重新读取 `policy.agent` 和 `policy.mcp`，两者都应为 `approved`。`revision: 0` 表示尚未保存该配置，默认两项均为 `read`。不要顺带更改其他连接和地址白名单。
3. **检查实际入口。** `operatorTools` 表示当前操作者按项目查询到的工具。即使 Agent 为只读，维护授权也可能让已绑定任务的签名回合使用进度、评论和知识提案。仅能汇报不能证明可建任务或提交成果。项目 Chat 仍要启用 SDK 写工具并通过每步权限和审批。使用 PM 委托 MCP 的客户端还需对应目标的可写授权。独立 SDK 的本地 stdio MCP 需要项目配置和 `--allow-writes`，此时走 SDK 的 PM 身份，和 PM 委托授权分开核验。

若确需任命一名兼做项目交付的管理员，由已有管理员在「成员 → 管理访问 → 成员能力与访问」核对原授权，保留所需业务能力，勾选 `access.manage` 和「整个工作区」，保存后重新读取。此时所保留的能力作用于整个工作区。`Admin` 角色模板会替换能力集合，仅包含 `domain.read`、`directory.read` 和 `access.manage`。带有额外能力的管理员可能显示为 `custom`，仍可管理成员和工作区策略。工作区所有者是单独的记录。

「允许已授权的写入」保留原有的审批规则。部分动作会进入待批状态，其他已获准的动作可能直接执行。正式交付、任务完成和独立人工签核各有回执。参见[实际验证](../qa-evidence/pm-agent-sdk/live-access.md)。

## 在独立 PM 部署接入

下列命令在 PM 仓库根目录执行。`PM_API_URL` 指向 PM 服务或网关的源地址。CLI 自行拼接 `/api/v1`。`PM_AGENT_URL` 指向 Agent 服务，经过网关时保留 `/agent`。先从部署配置确认两个地址。

```bash
pnpm run pm login --email "$OPERATOR_EMAIL"
pnpm run pm account me
pnpm run pm workspace list
# 从输出选取已授权的工作区后设置 PM_WORKSPACE_ID
pnpm run pm workspace identity
pnpm run pm plugin tools
pnpm run pm agent status
```

- 登录时交互输入密码。PM CLI 按会话令牌、完整的邮箱和密码组合、对应服务的私有会话文件依次选择身份。访问多个工作区时显式设置 `PM_WORKSPACE_ID`。远程服务使用 HTTPS。
- PM HTTP 请求使用当前源的 `pm_v4_session` Cookie 或 Bearer。Authorization 优先。浏览器按同源规则发送，不把凭据放入 URL、示例文件、截图或构建变量。
- 若 Agent 配置了访问令牌，用 `pnpm run pm agent login` 交互登录。仅本机开放且未配置令牌的实例可能显示 `local_unprotected`。Agent 的 `agent_v4_access` 和 PM 登录独立。Agent 会话和持久化仍沿用 Agent Chat，按本机单操作者安排使用。
- 私有目录用 `0700`，个人文件用 `0600`，避免符号链接和可被其他用户改写的父目录。示例使用临时凭据并在退出时清理。
- `domain.read` 用于读取可见项目，`planning.edit` 用于常规编辑，`intent.propose` 用于发评论或汇报进度。服务还会检查具体目标、版本、生命周期和审批要求。切换身份、项目或遇到撤权时丢弃旧页面、游标和缓存，重新取得授权快照。
