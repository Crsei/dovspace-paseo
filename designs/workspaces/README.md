# Workspaces 本地展示站

从[本地目录](http://127.0.0.1:4176/workspaces)打开编辑器，或在[逐页清单](PAGES.md)对照公开参考页与建议操作。五类共 60 个编辑器。清单和侧栏按参考站顺序排列，网格首页先展示各类代表页。原站的 `/workspaces` 在本次走查中返回 404，本地用这个地址承载目录，保留所有子路径。

## 逐页复查

打开[本机对照页](http://127.0.0.1:4176/compare/)，或将[独立对照包](verify-output/workspaces-parity.zip)完整解压后在浏览器打开 `index.html`。在侧栏选一页，切换原站与复刻版、修复前后、滑动对照或手机暗色。点击任一截图可看原始尺寸。每页都有具体调整、差异和一条带断言的复测流程。

选择原站、修复前或修复后，可按操作名、层次、禁用和未触发状态筛选。[控件日志](verify-output/parity/controls.csv)按页面、菜单路径、角色、标题及同名序号合并，保留尝试次数与事件类型。界面随文档、选择项和时间码变化，三组控件总数不同。自动触发只能证明浏览器向控件发送了事件。结果由专项断言、导出回读和逐页截图对照另行验证。菜单深处的组合状态仍有遗漏。

## 启动

拿到[展示包](verify-output/workspaces-showcase.zip)后，完整解压，在解压目录运行 `node serve.mjs`。通过终端输出的地址访问，不需要安装前端依赖。默认仅监听本机 4176 端口。端口已占用时可用 `PORT=4177 node serve.mjs`。启动后可以断网使用。停止服务按 Ctrl+C。

从源码运行时使用 Node.js 22.12 或更高版本，在本目录执行以下命令。展示站有自己的依赖锁文件，不需要启动 Dovspace、Paseo 或 PM。

```sh
npm ci
npm run dev
```

- 输入中英文页名搜索。按 Ctrl+K 或 ⌘K 打开快速切换，方向键选择，回车打开。用 Ctrl+B 或 ⌘B 收起侧栏。文本编辑时加粗快捷键优先。
- 星标、最近访问、浅色、深色和系统主题保存在当前浏览器。通过左下角 Local studio 菜单查看快捷键或重置示例。
- 一般编辑保留本地草稿。撤销记录只在当前编辑会话有效。三个 Knowledge pages 入口共用内容，Release timeline 和 Team goals 共用问题与目标。重置时会提示影响范围。
- 可先在 Sheets 修改 D13 并检查 G13，再到 3D modeling 复制相机部件。Video editing 的 File 菜单提供 Add studio tour，可加入本站录制的 6 秒无声片段。Website editing 可以导出页面 HTML、项目 JSON 或整个示例站 ZIP。

## 实现范围

按[公开编辑器](https://shadcnblocks-admin.vercel.app/workspaces/document-editor)的导航和交互独立实现，页数与[官方更新说明](https://www.shadcnblocks.com/changelog/shadcn-admin-kit-v2-5-0)一致。示例文字、图片、模型和数据有替换。入口预览由本地程序实际渲染。源文件见 [src/editors](src/editors)，路由与分组见 [routes.json](src/routes.json) 和 [catalog.ts](src/catalog.ts)。编辑器分组按需加载，PDF 导入和三维渲染的依赖不会随目录首屏一起加载。

| 范围       | 使用边界                                                                                                                                                                                                   |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 数据与协作 | 审批、签名、发送、协作及助手使用本地状态或规则。知识库可在同源标签页间切换编辑权。数据库支持单表 SELECT、WHERE、ORDER BY、LIMIT。                                                                          |
| 写作与演示 | Word processor 与 AI document editing 支持基础 DOCX，复杂图片和修订不能无损往返。两种演示编辑器导出 PPTX 时为每页生成一张 1920 × 1080 图片并附讲者备注。本站通过嵌入的工程重新编辑，不支持通用 PPTX 导入。 |
| PDF        | 可检索、标注、重排、签名和分段导出。导出时背景栅格化，原始对象及部分字段会丢失。视觉遮盖不适合作保密脱敏。                                                                                                 |
| 表格       | 支持 87 种函数及跨表引用。可读写 CSV、基础 XLSX 和本地工程。XLSX 上限 2.5 MB、24 张表，每表最多 256 行和 40 列。图表、宏与复杂样式不保证保留。                                                             |
| 图像与三维 | PSD 导出为合成图与 Alpha 通道。保留图层请用本地工程。形状布尔运算、笔刷、蒙版、材质、布料、形变和地形侵蚀仍有简化。三维编辑需要 WebGL。                                                                    |
| 媒体       | 可导入本地素材或使用示例。视频导出无音轨，转录波形为示例。录音室使用测试信号与本地场景，母带读数为估计值，直播仅本地预演。外部媒体刷新后需重新选择，录制结果请离开页面前下载。                             |

存储容量、录制和媒体解码能力随浏览器而异。请使用测试材料，重要草稿请另行导出。图片来源见 [media/sources.json](public/media/sources.json)，字体许可证见 [inter-OFL.txt](public/inter-OFL.txt)。演示包附带依赖许可证。

## 构建与复验

```sh
npm run package:demo
npm run verify
npm run verify:actions
npm run verify:editors
```

脚本在临时本机端口打开生产构建，使用全新浏览器上下文。默认使用系统 Chrome 或已安装的 Playwright Chromium，亦可用 `WS_CHROME` 指定可执行文件。代码改动后重新构建。仅复验一个页面可用 `npm run verify -- document-editor`。更新目录缩略图时先构建，运行 `npm run previews`，然后再打包。

| 检查                                                                                                               | 查看结果                                                                                    |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| 60 条路径在 1440 × 940 浅色和 390 × 844 深色下加载，检查可见控件、损坏图片、页面横向溢出、控制台异常与外部网络请求 | [渲染记录](verify-output/report.json)                                                       |
| 每页至少一条操作，另查页面搜索、收藏、快捷键、主题持久化、浏览器返回、手机抽屉                                     | [交互记录](verify-output/actions/report.json)                                               |
| 离线包                                                                                                             | [本地首页截图](verify-output/workspaces.png) · [ZIP](verify-output/workspaces-showcase.zip) |

另有[工作区专项记录](verify-output/final-core/checks.json)和[逐页复查结果](verify-output/parity/REVIEW.md)。使用桌面 Chrome 和 390 像素触摸模拟，未覆盖实体手机、Safari、真实采集设备、在线协作和每项设置的所有组合。

### 重建对照报告

采集脚本在 [checks/compare](checks/compare)。只在匿名演示和全新浏览器上下文运行。可在脚本参数后追加路径末段，限定本次走查的页面。原站异步加载、权限、硬件与媒体限制可能影响测量，请先检查截图。

1. 用上一版构建运行 `WS_DIST=上一版构建目录 node checks/compare/walk.mjs before`。如果保留了上一版桌面验收截图，放到 `verify-output/compare/base-images/`。
2. 用 `node checks/compare/walk.mjs source` 采集公开演示的桌面画面与操作，用 `node checks/compare/capture.mjs` 采集手机暗色。对延迟就绪的桌面路径可用 `node checks/compare/capture.mjs --desktop 路径末段` 补拍。
3. 用当前构建运行 `node checks/compare/walk.mjs after`。需要补测时在命令前加 `RETRY=5 CONTROLS=yes KEYBOARD=yes`、`RETRY=6 DETAIL=yes TABS=yes` 或 `RETRY=8 REPLAY=yes`，分别重试初始控件、遍历标签、重开面板。补测会合并同一阶段的实际操作。可使用 `node checks/compare/contexts.mjs after 路径末段` 补充选中对象和面板等前置操作。
4. 在同一构建完成渲染和交互验收后运行 `npm run compare:report`。若原始数据放在仓库外，为所有采集和报告命令设置同一个 `WS_COMPARE` 目录。报告生成在 `verify-output/parity/`，可以直接打开，也可以在本目录运行 `npm start` 后访问 `/compare/`。展示 ZIP 仅含应用和运行文件，参考截图另置于对照包。

原始浏览器记录、临时构建及自动生成的报告不纳入源码。 [逐页说明](checks/compare/findings.json)记录本次检查时的修改和限制，每次修改相关功能后应重新核对。
