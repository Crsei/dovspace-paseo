# Dovspace Account

这是[统一账号计划](../../docs/dovspace-account-plan.md)的独立服务。Keycloak 负责登录、注册、邮箱验证和密码恢复。账号服务用独立 PostgreSQL 管理资料、会话和用户确认保存的团队入口。默认的 Paseo 和本地 PM 不启动这些服务。未启用时不用安装以下依赖。

## 本地联调

在 Paseo 根目录执行。使用已有的仓库依赖、Node 22.20 以上版本、Docker Compose v2。只在隔离环境用测试邮箱和测试密码。Mailpit 会收到该环境所有验证和找回邮件，能读收件箱的人也能读链接。

```bash
npm --prefix services/account ci --ignore-scripts
npm run account:dev
```

1. 在测试机打开 [Dovspace 账号](http://127.0.0.1:37422/settings/dovspace-account)。不需要连接主机。选择「登录 Dovspace」后注册，在[测试收件箱](http://127.0.0.1:37424)找到测试邮箱的验证链接，用同一浏览器打开。回到账号页修改显示名。
2. 关闭原页面，用另一份空浏览器档案登录同一个账号。检查显示名和登录设备。重新打开第一份档案，在设置里撤销第二份登录。刷新第二份档案，应返回登录入口。
3. 打开[欢迎页](http://127.0.0.1:37422/welcome)，选择仅在本机使用。原有主机连接和 PM 账号保留。在线账号与这些凭据各自管理。
4. 用 Ctrl+C 停止 Web 和账号 API，再运行 `npm run account:down` 关闭本次 Compose 项目。该命令保留本地测试卷和私有配置，重开仍使用原账号。不要把测试卷或密钥带入正式环境。

不要将回环地址当作另一台机器的服务器地址。跨物理机器时，用共享的 HTTPS 开发入口、独立发行方和事先登记的回调重新构建客户端。手机上的回环地址只指向手机本身。

| 开发环境            | 默认端口 | 用途                                           |
| ------------------- | -------- | ---------------------------------------------- |
| `ACCOUNT_IDP_PORT`  | 37420    | Keycloak，发行方路径为 `/realms/dovspace`      |
| `ACCOUNT_API_PORT`  | 37421    | 账号 HTTP 服务，`GET /health` 检查数据库可用性 |
| `ACCOUNT_WEB_PORT`  | 37422    | 使用隔离代理的 Expo Web                        |
| `ACCOUNT_DB_PORT`   | 37423    | 专用 PostgreSQL                                |
| `ACCOUNT_MAIL_PORT` | 37424    | 测试收件箱                                     |
| `ACCOUNT_PM_PORT`   | 37429    | 可选的隔离 PM，默认不会启动                    |

`dev:up` 生成 `.local/` 私有配置，非默认发行方端口使用 `.local/<端口>/`。新环境同时更换六个端口和 `ACCOUNT_DEV_SUBNET`，停止时使用相同参数。Compose 默认用 `10.254.242.0/28`。可用 `ACCOUNT_MAIL_IMAGE` 指定同版本的本地 Mailpit 镜像。Keycloak 只在首次建立测试卷时导入 realm。回调或主题配置改变后，用新的测试环境验证。

## 定向验证

保持测试环境运行。在另一个终端执行。接口测试使用临时 schema，浏览器验证会创建一次性测试用户。PM 验证另需相邻 PM 仓库已安装依赖，按其 Node 24.21 运行。桌面验证需要已构建的 Electron 主进程、可执行的 Electron、Chrome 和隔离显示环境。

```bash
npm --prefix services/account run check
npm run account:verify:web
node scripts/account/verify-pm.mjs --isolated
node scripts/pm/sync-account-desktop.mjs --check
npm run build:main --workspace=@getpaseo/desktop
xvfb-run -a node scripts/account/verify-desktop.mjs
```

浏览器验证可设 `ACCOUNT_SCREENSHOT_DIR` 指向已有私有目录保存截图。可设 `ACCOUNT_OTHER_WEB_PORT` 指向另一套已运行的本机 Web，检查另一环境拒绝本次登录。脚本不依赖真实用户 Cookie 或服务令牌。各端实测范围见[验收记录](../../docs/qa-evidence/dovspace-account/README.md)。

## 部署前的配置清单

[配置示例](config.example.json)没有可用域名或密钥。生产禁用开发 realm 和测试邮箱。用服务端私有的 `DOVSPACE_ACCOUNT_CONFIG` 指向部署配置，执行 `npm --prefix services/account start`。账号服务监听回环地址，由 HTTPS 网关转发。使用独立数据库与最小权限用户，启动时对照 [schema.sql](src/schema.sql) 执行增量建表。先备份并演练恢复。密钥文件由运行用户持有、仅本人可读，使用绝对路径。会话加密密钥为 32 随机字节的十六进制文本，其余私有值至少 32 字符。

| 接入方       | 公开配置及回调                                                                                                                                                                       | 约束                                                                                                                                                                                                                  |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 身份服务     | 独立 issuer、授权码、PKCE S256、`openid profile email`。同一用户在接入客户端需有一致的 `sub`。                                                                                       | 发现、授权、换码、公钥和撤销端点同源。访问令牌使用 RS256，受众包含 `dovspace-account`，含 `azp`、`sid`、`auth_time`、`typ=Bearer`、已验证邮箱和有效期。启用刷新轮换和过期策略。先核对开发实现与目标身份服务的兼容性。 |
| Web          | 构建时设置 `EXPO_PUBLIC_DOVSPACE_ACCOUNT_ENABLED=true` 和唯一的 `EXPO_PUBLIC_DOVSPACE_ACCOUNT_ENVIRONMENT_ID`。回调为 Web 来源下的 `/account-api/auth/callback`。                    | 生产使用机密客户端。仅将 `/account-api/` 原路径转发给账号服务，保留 Origin、账号专属 Cookie、`X-Dovspace-Account` 和 `X-Dovspace-Session`。严禁共享缓存。                                                             |
| 桌面         | 两个签名安装包分别内置 `dovspaceAccount`，含 `enabled: "true"`、`environmentId`、`issuer`、`apiOrigin`、`clientId`。回调为 `http://127.0.0.1:<临时端口>/dovspace/account/callback`。 | 系统浏览器授权。开发构建使用生成的 `app.env` 公开参数。系统凭据库不可用时仅本次有效。同步独立桌面端代码见 `scripts/pm/sync-account-desktop.mjs`。                                                                     |
| iOS、Android | 在 Web 的两个构建变量之外，同一前缀下配置 `ISSUER`、`API_ORIGIN`、`MOBILE_CLIENT_ID` 和 `MOBILE_REDIRECT_ORIGIN`。使用受控 HTTPS 来源加 `/dovspace/account/callback`。               | 部署 Apple 关联文件和 Android 数字资产链接，签名重建后用真机测试。开发专用回调见 [realm](dev/realm.mjs)。                                                                                                             |
| 团队 PM      | 为每个受信任的部署在 `services` 增加唯一的 `id`、`name`、`origin`、`clientId` 和 `secretFile`。回调在该团队来源的 `/pm-api/api/v1/auth/dovspace/callback`。                          | 单独登记 OIDC 客户端，使用独立服务间密钥。先应用 PM 迁移 0080。完整配置见 PM 仓库 `docs/guides/integrations.md` 中「可选的 Dovspace 统一账号」。空列表仍可独立登录。                                                  |

对原生客户端发布受保护的 `/v1/me`、其子路径及 `/v1/auth/logout`。仅向登记过的 PM 开放 `/v1/integration/`。为 Web 客户端登记 `/v1/auth/backchannel-logout` 并演练身份方撤销。网关限制请求速率、请求体和允许来源，日志去除查询参数、请求体与凭据。单次登录记录最长 24 小时，远程撤销要求最近 5 分钟内验证身份。撤销对 Dovspace 生效，浏览器中其他独立账号和本地配对另行管理。

## 关闭和回退

关闭新增登录入口，先撤销派生的 PM 会话并核对原 PM 密码登录。停用 PM 的 `PM_DOVSPACE_ENABLED`，移除客户端公开开关并重建。停止账号服务前保存配置、备份数据库和密钥并验证恢复。保留原有本地工作台、主机配对及项目。已签名构建、PM 迁移和生产发布分别验收。
