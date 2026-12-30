# 可运行示例

[手册首页](../README.md) · [周报流程](../workflows.md)

在 Paseo 根目录运行，使用 Node 24.21.0，按[准备说明](../README.md#第一次使用)安装两仓依赖。只使用可信的本地 PM 副本。这两个程序都接受 `PM_REPO` 选择 PM 根目录。

## 不登录，查看参数

[inspect.mjs](inspect.mjs) 输出一个本地定义。`api` 按 operationId 读取方法、路径、请求和响应。遇到 `$ref` 时用 `schema` 取对应定义。`tool` 列出单个工具的目标和参数约束。找不到名称时退出 1。

```bash
node docs/developer/examples/inspect.mjs api taskBrief
node docs/developer/examples/inspect.mjs api callPmAgentTool
node docs/developer/examples/inspect.mjs schema PmToolRequest
node docs/developer/examples/inspect.mjs tool pm_task_brief
node docs/developer/examples/inspect.mjs tool pm_report_progress
```

## 验证 Python SDK

运行 `npm run pm:sdk:verify` 可验证 [SDK](../agent-sdk.md) 的汇报、勾选、批量读取和跨会话恢复，并输出 [Token 对照](../../qa-evidence/pm-agent-sdk/README.md)。该脚本使用固定的相邻 PM 仓库，需要 Docker 和 Python 的 `tiktoken`。

## 用临时数据比较三种入口

[project-flow.mjs](project-flow.mjs) 在本机创建临时 PostgreSQL 16 容器、PM API、成员和任务。需要 Docker、`postgres:16-alpine` 镜像和支持 Unix 私有目录权限的环境。首次运行可能拉取镜像。脚本只将临时数据库端口绑定到本机回环地址。

```bash
npm run pm:docs:example
```

预期看到“简报一致”和“进度仅一条，原操作回执一致 v1”。任务号和修订前缀随数据生成。脚本比较任务对象及验收标准，用 [PmClient 分页示例](read-task-body.mts)分段读取同一份正文，再对测试任务写入一次进度并查询原结果。正常退出时清理临时目录和容器。它不会连接实际工作项目、发消息给他人或调用模型。

这一步使用 Skill 可调用的 `pm_task_brief` 工具。要核对模型是否实际加载 Skill，请查[原生事件](../agent-api.md#核对技能调用)。更完整的页面与真实执行验证另见[集成说明](../../pm-integration.md#verification)。
