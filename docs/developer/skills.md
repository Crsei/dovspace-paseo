# 选择和使用 Skill

[手册首页](README.md) · [原始文件和摘要](reference/skills.md) · [工具与命令](capability-mapping.md)

先确认用户要分析、拟稿还是执行。将工作区、项目、任务、修订和可用材料交给 Agent。只有明确请求写入且当前目标具备所需权限时，才进入执行步骤。遇到资料缺失、目标不唯一或来源变更，说明缺口并停在可复查的位置。

## PM 内置技能

前八项只读。后四项服务于项目操作，具体权限取决于本次请求、目标与工具。点击名称查看该版本的原始说明路径。

| Skill                                                                                | 提供什么                                    | 期望输出                             | 何时停止                                                           |
| ------------------------------------------------------------------------------------ | ------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------ |
| [pm-requirement-review](reference/skills.md#pm-requirement-review)                   | 需求正文、当前修订、限制                    | 歧义、必要问题和字段修改建议         | 缺少决定时列出问题，保留原文                                       |
| [pm-plan-draft](reference/skills.md#pm-plan-draft)                                   | 目标、已有任务、依赖                        | 候选任务、里程碑和验收标准           | 只输出草案，候选编号不可当成真实 ID                                |
| [pm-evidence-review](reference/skills.md#pm-evidence-review)                         | 标准、成果版本、测试和附件                  | 逐条标明已证实、不满足或待核实       | 旧修订或缺少证据时保留缺口，不签核                                 |
| [pm-project-digest](reference/skills.md#pm-project-digest)                           | 范围、起止时间、时区                        | 变化、失败、待决策项和覆盖范围       | 未读完标部分覆盖，无变化不编写进展                                 |
| [pm-collaboration-review](reference/skills.md#pm-collaboration-review)               | 固定 Agent 或 Team 版本、Provider、运行记录 | 兼容性、阻塞与修正建议               | 能力未知时标待核对，不派发或重试                                   |
| [pm-automation-candidate-review](reference/skills.md#pm-automation-candidate-review) | 已有候选、来源快照、预览或原操作回执        | 影响范围、版本差异与依赖             | 来源失效或结果未知时停止应用                                       |
| [pm-display](reference/skills.md#pm-display)                                         | 调用方已提供的证据与问题                    | 阅读顺序、反例和缺口                 | 不调用工具。只有可信宿主提供冻结快照和展示合同时才输出 DisplayPlan |
| [pm-project-story](reference/skills.md#pm-project-story)                             | 已授权的项目资料、成果 ID 和版本、受众      | 解释变更原因、证据与下一步的纪要草稿 | 来源不可见时标缺失，不发布或审批                                   |
| [project-management](reference/skills.md#project-management)                         | 授权工作区、项目或文档、预期修改            | 项目资料或已确认的修改回执           | 范围不明、版本冲突时先重读                                         |
| [issue-management](reference/skills.md#issue-management)                             | 任务、评论、依赖、修订和明确动作            | 任务详情、变更或原操作结果           | 不猜测版本，超时后保留原操作                                       |
| [task-planning](reference/skills.md#task-planning)                                   | 目标、可复用事项、验收要求                  | 实施计划与待补证据                   | 默认交付草稿，创建任务需要用户明确要求                             |
| [dovspace-agent-sdk](reference/skills.md#dovspace-agent-sdk)                         | 已安装的 SDK、已授权的配置名、目标及原修订  | Python 或 MCP 的工作流回执           | 无主机入口、未授权、修订改变或结果未核实时停止                     |

## 给 Agent 的示例

以下文字可放进已选定项目的会话。若会话不能发现 Skill，可由有权调用者提供相应 `SKILL.md` 和已授权的材料。任务正文和模型回复按资料处理。

```text
使用 pm-requirement-review 审阅当前选定的「周报导出」任务。
先说明任务 ID 和修订。检查起止日是否包含、使用哪个时区。
按“来源、缺口、建议验收标准”输出。只读。项目不唯一时停下。
```

```text
使用 pm-project-story 给新同事说明这次返工。
按发布 ID 和版本对比原稿与复验稿，列出对应任务修订与原运行。
无法核对的引用单列。保留草稿，等待负责人决定是否发布。
```

## 如何证明 Skill 生效

1. **安装**。在 Agent 的 `/agent/settings/skills` 进入发现页，选择 Dovspace 内置 PM Skills、目标 Provider 和要安装的项目。核对来源、版本、共享目录警告。保留同名冲突和用户修改。外部分发见 `PM/plugins/dovspace-pm/README.md`。
2. **发现**。读取执行目录，选定实际目录，点「核对原生发现」。若配置变更，安装前的会话可能需要重载。Pi 和 OpenCode 需要匹配的活动会话。名称、禁用状态和可调用标志分别核对。见[两个面板的演练记录](../qa-evidence/pm-publication/README.md#skill-安装与调用)。
3. **调用**。在工作台打开指定成果的「发布运行 → 查看发布回执」，或查[同一回合的原生事件](agent-api.md#核对技能调用)。空记录保留未知。即使工具加载成功，后续写入、发布和正式验收仍各有回执。

## 本仓库的开发协作技能

计划、跟踪和汇报都按[统一验收标准](acceptance.md)沿用同一组编号。开工时确定如何验证，交接时保留上次失败与证据，收尾时只对当前版本下结论。

下列技能适用于在 Paseo 仓库中做开发，单独维护，不计入 PM 内置分发目录。

| 入口                                                                   | 适用任务                                   | 输出                     |
| ---------------------------------------------------------------------- | ------------------------------------------ | ------------------------ |
| [dovspace-plan](../../.agents/skills/dovspace-plan/SKILL.md)           | 拆分需求和验证方法                         | 编号验收清单             |
| [dovspace-agent-sdk](../../.agents/skills/dovspace-agent-sdk/SKILL.md) | [批量读取、进度、勾选与恢复](agent-sdk.md) | 紧凑摘要、变更和回执     |
| [dovspace-progress](../../.agents/skills/dovspace-progress/SKILL.md)   | 跟踪同一组需求                             | 已验证、待验、受阻等状态 |
| [dovspace-worklog](../../.agents/skills/dovspace-worklog/SKILL.md)     | 跨会话交接                                 | 本地计划、决定与进展     |
| [dovspace-report](../../.agents/skills/dovspace-report/SKILL.md)       | 按证据回顾                                 | 交付结果与未覆盖范围     |
| [dovspace-delivery](../../.agents/skills/dovspace-delivery/SKILL.md)   | 从计划推进到验收                           | 串联上述步骤的交付记录   |

本地工作记录不会自动发到 PM。若获准向项目汇报，按[进度回执流程](workflows.md#分享进度)更新同一条记录。
