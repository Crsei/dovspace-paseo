# PM 正式部署与 SDK 调用验收

这是 `sdk-20261225` 的初次部署记录。后续能力、当前工作区策略和复验命令见[项目 Agent 授权回合验收](session-parity.md)。

2026-12-26，Linux x64，Chrome 138，Node 24.21.0，Python 3.11，PostgreSQL 16。Paseo 基于 `9059becaf`，PM 基于 `2cf92662`，含本轮选定的工作区修改。运行包接入见[开发者指南](../../developer/agent-sdk.md)，服务管理见[双入口部署](../../pm-integration.md#paired-pm-release)。

## 发布范围

- 对照 PM `aff614a4` 的审核版本，核对 Intelligent UI 运行时与类型别名，以及从实际输出目录修正 CSS 资源路径的改动。使用原定 OpenHands `b4a3f45a28f6b6c387a8deb3dc7c18b4393c59c1` 和已有归档，通过 `capture.mjs` 逐文件确认两份配置。生成的清单仅改变两处字节数和摘要。`node vendor/openhands-extensions/scripts/sync.mjs --destination . --check` 精确回放 637 项。
- 发布目录 `PM/.local/releases/sdk-20261225` 独立安装冻结依赖。从 PM 基线选入上述配置、SDK 所需的服务和 Skill、双入口监听及已有的 Agent Web 项目知识展示和类型样例。独立构建后端、Agent、PM Web 和 Agent Web。校验 Agent Web 的 `openhands-provenance.json`，保留原集成入口的 PM Web 资源。
- 切换前核对服务归属、端口和 Active Run，备份并检查 Agent SQLite。旧 API 关闭连接后仍有文件监听器，复核已无连接后再次发送正常终止信号。确认旧 API 和 Worker 全部退出后切换。保留原有服务配置和数据根，未改动 Paseo 主守护进程。发布模式与 SDK 写工具开关由本机私有配置管理。
- 当前 SDK 归档包含 10 个负载文件和 `manifest.json`，逐文件核对 SHA-256。本次 ZIP 摘要为 `0a39f986f7f356d29138b51fdf806f507f936b06c5707cf1f369d812bf964884`，发布目录的 SDK 清单摘要为 `50cbef8aef7c647948d6251871149b59f86de3e46da8f3d580480b4f55044075`。

### Pi 扩展

Pi 1.1.0 的加载器和正式 ESM 产物对可用模块的处理有差异。原产物动态导入 `@sinclair/typebox` 失败。改为直接使用 PM 工具注册表的 JSON Schema，保留参数限制。定向测试移除了模拟 TypeBox 依赖。在独立目录重建后，比对 Agent 全部产物，只有 `pm-cli/pi-tools.mjs`、源码映射和 `build-inputs.json` 改变。备份旧版后更新这三项。新入口 SHA-256 为 `10ba5b8757bd7da129d0bb0d88cae02d2c8eb4c99cd64c1e6b0ac9a5b6b8d84e`，主服务文件未改变。

项目验证加载这个编译扩展，用 `--no-builtin-tools` 保留扩展并禁用内置工具。通过 Pi 实际目录核对 `dovspace_read`、`dovspace_write`，注册命令在同一回合使用 Python `PM.session` 读回新建的测试任务。验收同时要求 RPC 成功及 Python 断言通过。

## 实例实测

| 入口             | 结果                                                                                                                                                                                      |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `3224` 和 `3225` | 两个 `/health/ready` 均为 200，数据库、存储、Worker、核心就绪，隔离事件为 0。共用一个网关进程、一个 API 进程（`4194` 和 `4195`）、一个 Worker 和一个 Agent 服务（`4325`）                 |
| 正式页面         | `/pm/`、`/agent/` 入口 HTML 与独立构建产物逐字节相同。分别核对 133 和 66 个入口 JS/CSS 引用，均返回 200 和对应类型                                                                        |
| Chrome           | 正式 PM、Agent、集成 PM 及 `8081/pm/` 均加载出交互控件，无页面脚本异常。未录入用户口令                                                                                                    |
| 访问边界         | 两个网关都能到达 Agent API。无登录的同源身份请求为 401，异源请求为 403，私有服务路径为 404                                                                                                |
| 已授权项目       | 通过 `pm:work` 核对指定操作者、工作区及 `PRJ-004` 授权。在集成入口使用 Python SDK 读取任务列表、批量摘要及原生清单，核对任务修订。Node 读取任务版本索引与实体版本一致。未修改真实项目数据 |

## 隔离写入与审批

在 Paseo 根目录复验。`PM_SDK_CLIENTS=1` 启用本机 CLI 检查。项目模式使用指定发布目录的代码和 SDK，外部模式从新建的 ZIP 解压。两个测试均使用临时 PostgreSQL、独立主目录和测试身份。

```bash
npm run pm:sdk:build
PM_SDK_RELEASE="$(realpath ../project-management-agent-v4/.local/releases/sdk-20261225)" PM_SDK_CLIENTS=1 npm run pm:sdk:session
PM_SDK_CLIENTS=1 npm run pm:sdk:workflow
npm run pm:local:status
```

- [项目 Agent 测试](../../../scripts/pm/verify-sdk-session.mjs)通过 PM 原生 MCP 和实际回合工具桥创建任务、复查同一请求号，核对操作者、回合及签名关联。Python 在同一授权范围更新标题，启动和完成均先返回 `APPROVAL_REQUIRED`。审批前读回原状态。独立测试操作者分别调用 PM 的批准接口后，SDK 查原回执并回读 `done`。越过项目范围、把写操作送到读工具、回合失效和撤权都被拒绝。
- [外部 Agent 测试](../../../scripts/pm/verify-sdk-workflow.mjs)覆盖新建工作区、管理 MCP 建项目、项目激活、任务分配、版本交付、检查点交接、限制与撤权。[真实客户端](../../../scripts/pm/verify-sdk-clients.py)中 Codex 通过 SDK MCP 建任务，Pi 注册命令调用 Python 启动和完成。
- 项目测试由测试程序提供隔离回合上下文，操作由客户端显式触发。未在生产项目发起模型写入，未验证模型自主选用 Skill、其他 Provider、跨物理主机、跨角色正式验收或生产规模压力。状态审批和交付签核分别核实。Agent 会话持久化仍沿用现有 Agent Chat 机制。
