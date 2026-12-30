# 工作台 P1 浏览器验证

2026-12-30 用 Chrome 145 和临时 PM 数据库验证[工作台计划](../../workbench-refactor-plan.md#p1-对照两份原件并反馈)的 R7、R9、R10、R18。使用[跨月周报样本](../../../scripts/pm/weekly-fixture.mjs)和[定向浏览器脚本](../../../scripts/pm/verify-workbench-tasks.mjs)。截图和评论都来自临时项目。

| Web 入口   | 1440 × 900                                              | 390 × 844                                                                                                             | 320 × 844                          |
| ---------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| 独立 PM    | [对照](desktop-compare.png) · [核对](desktop-check.png) | [试用](mobile-result.png) · [版本](mobile-history.png) · [对照](mobile-compare.png) · [补测草稿](mobile-feedback.png) | [逐日对照](narrow-compare.png)     |
| Paseo 内嵌 | [对照](embedded-compare.png)                            | [逐条核对](embedded-check.png)                                                                                        | [发布前确认](embedded-confirm.png) |

六组均完成试用、换版、对照、核对、草稿和回执流程。窄屏使用浏览器触摸模拟和 2 倍像素密度。每次截屏检查页面和操作栏横向溢出，检查中间的成果区没有审阅操作。未覆盖 Electron、iOS 或 Android 真机、软键盘以及全部主题和字号。

## 验证结果

- **R7**　[版本栏](desktop-history.png)把两份独立 v1 分开，第三份发布的 v1 和 v2 归在一起。实际点击「导出 CSV」后[取消切换](desktop-guard.png)，试用输出保留。输入修改意见，切到历史版再回来，草稿只出现在原版。独立 PM 桌面另测[新发布到达](desktop-arrival.png)，刷新后原来的应用元素仍在，旧版改为只读。
- **R9**　A 的 3 月 1 日有页面记录、CSV 缺行。B 的页面和 CSV 都有记录。展开原始行可看到 B 的「跨月验证」和 6 小时。切到 [UTC 采集](desktop-different-zone.png)后，缺行结论消失。选择同一次发布的旧版可看[正文和引用的差异](desktop-revision.png)。缺文件、输入不同、日期与观察不符、跨项目的拒绝条件另有定向测试。
- **R10**　筛选「待补证」后从第 1 条到第 3 条，再返回第 1 条。未关联的标准提供本版文件入口。改选「只看缺口」，定位第 2 条，核对原始编号、操作、预期和实际输出。
- **R18**　从对照页起草修改，预览只引用 A。单选第 2 条起草补测，保留人工追加的文字。[确认前](desktop-confirm.png)返回编辑，发送次数为 0。确认后让服务器提交，再模拟浏览器丢失响应。通过[原请求回执](desktop-receipt.png)恢复，发送次数为 1。评论只引用该条的构建、CSV 和观察，排除同版未关联的说明文件及其他发布。任务修订保持不变。

## 构建与本机发布

先复现 `pm-motion-samples-20261230-062611` 的两套 Web 资源，再合入工作台的 21 个源文件和测试。定向检查覆盖项目目录、个人收藏、工作台模型和交付模型。开发源码和内嵌构建各通过 40 项，独立构建通过 39 项。三套源码的 TypeScript、受影响文件 ESLint 和 Web 构建均通过。独立 PM 另回归了桌面和触屏下的搜索、合辑、对话链接、置顶及返回。

本机发布版本为 `pm-workbench-review-20261230-063843`。3224 回读 1026 份资源，入口摘要前 12 位为 `fefabdb222c2`。3225 和 8081 使用同一份 PM Web，回读 1024 份资源，入口摘要前 12 位为 `44dc9e0019fd`。保留旧资源和上一版入口，未重启后端。

发布后再次从安装目录加载独立 PM 桌面和内嵌 390 宽触屏页面，接口仍接临时项目。两条流程通过。在三个本机端口分别通过 HTTP 读取入口 HTML 和浏览器实际请求的 67 个 PM 静态资源，逐一比对摘要，均与发布清单一致。

另用项目专用 Chrome 在 3225 只读复验已授权的项目。核对账号、工作区与项目授权后，展开合辑，核对目录数量，查看历史，取消切换并对照上一版。退出核对时原应用仍挂载。缩到 390 × 844 后打开版本、对照和核对，右栏没有横向溢出。未在真实项目发送反馈或保存截图。

## 复测

配置 `WB_CURRENT` 和 `WB_EMBEDDED` 指向对应的 PM Web 构建目录，`WB_PASEO` 指向宿主 Web 构建目录。`WB_CHROMIUM` 可指定 Chrome 可执行文件。使用不同的临时数据库跑两条命令。模拟新发布会改变样本的最新版本，把该用例放在最后。

```sh
node scripts/pm/verify-workbench-tasks.mjs reviewtouch390 reviewtouch320 reviewarrival1440
node scripts/pm/verify-workbench-tasks.mjs embedreview1440 embedreviewtouch390 embedreviewtouch320
```
