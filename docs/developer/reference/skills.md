# Skill 来源与版本

[返回指南](../skills.md) · 由 `npm run pm:docs:sync` 生成，请在来源处修改。

以下为 PM 分发目录中的 12 份原始说明。版本列为原始文件的 SHA-256。用完整摘要核对来源。

## pm-requirement-review

当用户要求审阅需求、检查需求完整性、补充验收标准，或调用方提供明确范围的需求变更检查时使用。基于来源识别缺口，输出必要澄清问题和可编辑字段提案；不应用变更、不创建任务。不要用于判断实现是否已通过验收。

- 来源 `PM/.agents/skills/pm-requirement-review/SKILL.md`
- 版本 `6b561ac9b89724bd744ed951cf1dd6dc31fc07376ad821ade267570f3f3d6db4`

## pm-plan-draft

当用户要求将需求或项目目标拆成任务、生成开发计划、组织里程碑与依赖，或根据现有进展规划下一步时使用。输出可编辑、可评审的候选计划，不发布任务、不启动执行；只检查需求缺口时使用需求审阅，不做额外拆分。

- 来源 `PM/.agents/skills/pm-plan-draft/SKILL.md`
- 版本 `dad58d1da0fbd479b08d8625dd5daa94c43cd1a4b66ed24a6a14a341f829eda6`

## pm-evidence-review

当用户要求按验收标准核对成果、审查代码与测试证据、检查提交覆盖或判断还缺哪些验证时使用。逐条输出已证实、不满足或待核实及来源；不写业务审核、不标记完成、不执行或重跑测试。需求本身是否完整由需求审阅处理。

- 来源 `PM/.agents/skills/pm-evidence-review/SKILL.md`
- 版本 `dbfb65074a924b3d7d5e13768e27d8a9c83bacf614edb2ffe32d60be58492a38`

## pm-project-digest

当用户要求项目日报、阶段变化摘要、离开后发生了什么，或调用方提供明确范围与时间窗生成摘要时使用。基于可追溯事实汇总变化、失败和待决策事项；无变化不制造日报，不自行调度、通知或写文档。

- 来源 `PM/.agents/skills/pm-project-digest/SKILL.md`
- 版本 `b43c3a3661be43f633ad60e287c0f054a2d11bad24584019788603f91204b31a`

## pm-collaboration-review

当用户要求只读审查 Agent／Team 配置兼容性、固定版本、项目分配、真实 Provider 能力、协作 Run 阻塞或 Inbox 待处理项时使用。输出兼容性、阻塞、未知与建议，不配置、派发、委派、取消、回答或审批，不新增 Mission。

- 来源 `PM/.agents/skills/pm-collaboration-review/SKILL.md`
- 版本 `b095ff2508f32b2599aa0bffda55178ea20c2623f38986956927e758667178f3`

## pm-automation-candidate-review

当用户要求只读审查已有自动化 execution 的类型化候选、影响范围、来源版本、选择依赖闭包或原应用结果未知时使用。比较冻结快照、当前来源与已存在预览收据，指出显式重基需要；不调用 preview，不编辑、应用、忽略、启用、试运行或调度。

- 来源 `PM/.agents/skills/pm-automation-candidate-review/SKILL.md`
- 版本 `700da0b6dc3c326a191dde5bdd1cf1ec659cf13aaffcd540ce0e6832545f5436`

## pm-display

当用户想知道先看哪份项目证据、如何对照异常、还有什么无法确认，或可信宿主要求为授权快照规划 Dovspace Display 展示时使用。只读选择已有结论、来源和缺口，不调用工具、不生成网页、不执行验收或改变状态。

- 来源 `PM/.agents/skills/pm-display/SKILL.md`
- 版本 `3e7614469df12f92f77741747251d9ef8d285d02db2e22e20d09537b683942e7`

## pm-project-story

当用户希望 Agent 或 Bot 讲清项目为什么这样做、读懂某一组成果、复盘需求如何改变、准备下一次交接，或指定自动、新手、专业讲解时使用。按授权范围只读项目资料，形成带来源的故事和可复制的下一步，不写入或批准项目。

- 来源 `PM/.agents/skills/pm-project-story/SKILL.md`
- 版本 `ff2d613ebf9c804dac54656bbaef2676a6be4d07221659555af6cce259887688`

## project-management

Discover authorized Dovspace workspaces and projects, read versioned PM records, and carry out requested project or document changes through the PM gateway.

- 来源 `PM/plugins/dovspace-pm/skills/project-management/SKILL.md`
- 版本 `b978a16ad84b440d4b8d59273e84f6f7ce76ef65908945b5868b54c45acbab06`

## issue-management

Read and update authorized Dovspace tasks and bugs, comments, dependencies and lifecycle state with exact revisions and trustworthy original-operation recovery.

- 来源 `PM/plugins/dovspace-pm/skills/issue-management/SKILL.md`
- 版本 `403b850603ca17755414596aa0e56d30f644c901bf2de9b28c05b7def1873586`

## task-planning

Draft a Dovspace project or issue implementation plan with scope, dependencies, acceptance criteria and evidence gaps; do not create tasks unless the user requests execution.

- 来源 `PM/plugins/dovspace-pm/skills/task-planning/SKILL.md`
- 版本 `3f625d81f0bcf33de21ab1fa7f5f578b958331f8ea29d3861a967b00d519adbf`

## dovspace-agent-sdk

在已安装 Dovspace SDK 的授权宿主上，用 Python 跨会话恢复 PM 任务、编写任务、交接清单、发布成果和完成工作。创建工作区或项目需明确账号权限。

- 来源 `PM/plugins/dovspace-pm/skills/dovspace-agent-sdk/SKILL.md`
- 版本 `15bd7ca565c7765699aaa4cbb6f6d8064110e06236943e12b88fc2c15b93437e`
