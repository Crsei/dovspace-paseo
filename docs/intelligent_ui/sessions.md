https://openai.com/index/how-we-built-intelligent-ui/ 帮我翻译一下这篇文章
思考了 51s
我们是如何为 ChatGPT 构建智能界面的
How we built Intelligent UI in ChatGPT

- 发布时间： 2026 年 12 月 18 日
- 作者： Andrew Chen、Ethan Kay
- 英文原文： OpenAI Engineering
- 完整中文译文（含原文配图）： 点击阅读
- 另一份中文译文（含技术对比表）： 点击阅读
  我找到了两份现成的第三方中文译文，并对照英文原文进行了核对。第一份保留了原文的 9 张演示截图，推荐阅读。bookmarks.2aran.com

由于网页原文的版权限制，我无法在这里直接提供整篇逐字翻译。如果你将原文复制过来或上传 PDF，我可以完整翻译。

下面是按照原文结构整理的中文摘要。
一、突破 Markdown 的局限
OpenAI 尝试过三种回答形式。
方案 优点 局限
Markdown 快速、节省 Token 交互能力有限
HTML + JS 高度自由 生成慢、移动端性能问题
预制卡片 精致、响应快 无法覆盖多样化需求
Intelligent UI 动态组合、原生渲染 需要新的运行架构
例如，用户希望比较两个城市的天气，传统卡片只能分别展示两份预报，而 Intelligent UI 可以直接生成适合比较的界面。OpenAI
二、创建新的回答格式
OpenAI 采用了类似 MDX 的格式，结合三种技术。

- Markdown 负责文本表达。
- JSX 负责组合自定义 UI 组件。
- JavaScript 负责状态管理与交互逻辑。
  其中非常重要的一条设计原则是，组件即使没有设置任何属性，无论单独使用还是彼此组合，都应当具有良好的视觉效果。

这样可以减少模型需要做出的设计决策，并降低 Token 消耗。bookmarks.2aran.com
三、ChatGPT 如何渲染回答
整套系统引入了三个核心模块。
模块 职责
服务端编译器 Compiler 将模型输出增量编译为 JavaScript
客户端运行时 Runtime 在沙箱中执行代码、维护状态、处理交互
原生渲染器 Renderer 将组件转换为各平台的原生界面
用户可以在回答尚未生成完毕时操作已经出现的控件，并且后续生成的内容不会重置用户的操作状态。OpenAI
四、软件的新愿景
OpenAI 正在改变产品开发的工作重心。

过去由产品团队提前设计大量界面，供模型选择。现在则着重构建能够生成界面的系统，并训练模型掌握设计审美和工程判断能力。bookmarks.2aran.com
对你正在开发的 Dovspace 的启发
这篇文章与你之前提出的 Display 成果展示系统 高度相关，尤其是你一直在考虑的三个问题。
你之前提出的问题 可以借鉴的方案
如何让 Agent 自主决定展示形式？ 提供可自由组合的基础组件
如何避免 Agent 生成的界面杂乱？ 将设计规范固化到组件默认属性中
如何兼顾自由度和统一性？ 使用受约束的 JSX 组件库，保留 HTML 扩展能力
如何展示多个 Agent 的工作成果？ 支持增量渲染和独立状态管理
Display Skill 应该教什么？ 教模型如何选择表达方式、组织信息、判断交互需求
我认为这篇文章最值得你借鉴的地方，是将设计系统本身变成 Agent 的生成环境。

对于你的 Display 功能，我会建议优先研究这种架构。它能够同时满足你之前提出的自主生成、视觉统一、低学习成本和多智能体成果展示需求。

OpenAI如何侧重构建能够生成界面的系统的，相应的技术栈和系统设计又是什么样的，有没有类似的参考
思考了 4m 6s
我认真研究了一下 OpenAI 这篇技术文章，又查看了几个相关开源项目的源码。我认为这套技术对你正在开发的 Dovspace，尤其是 Display 成果展示系统，有非常大的参考价值。

这个方向在行业里被称为 Generative UI（生成式用户界面），也涉及 Agentic UI 和 Server-Driven UI（服务端驱动界面）。

而且，我已经找到了两个专门复现 ChatGPT Intelligent UI 的开源项目，其中一个甚至公开了组件库、系统提示词、实时渲染机制和评测系统。
一、OpenAI 到底改变了什么？
过去开发软件时，产品经理、设计师和工程师需要提前预测用户需求，并构建对应的界面。

例如，你正在开发的项目管理软件可能需要：

- 任务看板
- Agent 执行面板
- Git Diff 页面
- 测试结果页面
- 设计稿对比页面
- 项目进度页面
- 多智能体协作页面
  每新增一种需求，就可能需要开发一个新页面。

OpenAI 的思路是，把更多开发资源投入到能够生成这些页面的底层系统。
开发维度 传统软件 Generative UI
产品经理 定义具体功能和页面 定义用户目标和能力边界
设计师 设计完整页面 设计组件、视觉规范和组合规则
前端工程师 实现具体页面 实现组件库、渲染器和交互机制
后端工程师 提供业务接口 提供数据、工具、编译和权限管理
AI 模型 填充内容 决定内容、布局和交互方式
测试人员 测试预定义页面 测试生成结果和系统约束
这意味着，开发团队负责设计界面的生成规则，模型根据用户当前的需求设计具体界面。

OpenAI 在文章最后明确提到，他们的产品开发重心已经发生了这种转移，同时开始训练模型掌握优秀的设计和工程原则。OpenAI
二、OpenAI Intelligent UI 的技术架构
根据 OpenAI 在 2026 年 12 月 18 日公开的工程文章，可以还原出下面这套系统架构。
#chatgpt-mermaid-_r_2i3_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(13, 13, 13);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-_r_2i3_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_2i3_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_2i3_ .error-icon{fill:rgb(243, 243, 243);}#chatgpt-mermaid-_r_2i3_ .error-text{fill:rgb(13, 13, 13);stroke:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2i3_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-_r_2i3_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-_r_2i3_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-_r_2i3_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-_r_2i3_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-_r_2i3_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-_r_2i3_ .marker{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2i3_ .marker.cross{stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2i3_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-_r_2i3_ p{margin:0;}#chatgpt-mermaid-_r_2i3_ .label{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2i3_ .cluster-label text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2i3_ .cluster-label span{color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2i3_ .cluster-label span p{background-color:transparent;}#chatgpt-mermaid-_r_2i3_ .label text,#chatgpt-mermaid-_r_2i3_ span{fill:rgb(13, 13, 13);color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2i3_ .node rect,#chatgpt-mermaid-_r_2i3_ .node circle,#chatgpt-mermaid-_r_2i3_ .node ellipse,#chatgpt-mermaid-_r_2i3_ .node polygon,#chatgpt-mermaid-_r_2i3_ .node path{fill:rgb(222, 234, 251);stroke:rgb(83, 154, 248);stroke-width:1px;}#chatgpt-mermaid-_r_2i3_ .rough-node .label text,#chatgpt-mermaid-_r_2i3_ .node .label text,#chatgpt-mermaid-_r_2i3_ .image-shape .label,#chatgpt-mermaid-_r_2i3_ .icon-shape .label{text-anchor:middle;}#chatgpt-mermaid-_r_2i3_ .node .katex path{fill:#000;stroke:#000;stroke-width:1px;}#chatgpt-mermaid-_r_2i3_ .rough-node .label,#chatgpt-mermaid-_r_2i3_ .node .label,#chatgpt-mermaid-_r_2i3_ .image-shape .label,#chatgpt-mermaid-_r_2i3_ .icon-shape .label{text-align:center;}#chatgpt-mermaid-_r_2i3_ .node.clickable{cursor:pointer;}#chatgpt-mermaid-_r_2i3_ .root .anchor path{fill:rgb(143, 143, 143)!important;stroke-width:0;stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2i3_ .arrowheadPath{fill:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2i3_ .edgePath .path{stroke:rgb(143, 143, 143);stroke-width:1px;}#chatgpt-mermaid-_r_2i3_ .flowchart-link{stroke:rgb(143, 143, 143);fill:none;}#chatgpt-mermaid-_r_2i3_ .edgeLabel{background-color:rgb(252, 252, 252);text-align:center;}#chatgpt-mermaid-_r_2i3_ .edgeLabel p{background-color:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2i3_ .edgeLabel rect{opacity:0.5;background-color:rgb(252, 252, 252);fill:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2i3_ .labelBkg{background-color:rgba(252, 252, 252, 0.5);}#chatgpt-mermaid-_r_2i3_ .cluster rect{fill:rgb(243, 243, 243);stroke:rgba(0, 0, 0, 0.1);stroke-width:1px;}#chatgpt-mermaid-_r_2i3_ .cluster text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2i3_ .cluster span{color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2i3_ div.mermaidTooltip{position:absolute;text-align:center;max-width:200px;padding:2px;font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:12px;background:rgb(243, 243, 243);border:1px solid rgba(0, 0, 0, 0.1);border-radius:2px;pointer-events:none;z-index:100;}#chatgpt-mermaid-_r_2i3_ .flowchartTitleText{text-anchor:middle;font-size:18px;fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2i3_ rect.text{fill:none;stroke-width:0;}#chatgpt-mermaid-_r_2i3_ .icon-shape,#chatgpt-mermaid-_r_2i3_ .image-shape{background-color:rgb(252, 252, 252);text-align:center;}#chatgpt-mermaid-_r_2i3_ .icon-shape p,#chatgpt-mermaid-_r_2i3_ .image-shape p{background-color:rgb(252, 252, 252);padding:2px;}#chatgpt-mermaid-_r_2i3_ .icon-shape .label rect,#chatgpt-mermaid-_r_2i3_ .image-shape .label rect{opacity:0.5;background-color:rgb(252, 252, 252);fill:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2i3_ .label-icon{display:inline-block;height:1em;overflow:visible;vertical-align:-0.125em;}#chatgpt-mermaid-_r_2i3_ .node .label-icon path{fill:currentColor;stroke:revert;stroke-width:revert;}#chatgpt-mermaid-_r_2i3_ .node .neo-node{stroke:rgb(83, 154, 248);}#chatgpt-mermaid-_r_2i3_ [data-look="neo"].node rect,#chatgpt-mermaid-_r_2i3_ [data-look="neo"].cluster rect,#chatgpt-mermaid-_r_2i3_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-_r_2i3_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2i3_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-_r_2i3_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-_r_2i3_-gradient);stroke-width:1px;}#chatgpt-mermaid-_r_2i3_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2i3_ [data-look="neo"].node .neo-line path{stroke:rgb(83, 154, 248);filter:none;}#chatgpt-mermaid-_r_2i3_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-_r_2i3_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2i3_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-_r_2i3_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-_r_2i3_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2i3_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-_r_2i3_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2i3_ .node text{font-size:14px;font-weight:600;letter-spacing:normal;fill:rgb(65, 65, 65);}#chatgpt-mermaid-_r_2i3_ .edgeLabels text{font-size:13px;font-weight:600;letter-spacing:-0.08px;fill:rgb(65, 65, 65);}#chatgpt-mermaid-_r_2i3_ .node tspan[font-weight="normal"],#chatgpt-mermaid-_r_2i3_ .edgeLabels tspan[font-weight="normal"]{font-weight:600;}#chatgpt-mermaid-_r_2i3_ .edgeLabel .label rect{opacity:1;rx:13px;ry:13px;fill:rgb(252, 252, 252);stroke:rgb(219, 219, 219);stroke-width:1px;}#chatgpt-mermaid-_r_2i3_ .node rect,#chatgpt-mermaid-_r_2i3_ .node circle,#chatgpt-mermaid-_r_2i3_ .node ellipse,#chatgpt-mermaid-_r_2i3_ .node polygon,#chatgpt-mermaid-_r_2i3_ .node path{fill:rgb(243, 243, 243);stroke:rgba(0, 0, 0, 0.1);stroke-width:1px;}#chatgpt-mermaid-_r_2i3_ .node rect{rx:16px;ry:16px;}#chatgpt-mermaid-_r_2i3_ .mermaid-decision .label-container{fill:rgb(249, 249, 249);stroke:rgb(219, 219, 219);stroke-dasharray:2,2;}#chatgpt-mermaid-_r_2i3_ .edgePaths .flowchart-link{stroke:rgb(143, 143, 143);stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;}#chatgpt-mermaid-_r_2i3_ .marker{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2i3_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}用户提出需求GPT-6 理解任务设计知识与组件能力生成混合格式响应MarkdownJSX 组件JavaScript 交互服务端增量编译器JavaScript 程序异步资源获取客户端沙箱运行时状态管理与差异计算平台原生渲染器WebiOSAndroid用户交互
2.1 已经公开的技术栈
技术层 OpenAI 公开的实现
模型层 经过 Intelligent UI 专项训练的 GPT-6
内容描述 Markdown
界面描述 JSX
交互逻辑 JavaScript
混合响应格式 自研的类 MDX 格式
UI 组件 自研基础组件库
状态管理 类似 React 的 State、Binding、Callback
编译器 自研服务端编译器
运行时 客户端 JavaScript Runtime
增量更新 自研 Reconciler
安全隔离 Sandbox + 受限 API
移动端 平台原生视图
高级扩展 内联 HTML、Web Audio API、3D 能力
安全测试 Daybreak 自动化红队测试
性能优化 Codex 多智能体并行分析
以上是公开信息。OpenAI

目前 OpenAI 尚未在这些文章中披露编译器具体使用的语言、JavaScript 引擎、沙箱实现细节，以及移动端是否采用 React Native、SwiftUI 或其他框架。

因此，下面涉及具体工程选型的部分，是我基于公开架构给出的实现建议。
三、这套系统最核心的六项技术
3.1 构建一套专门供 AI 使用的组件库
这是我认为最值得你研究的部分。

传统前端组件库主要面向人类程序员，例如：

- shadcn/ui
- Radix UI
- Ant Design
- Material UI
  OpenAI 进一步考虑了模型使用组件时的生成成本、选择难度、组合能力和视觉稳定性。

例如，模型直接生成 HTML 时，可能需要输出：

<div style="
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 20px;
  border-radius: 12px;
">
  <h2>项目进度</h2>
  <div>已完成 18 个任务</div>
</div>
如果为模型提供一套高质量的基础组件，同样的内容可以简化为：
<Card>
  <Heading>项目进度</Heading>
  <Text>已完成 18 个任务</Text>
</Card>
上面的代码是原理示意，并非 OpenAI 内部源码。

组件内部已经处理了字体、间距、颜色、响应式布局、暗黑模式等问题。
组件粒度如何选择？
组件粒度 示例 特点
底层原语 Box、Text、Stack、Grid 自由度高
通用组件 Chart、Table、Slider、Tabs 复用性强
领域组件 GitDiff、TestResult、ImageCompare 业务表达准确
完整页面 ProjectDashboard、AgentReport 灵活性较低
OpenAI 特别强调基础组件粒度的选择，需要同时满足自由组合与减少重复实现的需求。OpenAI

对于你的项目，我建议重点建设前三层。
3.2 构建专门的 UI 描述语言
OpenAI 使用了一种类似 MDX 的混合格式，允许模型在同一个响应中组合 Markdown、JSX 和 JavaScript。

举一个简化的项目管理示例：

## 本周项目成果

const [selected, setSelected] = useState("frontend")

<Tabs
value={selected}
onChange={setSelected}
options={["frontend", "backend", "testing"]}
/>

<ProgressChart data={results[selected]} />

<ImageCompare
  before={previousVersion}
  after={currentVersion}
/>

<GitDiff commit={selectedCommit} />
模型可以根据问题决定：
- 是否需要图表。
- 是否需要提供版本切换。
- 是否展示代码差异。
- 哪些内容应该优先展示。
- 哪些信息可以通过交互展开。
这种专门用于描述界面的语言，一般称为 UI DSL（用户界面领域专用语言）。

目前主要有四条技术路线。
方案 表达能力 可控性 代表项目
HTML + JS 极高 较低 CopilotKit 沙箱 UI
JSX + JS 极高 依赖运行时隔离 ChatGPT Intelligent UI
JSON Schema 较高 高 Vercel json-render、A2UI
定制 DSL 较高 较高 Thesys OpenUI、A2UI Express
选择哪一条路线，决定了后续编译器、模型训练、渲染器和安全系统的复杂程度。
3.3 服务端增量编译器
这是 OpenAI 这次公开的架构中，非常有技术含量的部分。

普通代码生成通常需要等待模型输出完整代码，之后才能执行。

Intelligent UI 可以在模型尚未完成生成时，提前展示已经具备渲染条件的部分。

例如，模型目前只输出了：
<Card>
<Heading>项目进度</Heading>
<Chart
编译器可以先处理完整的部分，并补全必要的结束标签。
<Card>
<Heading>项目进度</Heading>
</Card>
等图表的数据和属性生成完毕，再将图表加入当前界面。

与此同时，如果模型需要某项外部资源，例如一张图片，服务端可以提前启动异步获取任务。

这使以下工作能够并行进行：

- 模型生成后续内容
- 服务端编译
- 获取外部资源
- 客户端渲染
- 用户操作已有控件
  OpenAI 还专门设计了 JavaScript 代码块的分隔机制，使部分控件能够在完整回答结束前开始工作。OpenAI

这个机制对于你的多 Agent 展示尤其重要，因为用户完全可以在其他 Agent 仍然工作时，查看已经完成的成果。
3.4 客户端 Runtime 和 Reconciler
这个部分与 React 的工作原理比较接近。

假设用户已经在一个生成出来的展示页面中：

- 选择了第三个任务。
- 展开了某个 Git Diff。
- 将截图缩放到 200%。
- 将时间轴移动到第 35 秒。
  此时，另一个 Agent 又提交了新的测试结果。

如果系统直接重新生成整个页面，用户当前的操作状态就可能全部消失。

因此，需要一个专门维护组件身份和交互状态的运行时。
#chatgpt-mermaid-_r_2j5_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(13, 13, 13);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-_r_2j5_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_2j5_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_2j5_ .error-icon{fill:rgb(243, 243, 243);}#chatgpt-mermaid-_r_2j5_ .error-text{fill:rgb(13, 13, 13);stroke:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2j5_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-_r_2j5_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-_r_2j5_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-_r_2j5_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-_r_2j5_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-_r_2j5_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-_r_2j5_ .marker{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2j5_ .marker.cross{stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2j5_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-_r_2j5_ p{margin:0;}#chatgpt-mermaid-_r_2j5_ .label{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2j5_ .cluster-label text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2j5_ .cluster-label span{color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2j5_ .cluster-label span p{background-color:transparent;}#chatgpt-mermaid-_r_2j5_ .label text,#chatgpt-mermaid-_r_2j5_ span{fill:rgb(13, 13, 13);color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2j5_ .node rect,#chatgpt-mermaid-_r_2j5_ .node circle,#chatgpt-mermaid-_r_2j5_ .node ellipse,#chatgpt-mermaid-_r_2j5_ .node polygon,#chatgpt-mermaid-_r_2j5_ .node path{fill:rgb(222, 234, 251);stroke:rgb(83, 154, 248);stroke-width:1px;}#chatgpt-mermaid-_r_2j5_ .rough-node .label text,#chatgpt-mermaid-_r_2j5_ .node .label text,#chatgpt-mermaid-_r_2j5_ .image-shape .label,#chatgpt-mermaid-_r_2j5_ .icon-shape .label{text-anchor:middle;}#chatgpt-mermaid-_r_2j5_ .node .katex path{fill:#000;stroke:#000;stroke-width:1px;}#chatgpt-mermaid-_r_2j5_ .rough-node .label,#chatgpt-mermaid-_r_2j5_ .node .label,#chatgpt-mermaid-_r_2j5_ .image-shape .label,#chatgpt-mermaid-_r_2j5_ .icon-shape .label{text-align:center;}#chatgpt-mermaid-_r_2j5_ .node.clickable{cursor:pointer;}#chatgpt-mermaid-_r_2j5_ .root .anchor path{fill:rgb(143, 143, 143)!important;stroke-width:0;stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2j5_ .arrowheadPath{fill:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2j5_ .edgePath .path{stroke:rgb(143, 143, 143);stroke-width:1px;}#chatgpt-mermaid-_r_2j5_ .flowchart-link{stroke:rgb(143, 143, 143);fill:none;}#chatgpt-mermaid-_r_2j5_ .edgeLabel{background-color:rgb(252, 252, 252);text-align:center;}#chatgpt-mermaid-_r_2j5_ .edgeLabel p{background-color:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2j5_ .edgeLabel rect{opacity:0.5;background-color:rgb(252, 252, 252);fill:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2j5_ .labelBkg{background-color:rgba(252, 252, 252, 0.5);}#chatgpt-mermaid-_r_2j5_ .cluster rect{fill:rgb(243, 243, 243);stroke:rgba(0, 0, 0, 0.1);stroke-width:1px;}#chatgpt-mermaid-_r_2j5_ .cluster text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2j5_ .cluster span{color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2j5_ div.mermaidTooltip{position:absolute;text-align:center;max-width:200px;padding:2px;font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:12px;background:rgb(243, 243, 243);border:1px solid rgba(0, 0, 0, 0.1);border-radius:2px;pointer-events:none;z-index:100;}#chatgpt-mermaid-_r_2j5_ .flowchartTitleText{text-anchor:middle;font-size:18px;fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2j5_ rect.text{fill:none;stroke-width:0;}#chatgpt-mermaid-_r_2j5_ .icon-shape,#chatgpt-mermaid-_r_2j5_ .image-shape{background-color:rgb(252, 252, 252);text-align:center;}#chatgpt-mermaid-_r_2j5_ .icon-shape p,#chatgpt-mermaid-_r_2j5_ .image-shape p{background-color:rgb(252, 252, 252);padding:2px;}#chatgpt-mermaid-_r_2j5_ .icon-shape .label rect,#chatgpt-mermaid-_r_2j5_ .image-shape .label rect{opacity:0.5;background-color:rgb(252, 252, 252);fill:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2j5_ .label-icon{display:inline-block;height:1em;overflow:visible;vertical-align:-0.125em;}#chatgpt-mermaid-_r_2j5_ .node .label-icon path{fill:currentColor;stroke:revert;stroke-width:revert;}#chatgpt-mermaid-_r_2j5_ .node .neo-node{stroke:rgb(83, 154, 248);}#chatgpt-mermaid-_r_2j5_ [data-look="neo"].node rect,#chatgpt-mermaid-_r_2j5_ [data-look="neo"].cluster rect,#chatgpt-mermaid-_r_2j5_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-_r_2j5_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2j5_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-_r_2j5_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-_r_2j5_-gradient);stroke-width:1px;}#chatgpt-mermaid-_r_2j5_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2j5_ [data-look="neo"].node .neo-line path{stroke:rgb(83, 154, 248);filter:none;}#chatgpt-mermaid-_r_2j5_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-_r_2j5_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2j5_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-_r_2j5_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-_r_2j5_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2j5_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-_r_2j5_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2j5_ .node text{font-size:14px;font-weight:600;letter-spacing:normal;fill:rgb(65, 65, 65);}#chatgpt-mermaid-_r_2j5_ .edgeLabels text{font-size:13px;font-weight:600;letter-spacing:-0.08px;fill:rgb(65, 65, 65);}#chatgpt-mermaid-_r_2j5_ .node tspan[font-weight="normal"],#chatgpt-mermaid-_r_2j5_ .edgeLabels tspan[font-weight="normal"]{font-weight:600;}#chatgpt-mermaid-_r_2j5_ .edgeLabel .label rect{opacity:1;rx:13px;ry:13px;fill:rgb(252, 252, 252);stroke:rgb(219, 219, 219);stroke-width:1px;}#chatgpt-mermaid-_r_2j5_ .node rect,#chatgpt-mermaid-_r_2j5_ .node circle,#chatgpt-mermaid-_r_2j5_ .node ellipse,#chatgpt-mermaid-_r_2j5_ .node polygon,#chatgpt-mermaid-_r_2j5_ .node path{fill:rgb(243, 243, 243);stroke:rgba(0, 0, 0, 0.1);stroke-width:1px;}#chatgpt-mermaid-_r_2j5_ .node rect{rx:16px;ry:16px;}#chatgpt-mermaid-_r_2j5_ .mermaid-decision .label-container{fill:rgb(249, 249, 249);stroke:rgb(219, 219, 219);stroke-dasharray:2,2;}#chatgpt-mermaid-_r_2j5_ .edgePaths .flowchart-link{stroke:rgb(143, 143, 143);stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;}#chatgpt-mermaid-_r_2j5_ .marker{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2j5_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}新生成的界面描述Reconciler 差异计算当前组件树用户当前交互状态保留已有组件更新变化的组件增加或移除组件渲染最新界面
例如，页面中的截图对比组件拥有稳定 ID。
{
"id": "inbox-comparison",
"type": "ImageCompare",
"sourceId": "inbox-v3"
}
用户操作状态单独保存。
{
"inbox-comparison": {
"zoom": 2,
"width": 320,
"splitPosition": 0.65
}
}
这样，即使底层数据发生了变化，只要原有选择仍然有效，就可以保留用户的操作位置。
3.5 安全沙箱与扩展机制
模型生成的 JavaScript 具有执行能力，因此系统必须明确限制代码的访问范围。

对于 Dovspace，在生成界面的过程中尤其需要保护：

- GitHub 仓库权限。
- Agent 私有会话。
- 项目数据库。
- 用户凭证。
- 服务器文件。
- 任务状态和审批权限。
  我建议将生成能力分为三个等级。
  等级 能力 实现方式
  L1 文本、图表、布局、图片对比 声明式组件
  L2 过滤、排序、联动、计算、时间轴 受限表达式和注册函数
  L3 自定义可视化、复杂模拟、3D 隔离的执行环境
  优先使用 L1 和 L2，实际遇到表达能力不足的场景，再引入 L3。

这也符合 OpenAI 保留 HTML 作为高级扩展能力的思路。
3.6 对模型进行设计判断能力训练
这一点很容易被忽略。

OpenAI 在另一篇《GPT-6 and Intelligent UI for everyone》中提到，他们专门扩展了模型训练方法，并对生成界面的清晰度、实用性和完整性进行评估。OpenAI

模型需要学习的包括：

- 什么时候文字已经足够。
- 什么时候应该使用图表。
- 什么时候应该提供交互。
- 什么信息值得放在首屏。
- 什么内容应该隐藏在次级入口。
- 如何组织信息层级。
  如果你目前没有训练基础模型的条件，可以通过以下措施逐步实现类似效果：

组件描述 + Display Skill + 优质示例 + 自动化评测 + 失败案例迭代。
四、目前最值得参考的开源项目
下面这些项目是我结合你现在的需求筛选出来的。

1. Thesys Open Intelligent UI
   最推荐你直接下载研究的项目。

- GitHub：thesysdev/open-intelligent-ui
- 在线体验：Live Demo
- 底层框架：thesysdev/openui
- 开源协议：MIT
  这是一个专门复现 ChatGPT Intelligent UI 交互体验的独立开源项目。

已经实现：

- 流式生成交互界面。
- 自动组合基础组件。
- 图表、地图、图片和 SVG。
- 本地交互状态。
- 动态计算。
- HTML 沙箱。
- 自动生成系统提示词。
- 本地 Ollama 模型接入。
- UI 自动化评测。GitHub
  技术栈
  模块 技术
  前端 Next.js、React、TypeScript
  描述语言 OpenUI Lang 1.0
  组件库 @openuidev/intelligent-ui-library
  解析器 OpenUI Lang Core
  模型接入 OpenAI 兼容接口、Ollama
  地图 MapLibre GL
  测试 Vitest、Playwright
  最值得阅读的源码
  我实际查看了它的组件注册、提示词以及模型接入代码。
  源文件 研究价值
  library.ts 如何注册和扩展模型组件库
  prompt-options.ts 如何教模型生成可交互界面
  chat-handler.ts 如何构建提示词并接收流式输出
  spec.json 如何将组件能力描述给模型
  system-prompt.txt 完整的模型系统提示词
  gallery 组件展示与设计检查
  scripts/bench 生成效果自动评估
  特别值得学习的是它的 Benchmark。

它会使用一组固定问题调用模型，检查生成语法、未注册组件和函数，并在 390px、1280px 两种宽度以及明暗主题下生成截图。

这正好对应你之前提出的，如何让 Agent 构建出稳定、高质量 UI 的问题。GitHub 2. A2UI
最值得研究系统架构的项目。

- GitHub：a2ui-project/a2ui
- 官网：a2ui.org
- 架构文档：How A2UI Works
- 开源协议：Apache 2.0
  A2UI 最初由 Google 发起，目前公开文档已经发展到 v1.0。

它与 OpenAI 的架构有非常多相似之处，尤其适合多智能体应用和跨平台系统。
#chatgpt-mermaid-_r_2jm_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(13, 13, 13);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-_r_2jm_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_2jm_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_2jm_ .error-icon{fill:rgb(243, 243, 243);}#chatgpt-mermaid-_r_2jm_ .error-text{fill:rgb(13, 13, 13);stroke:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2jm_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-_r_2jm_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-_r_2jm_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-_r_2jm_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-_r_2jm_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-_r_2jm_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-_r_2jm_ .marker{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2jm_ .marker.cross{stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2jm_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-_r_2jm_ p{margin:0;}#chatgpt-mermaid-_r_2jm_ .label{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2jm_ .cluster-label text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2jm_ .cluster-label span{color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2jm_ .cluster-label span p{background-color:transparent;}#chatgpt-mermaid-_r_2jm_ .label text,#chatgpt-mermaid-_r_2jm_ span{fill:rgb(13, 13, 13);color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2jm_ .node rect,#chatgpt-mermaid-_r_2jm_ .node circle,#chatgpt-mermaid-_r_2jm_ .node ellipse,#chatgpt-mermaid-_r_2jm_ .node polygon,#chatgpt-mermaid-_r_2jm_ .node path{fill:rgb(222, 234, 251);stroke:rgb(83, 154, 248);stroke-width:1px;}#chatgpt-mermaid-_r_2jm_ .rough-node .label text,#chatgpt-mermaid-_r_2jm_ .node .label text,#chatgpt-mermaid-_r_2jm_ .image-shape .label,#chatgpt-mermaid-_r_2jm_ .icon-shape .label{text-anchor:middle;}#chatgpt-mermaid-_r_2jm_ .node .katex path{fill:#000;stroke:#000;stroke-width:1px;}#chatgpt-mermaid-_r_2jm_ .rough-node .label,#chatgpt-mermaid-_r_2jm_ .node .label,#chatgpt-mermaid-_r_2jm_ .image-shape .label,#chatgpt-mermaid-_r_2jm_ .icon-shape .label{text-align:center;}#chatgpt-mermaid-_r_2jm_ .node.clickable{cursor:pointer;}#chatgpt-mermaid-_r_2jm_ .root .anchor path{fill:rgb(143, 143, 143)!important;stroke-width:0;stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2jm_ .arrowheadPath{fill:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2jm_ .edgePath .path{stroke:rgb(143, 143, 143);stroke-width:1px;}#chatgpt-mermaid-_r_2jm_ .flowchart-link{stroke:rgb(143, 143, 143);fill:none;}#chatgpt-mermaid-_r_2jm_ .edgeLabel{background-color:rgb(252, 252, 252);text-align:center;}#chatgpt-mermaid-_r_2jm_ .edgeLabel p{background-color:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2jm_ .edgeLabel rect{opacity:0.5;background-color:rgb(252, 252, 252);fill:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2jm_ .labelBkg{background-color:rgba(252, 252, 252, 0.5);}#chatgpt-mermaid-_r_2jm_ .cluster rect{fill:rgb(243, 243, 243);stroke:rgba(0, 0, 0, 0.1);stroke-width:1px;}#chatgpt-mermaid-_r_2jm_ .cluster text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2jm_ .cluster span{color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2jm_ div.mermaidTooltip{position:absolute;text-align:center;max-width:200px;padding:2px;font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:12px;background:rgb(243, 243, 243);border:1px solid rgba(0, 0, 0, 0.1);border-radius:2px;pointer-events:none;z-index:100;}#chatgpt-mermaid-_r_2jm_ .flowchartTitleText{text-anchor:middle;font-size:18px;fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2jm_ rect.text{fill:none;stroke-width:0;}#chatgpt-mermaid-_r_2jm_ .icon-shape,#chatgpt-mermaid-_r_2jm_ .image-shape{background-color:rgb(252, 252, 252);text-align:center;}#chatgpt-mermaid-_r_2jm_ .icon-shape p,#chatgpt-mermaid-_r_2jm_ .image-shape p{background-color:rgb(252, 252, 252);padding:2px;}#chatgpt-mermaid-_r_2jm_ .icon-shape .label rect,#chatgpt-mermaid-_r_2jm_ .image-shape .label rect{opacity:0.5;background-color:rgb(252, 252, 252);fill:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2jm_ .label-icon{display:inline-block;height:1em;overflow:visible;vertical-align:-0.125em;}#chatgpt-mermaid-_r_2jm_ .node .label-icon path{fill:currentColor;stroke:revert;stroke-width:revert;}#chatgpt-mermaid-_r_2jm_ .node .neo-node{stroke:rgb(83, 154, 248);}#chatgpt-mermaid-_r_2jm_ [data-look="neo"].node rect,#chatgpt-mermaid-_r_2jm_ [data-look="neo"].cluster rect,#chatgpt-mermaid-_r_2jm_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-_r_2jm_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2jm_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-_r_2jm_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-_r_2jm_-gradient);stroke-width:1px;}#chatgpt-mermaid-_r_2jm_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2jm_ [data-look="neo"].node .neo-line path{stroke:rgb(83, 154, 248);filter:none;}#chatgpt-mermaid-_r_2jm_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-_r_2jm_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2jm_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-_r_2jm_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-_r_2jm_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2jm_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-_r_2jm_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2jm_ .node text{font-size:14px;font-weight:600;letter-spacing:normal;fill:rgb(65, 65, 65);}#chatgpt-mermaid-_r_2jm_ .edgeLabels text{font-size:13px;font-weight:600;letter-spacing:-0.08px;fill:rgb(65, 65, 65);}#chatgpt-mermaid-_r_2jm_ .node tspan[font-weight="normal"],#chatgpt-mermaid-_r_2jm_ .edgeLabels tspan[font-weight="normal"]{font-weight:600;}#chatgpt-mermaid-_r_2jm_ .edgeLabel .label rect{opacity:1;rx:13px;ry:13px;fill:rgb(252, 252, 252);stroke:rgb(219, 219, 219);stroke-width:1px;}#chatgpt-mermaid-_r_2jm_ .node rect,#chatgpt-mermaid-_r_2jm_ .node circle,#chatgpt-mermaid-_r_2jm_ .node ellipse,#chatgpt-mermaid-_r_2jm_ .node polygon,#chatgpt-mermaid-_r_2jm_ .node path{fill:rgb(243, 243, 243);stroke:rgba(0, 0, 0, 0.1);stroke-width:1px;}#chatgpt-mermaid-_r_2jm_ .node rect{rx:16px;ry:16px;}#chatgpt-mermaid-_r_2jm_ .mermaid-decision .label-container{fill:rgb(249, 249, 249);stroke:rgb(219, 219, 219);stroke-dasharray:2,2;}#chatgpt-mermaid-_r_2jm_ .edgePaths .flowchart-link{stroke:rgb(143, 143, 143);stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;}#chatgpt-mermaid-_r_2jm_ .marker{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2jm_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}组件目录 catalog.jsonSkill Generator自动生成模型指令AI Agent业务工具与数据Express DSL 或 JSONCompiler + Validator标准化 UI 消息客户端 Renderer原生组件本地交互与状态
它支持：

- 自动从组件定义生成 Skill。
- Express 描述语言。
- 声明式 JSON。
- 服务端编译与校验。
- 增量组件更新。
- 独立数据模型更新。
- React、Flutter、SwiftUI、Jetpack Compose 等平台渲染。A2UI
  为什么我觉得它特别适合你的 Display？
  因为 A2UI 已经实现了你之前想要的一个关键能力。

从组件目录自动生成 Agent Skill。

例如，你新增了一个 GitDiff 组件，同时定义：

- 能接收什么数据。
- 能触发什么事件。
- 应该在什么场景使用。
- 组件参数有哪些限制。
- 有哪些合法组合。
  系统就可以根据这些结构化定义生成模型所需的使用说明。

以后新增组件时，可以减少手动维护多份提示词带来的不一致。

推荐重点阅读：

- Catalogs
- Inference Formats
- SDKs
- Messages

3. Vercel json-render
   最适合你现阶段快速开发 MVP 的项目。

- GitHub：vercel-labs/json-render
- 官方文档：json-render.dev
- 开源协议：Apache 2.0
  它的核心设计非常简洁。

开发者定义允许使用的组件和操作，模型生成符合约束的 JSON，前端将其映射为真实组件。

例如，简化后的组件定义：
const catalog = defineCatalog(schema, {
components: {
GitDiff: {
props: z.object({
sourceId: z.string(),
}),
description: "展示指定版本的代码变更",
},

    ImageCompare: {
      props: z.object({
        sourceId: z.string(),
      }),
      description: "比较两个版本的界面截图",
    },

},
actions: {},
});
模型生成：
{
"root": "comparison",
"elements": {
"comparison": {
"type": "ImageCompare",
"props": {
"sourceId": "evidence-102"
}
}
}
}
由真实的 React 组件完成渲染。

它还提供 SpecStream，通过 JSONL 和 JSON Patch 实现逐步生成与更新界面。json-render

推荐阅读：

- 组件目录设计
- 流式渲染机制
- 核心模块源码
- 结构校验器源码

4. CopilotKit OpenIntelligentUI
   最值得研究 Agent 如何自主选择展示方式。

- GitHub：CopilotKit/OpenIntelligentUI
- 系统架构
- 展示方式路由设计
- 开源协议：MIT
  这是另一个专门面向 Intelligent UI 的开源项目。

它采用了不同的架构：
#chatgpt-mermaid-_r_2k7_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(13, 13, 13);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-_r_2k7_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_2k7_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_2k7_ .error-icon{fill:rgb(243, 243, 243);}#chatgpt-mermaid-_r_2k7_ .error-text{fill:rgb(13, 13, 13);stroke:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2k7_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-_r_2k7_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-_r_2k7_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-_r_2k7_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-_r_2k7_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-_r_2k7_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-_r_2k7_ .marker{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2k7_ .marker.cross{stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2k7_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-_r_2k7_ p{margin:0;}#chatgpt-mermaid-_r_2k7_ .label{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2k7_ .cluster-label text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2k7_ .cluster-label span{color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2k7_ .cluster-label span p{background-color:transparent;}#chatgpt-mermaid-_r_2k7_ .label text,#chatgpt-mermaid-_r_2k7_ span{fill:rgb(13, 13, 13);color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2k7_ .node rect,#chatgpt-mermaid-_r_2k7_ .node circle,#chatgpt-mermaid-_r_2k7_ .node ellipse,#chatgpt-mermaid-_r_2k7_ .node polygon,#chatgpt-mermaid-_r_2k7_ .node path{fill:rgb(222, 234, 251);stroke:rgb(83, 154, 248);stroke-width:1px;}#chatgpt-mermaid-_r_2k7_ .rough-node .label text,#chatgpt-mermaid-_r_2k7_ .node .label text,#chatgpt-mermaid-_r_2k7_ .image-shape .label,#chatgpt-mermaid-_r_2k7_ .icon-shape .label{text-anchor:middle;}#chatgpt-mermaid-_r_2k7_ .node .katex path{fill:#000;stroke:#000;stroke-width:1px;}#chatgpt-mermaid-_r_2k7_ .rough-node .label,#chatgpt-mermaid-_r_2k7_ .node .label,#chatgpt-mermaid-_r_2k7_ .image-shape .label,#chatgpt-mermaid-_r_2k7_ .icon-shape .label{text-align:center;}#chatgpt-mermaid-_r_2k7_ .node.clickable{cursor:pointer;}#chatgpt-mermaid-_r_2k7_ .root .anchor path{fill:rgb(143, 143, 143)!important;stroke-width:0;stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2k7_ .arrowheadPath{fill:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2k7_ .edgePath .path{stroke:rgb(143, 143, 143);stroke-width:1px;}#chatgpt-mermaid-_r_2k7_ .flowchart-link{stroke:rgb(143, 143, 143);fill:none;}#chatgpt-mermaid-_r_2k7_ .edgeLabel{background-color:rgb(252, 252, 252);text-align:center;}#chatgpt-mermaid-_r_2k7_ .edgeLabel p{background-color:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2k7_ .edgeLabel rect{opacity:0.5;background-color:rgb(252, 252, 252);fill:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2k7_ .labelBkg{background-color:rgba(252, 252, 252, 0.5);}#chatgpt-mermaid-_r_2k7_ .cluster rect{fill:rgb(243, 243, 243);stroke:rgba(0, 0, 0, 0.1);stroke-width:1px;}#chatgpt-mermaid-_r_2k7_ .cluster text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2k7_ .cluster span{color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2k7_ div.mermaidTooltip{position:absolute;text-align:center;max-width:200px;padding:2px;font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:12px;background:rgb(243, 243, 243);border:1px solid rgba(0, 0, 0, 0.1);border-radius:2px;pointer-events:none;z-index:100;}#chatgpt-mermaid-_r_2k7_ .flowchartTitleText{text-anchor:middle;font-size:18px;fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2k7_ rect.text{fill:none;stroke-width:0;}#chatgpt-mermaid-_r_2k7_ .icon-shape,#chatgpt-mermaid-_r_2k7_ .image-shape{background-color:rgb(252, 252, 252);text-align:center;}#chatgpt-mermaid-_r_2k7_ .icon-shape p,#chatgpt-mermaid-_r_2k7_ .image-shape p{background-color:rgb(252, 252, 252);padding:2px;}#chatgpt-mermaid-_r_2k7_ .icon-shape .label rect,#chatgpt-mermaid-_r_2k7_ .image-shape .label rect{opacity:0.5;background-color:rgb(252, 252, 252);fill:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2k7_ .label-icon{display:inline-block;height:1em;overflow:visible;vertical-align:-0.125em;}#chatgpt-mermaid-_r_2k7_ .node .label-icon path{fill:currentColor;stroke:revert;stroke-width:revert;}#chatgpt-mermaid-_r_2k7_ .node .neo-node{stroke:rgb(83, 154, 248);}#chatgpt-mermaid-_r_2k7_ [data-look="neo"].node rect,#chatgpt-mermaid-_r_2k7_ [data-look="neo"].cluster rect,#chatgpt-mermaid-_r_2k7_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-_r_2k7_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2k7_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-_r_2k7_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-_r_2k7_-gradient);stroke-width:1px;}#chatgpt-mermaid-_r_2k7_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2k7_ [data-look="neo"].node .neo-line path{stroke:rgb(83, 154, 248);filter:none;}#chatgpt-mermaid-_r_2k7_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-_r_2k7_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2k7_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-_r_2k7_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-_r_2k7_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2k7_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-_r_2k7_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2k7_ .node text{font-size:14px;font-weight:600;letter-spacing:normal;fill:rgb(65, 65, 65);}#chatgpt-mermaid-_r_2k7_ .edgeLabels text{font-size:13px;font-weight:600;letter-spacing:-0.08px;fill:rgb(65, 65, 65);}#chatgpt-mermaid-_r_2k7_ .node tspan[font-weight="normal"],#chatgpt-mermaid-_r_2k7_ .edgeLabels tspan[font-weight="normal"]{font-weight:600;}#chatgpt-mermaid-_r_2k7_ .edgeLabel .label rect{opacity:1;rx:13px;ry:13px;fill:rgb(252, 252, 252);stroke:rgb(219, 219, 219);stroke-width:1px;}#chatgpt-mermaid-_r_2k7_ .node rect,#chatgpt-mermaid-_r_2k7_ .node circle,#chatgpt-mermaid-_r_2k7_ .node ellipse,#chatgpt-mermaid-_r_2k7_ .node polygon,#chatgpt-mermaid-_r_2k7_ .node path{fill:rgb(243, 243, 243);stroke:rgba(0, 0, 0, 0.1);stroke-width:1px;}#chatgpt-mermaid-_r_2k7_ .node rect{rx:16px;ry:16px;}#chatgpt-mermaid-_r_2k7_ .mermaid-decision .label-container{fill:rgb(249, 249, 249);stroke:rgb(219, 219, 219);stroke-dasharray:2,2;}#chatgpt-mermaid-_r_2k7_ .edgePaths .flowchart-link{stroke:rgb(143, 143, 143);stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;}#chatgpt-mermaid-_r_2k7_ .marker{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2k7_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}用户需求展示方式选择模型普通文字结构化组件自定义交互页面A2UIHTML / CSS / JS隔离 iframe对话界面
它使用 Python Deep Agent、Next.js、CopilotKit 和 AG-UI，并通过单独的 Jev 模型判断采用何种展示方式。

值得注意的是，它目前没有提供跨多轮生成结果的统一 Patch API，而且默认依赖额外的模型服务。GitHub

对你的项目来说，最有参考价值的是它的展示决策机制。5. OpenAI 官方 Apps SDK UI

- GitHub：openai/apps-sdk-ui
- 官方 UI 设计规范
- ChatKit Widgets
  这是 OpenAI 官方公开的设计系统，可以研究它如何实现：
- Design Tokens。
- 字体与间距。
- 颜色层级。
- React 组件。
- 暗黑模式。
- 响应式布局。
- 无障碍交互。
  它采用 React 和 Tailwind CSS 4。openai/apps-sdk-ui · GitHub

需要区分的是，这套公开组件库面向 ChatGPT 应用和插件开发，不能将它直接等同于 ChatGPT 内部的 Intelligent UI 实现。
五、这些开源项目应该如何选择？
以下是我结合你的项目需求给出的工程判断。
项目 最值得学习的能力 对 Dovspace 的价值 推荐程度
Thesys Open Intelligent UI 完整生成体验、Prompt、评测 直接参考产品实现 ★★★★★
A2UI 协议、Skill 生成、跨平台架构 长期系统设计 ★★★★★
json-render JSON 约束、React 渲染 快速落地 ★★★★★
OpenUI DSL、解析器、本地交互 提升表达自由度 ★★★★★
CopilotKit OpenIntelligentUI 生成策略选择、沙箱扩展 Agent 自主决策 ★★★★☆
OpenAI Apps SDK UI 视觉规范和组件默认值 统一设计风格 ★★★★☆
AG-UI Agent 与前端事件通信 多智能体实时更新 ★★★★☆
这里的推荐程度是针对 Dovspace 的适配判断，不代表各项目的通用性能排名。我核对了公开文档及部分核心源码，尚未在你的服务器上进行实际部署和横向性能测试。
六、如果由我来设计 Dovspace 的生成式 UI 系统
我重新查看了你之前的 Dovspace Display 技术实现方案。

其实你之前确定的几项设计已经与这个方向非常接近，包括事实与展示分离、模型只生成 DisplayPlan、宿主控制数据权限、组件注册和共享选择状态。

我会在此基础上进一步构建一套 Dovspace Generative UI Engine。
6.1 整体系统架构
#chatgpt-mermaid-_r_2k8_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(13, 13, 13);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-_r_2k8_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_2k8_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_2k8_ .error-icon{fill:rgb(243, 243, 243);}#chatgpt-mermaid-_r_2k8_ .error-text{fill:rgb(13, 13, 13);stroke:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2k8_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-_r_2k8_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-_r_2k8_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-_r_2k8_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-_r_2k8_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-_r_2k8_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-_r_2k8_ .marker{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2k8_ .marker.cross{stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2k8_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-_r_2k8_ p{margin:0;}#chatgpt-mermaid-_r_2k8_ .label{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2k8_ .cluster-label text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2k8_ .cluster-label span{color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2k8_ .cluster-label span p{background-color:transparent;}#chatgpt-mermaid-_r_2k8_ .label text,#chatgpt-mermaid-_r_2k8_ span{fill:rgb(13, 13, 13);color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2k8_ .node rect,#chatgpt-mermaid-_r_2k8_ .node circle,#chatgpt-mermaid-_r_2k8_ .node ellipse,#chatgpt-mermaid-_r_2k8_ .node polygon,#chatgpt-mermaid-_r_2k8_ .node path{fill:rgb(222, 234, 251);stroke:rgb(83, 154, 248);stroke-width:1px;}#chatgpt-mermaid-_r_2k8_ .rough-node .label text,#chatgpt-mermaid-_r_2k8_ .node .label text,#chatgpt-mermaid-_r_2k8_ .image-shape .label,#chatgpt-mermaid-_r_2k8_ .icon-shape .label{text-anchor:middle;}#chatgpt-mermaid-_r_2k8_ .node .katex path{fill:#000;stroke:#000;stroke-width:1px;}#chatgpt-mermaid-_r_2k8_ .rough-node .label,#chatgpt-mermaid-_r_2k8_ .node .label,#chatgpt-mermaid-_r_2k8_ .image-shape .label,#chatgpt-mermaid-_r_2k8_ .icon-shape .label{text-align:center;}#chatgpt-mermaid-_r_2k8_ .node.clickable{cursor:pointer;}#chatgpt-mermaid-_r_2k8_ .root .anchor path{fill:rgb(143, 143, 143)!important;stroke-width:0;stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2k8_ .arrowheadPath{fill:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2k8_ .edgePath .path{stroke:rgb(143, 143, 143);stroke-width:1px;}#chatgpt-mermaid-_r_2k8_ .flowchart-link{stroke:rgb(143, 143, 143);fill:none;}#chatgpt-mermaid-_r_2k8_ .edgeLabel{background-color:rgb(252, 252, 252);text-align:center;}#chatgpt-mermaid-_r_2k8_ .edgeLabel p{background-color:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2k8_ .edgeLabel rect{opacity:0.5;background-color:rgb(252, 252, 252);fill:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2k8_ .labelBkg{background-color:rgba(252, 252, 252, 0.5);}#chatgpt-mermaid-_r_2k8_ .cluster rect{fill:rgb(243, 243, 243);stroke:rgba(0, 0, 0, 0.1);stroke-width:1px;}#chatgpt-mermaid-_r_2k8_ .cluster text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2k8_ .cluster span{color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2k8_ div.mermaidTooltip{position:absolute;text-align:center;max-width:200px;padding:2px;font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:12px;background:rgb(243, 243, 243);border:1px solid rgba(0, 0, 0, 0.1);border-radius:2px;pointer-events:none;z-index:100;}#chatgpt-mermaid-_r_2k8_ .flowchartTitleText{text-anchor:middle;font-size:18px;fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2k8_ rect.text{fill:none;stroke-width:0;}#chatgpt-mermaid-_r_2k8_ .icon-shape,#chatgpt-mermaid-_r_2k8_ .image-shape{background-color:rgb(252, 252, 252);text-align:center;}#chatgpt-mermaid-_r_2k8_ .icon-shape p,#chatgpt-mermaid-_r_2k8_ .image-shape p{background-color:rgb(252, 252, 252);padding:2px;}#chatgpt-mermaid-_r_2k8_ .icon-shape .label rect,#chatgpt-mermaid-_r_2k8_ .image-shape .label rect{opacity:0.5;background-color:rgb(252, 252, 252);fill:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2k8_ .label-icon{display:inline-block;height:1em;overflow:visible;vertical-align:-0.125em;}#chatgpt-mermaid-_r_2k8_ .node .label-icon path{fill:currentColor;stroke:revert;stroke-width:revert;}#chatgpt-mermaid-_r_2k8_ .node .neo-node{stroke:rgb(83, 154, 248);}#chatgpt-mermaid-_r_2k8_ [data-look="neo"].node rect,#chatgpt-mermaid-_r_2k8_ [data-look="neo"].cluster rect,#chatgpt-mermaid-_r_2k8_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-_r_2k8_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2k8_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-_r_2k8_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-_r_2k8_-gradient);stroke-width:1px;}#chatgpt-mermaid-_r_2k8_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2k8_ [data-look="neo"].node .neo-line path{stroke:rgb(83, 154, 248);filter:none;}#chatgpt-mermaid-_r_2k8_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-_r_2k8_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2k8_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-_r_2k8_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-_r_2k8_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2k8_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-_r_2k8_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2k8_ .node text{font-size:14px;font-weight:600;letter-spacing:normal;fill:rgb(65, 65, 65);}#chatgpt-mermaid-_r_2k8_ .edgeLabels text{font-size:13px;font-weight:600;letter-spacing:-0.08px;fill:rgb(65, 65, 65);}#chatgpt-mermaid-_r_2k8_ .node tspan[font-weight="normal"],#chatgpt-mermaid-_r_2k8_ .edgeLabels tspan[font-weight="normal"]{font-weight:600;}#chatgpt-mermaid-_r_2k8_ .edgeLabel .label rect{opacity:1;rx:13px;ry:13px;fill:rgb(252, 252, 252);stroke:rgb(219, 219, 219);stroke-width:1px;}#chatgpt-mermaid-_r_2k8_ .node rect,#chatgpt-mermaid-_r_2k8_ .node circle,#chatgpt-mermaid-_r_2k8_ .node ellipse,#chatgpt-mermaid-_r_2k8_ .node polygon,#chatgpt-mermaid-_r_2k8_ .node path{fill:rgb(243, 243, 243);stroke:rgba(0, 0, 0, 0.1);stroke-width:1px;}#chatgpt-mermaid-_r_2k8_ .node rect{rx:16px;ry:16px;}#chatgpt-mermaid-_r_2k8_ .mermaid-decision .label-container{fill:rgb(249, 249, 249);stroke:rgb(219, 219, 219);stroke-dasharray:2,2;}#chatgpt-mermaid-_r_2k8_ .edgePaths .flowchart-link{stroke:rgb(143, 143, 143);stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;}#chatgpt-mermaid-_r_2k8_ .marker{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2k8_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}界面生成系统成果与事实层组件注册表设计系统Skill GeneratorDisplay AgentDisplayPlanCoding AgentTesting AgentDesign AgentResearch AgentEvidence Store 成果证据库授权快照与事实整理用户问题结构、权限与证据校验增量更新Display RuntimeReact Renderer用户实际看到的页面交互状态质量评估与反馈
这里有一个很重要的设计原则。

多个 Agent 可以共同提供展示素材，但同一个展示区域应该由统一的规划逻辑来组织。

否则，每个 Agent 都生成自己的页面，最终仍然可能出现你之前遇到的页面混乱、信息重复以及用户需要来回切换的问题。
6.2 推荐技术栈
结合你已有的 TypeScript、React、Fastify 等工程设计，我建议优先复用现有技术。
层级 推荐技术
前端框架 React + TypeScript
基础组件 现有 @pm/ui + Radix UI
设计系统 Design Tokens + CSS Variables
组件描述 Zod + JSON Schema
模型输出 自定义 DisplayPlan
生成式 UI json-render 或自研轻量适配器
高级 DSL 参考 OpenUI Lang、A2UI Express
流式传输 SSE + JSON Patch
状态管理 Zustand 或现有状态管理机制
图表 ECharts、D3.js
Git Diff Monaco Editor、CodeMirror
复杂关系图 React Flow、ELK.js
3D 展示 Three.js
沙箱扩展 独立来源 iframe + CSP + 受限通信
后端 现有 Fastify 服务
持久化 PostgreSQL
UI 自动测试 Playwright + Vitest
视觉评测 截图回归 + 多模态模型评估
这些是建议选型，无需一次性全部引入。
6.3 建立三类组件
第一类：基础布局组件
Stack
Row
Grid
Split
Box
Text
Heading
Divider
Tabs
Accordion
第二类：通用数据组件
Table
Chart
Timeline
Image
Video
Markdown
CodeBlock
Select
Slider
第三类：Dovspace 专属业务组件
GitDiff
ImageCompare
TestResult
TestReplay
TaskProgress
AgentActivity
EvidenceViewer
DesignCompare
DocumentDiff
DependencyGraph
ArtifactPreview
AI 可以将三类组件自由组合。

例如，当用户询问 Agent 完成了哪些 UI 修改时，可以组合出截图对比、问题定位和代码差异。

当用户只想检查测试结果时，则可以重新组合为异常列表、复现步骤和测试录像。
七、直观体验一下这种生成机制
我用你之前 Display 方案中的收件箱按钮测试案例做了一个交互示意。

案例包含两个界面版本和四个屏幕宽度的测量数据。 Dovspace-Display-Implementation.md

你可以切换不同问题，观察同一批数据如何产生不同的展示结构，以及切换宽度时如何直接更新界面。
这个示意使用预设的展示计划模拟模型决策，尚未接入真实大模型。实际交互和数据绑定在本地执行。

这里最重要的是区分三种变化：

- 用户改变问题，模型重新决定界面结构。
- 用户操作控件，运行时直接更新交互状态。
- Agent 提交新结果，优先更新数据，必要时才重新生成界面。
  这能显著减少模型调用次数和不必要的界面重排。
  八、如何持续提高 Agent 生成 UI 的质量？
  这是我认为你后续最值得投入的方向。

你之前也问过，为什么有些 AI 生成的页面会有明显的 AI 痕迹，以及如何让 Agent 设计出更好的 UI/UX。

可以通过以下五个系统共同解决。
8.1 Component Registry
统一定义所有组件的：

- 参数。
- 使用场景。
- 数据要求。
- 默认视觉效果。
- 可触发操作。
- 允许的组合方式。
- 移动端适配。
- 失败降级方式。
  8.2 Skill Generator
  根据组件注册表，自动生成模型所需要的组件使用说明。

手工维护的 Display Skill 主要负责设计判断原则。

自动生成的部分负责组件名称、参数、类型、事件和使用示例。

这部分可以直接参考 A2UI。
8.3 Design Gallery
建立一个类似 Storybook 的内部展示环境。

可以统一查看：

- 所有基础组件。
- 所有业务组件。
- 常见组合。
- 不同屏幕宽度。
- 明暗主题。
- Agent 自动生成的历史页面。
  这也可以与你之前研究 Linear 重构 UI 时，希望全局查看所有页面的需求结合起来。
  8.4 Generative UI Benchmark
  建立一组固定的测试问题。
  测试问题 预期行为
  昨天完成了什么？ 汇总成果，避免逐 Agent 重复报告
  首页改了什么？ 优先展示前后对比
  哪些测试失败了？ 优先定位失败项
  这个功能能直接体验吗？ 提供真实、已授权的预览入口
  这个 Bug 修复了吗？ 检查原始复现条件和复测证据
  给我看详细代码 定位相关 Git Diff
  只告诉我最终结果 尽量简洁
  展示所有任务 提供可检索的完整覆盖范围
  然后对每个模型、每版提示词和每次组件更新运行同一套评测。
  建议评测指标
  指标 衡量内容
  Schema Validity 生成结构是否合法
  Component Accuracy 组件选择是否合理
  Evidence Accuracy 数据是否绑定到正确证据
  Visual Consistency 是否符合统一设计规范
  Layout Stability 更新时是否出现无意义重排
  Interaction Success 用户操作是否有效
  Time to First UI 首个可见界面的耗时
  Time to Interactive 首次可操作的耗时
  Token Cost 每次生成成本
  Task Success 用户能否正确完成判断
  8.5 失败案例反馈系统
  #chatgpt-mermaid-_r_2l1_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(13, 13, 13);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-_r_2l1_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_2l1_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_2l1_ .error-icon{fill:rgb(243, 243, 243);}#chatgpt-mermaid-_r_2l1_ .error-text{fill:rgb(13, 13, 13);stroke:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2l1_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-_r_2l1_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-_r_2l1_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-_r_2l1_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-_r_2l1_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-_r_2l1_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-_r_2l1_ .marker{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2l1_ .marker.cross{stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2l1_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-_r_2l1_ p{margin:0;}#chatgpt-mermaid-_r_2l1_ .label{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2l1_ .cluster-label text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2l1_ .cluster-label span{color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2l1_ .cluster-label span p{background-color:transparent;}#chatgpt-mermaid-_r_2l1_ .label text,#chatgpt-mermaid-_r_2l1_ span{fill:rgb(13, 13, 13);color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2l1_ .node rect,#chatgpt-mermaid-_r_2l1_ .node circle,#chatgpt-mermaid-_r_2l1_ .node ellipse,#chatgpt-mermaid-_r_2l1_ .node polygon,#chatgpt-mermaid-_r_2l1_ .node path{fill:rgb(222, 234, 251);stroke:rgb(83, 154, 248);stroke-width:1px;}#chatgpt-mermaid-_r_2l1_ .rough-node .label text,#chatgpt-mermaid-_r_2l1_ .node .label text,#chatgpt-mermaid-_r_2l1_ .image-shape .label,#chatgpt-mermaid-_r_2l1_ .icon-shape .label{text-anchor:middle;}#chatgpt-mermaid-_r_2l1_ .node .katex path{fill:#000;stroke:#000;stroke-width:1px;}#chatgpt-mermaid-_r_2l1_ .rough-node .label,#chatgpt-mermaid-_r_2l1_ .node .label,#chatgpt-mermaid-_r_2l1_ .image-shape .label,#chatgpt-mermaid-_r_2l1_ .icon-shape .label{text-align:center;}#chatgpt-mermaid-_r_2l1_ .node.clickable{cursor:pointer;}#chatgpt-mermaid-_r_2l1_ .root .anchor path{fill:rgb(143, 143, 143)!important;stroke-width:0;stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2l1_ .arrowheadPath{fill:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2l1_ .edgePath .path{stroke:rgb(143, 143, 143);stroke-width:1px;}#chatgpt-mermaid-_r_2l1_ .flowchart-link{stroke:rgb(143, 143, 143);fill:none;}#chatgpt-mermaid-_r_2l1_ .edgeLabel{background-color:rgb(252, 252, 252);text-align:center;}#chatgpt-mermaid-_r_2l1_ .edgeLabel p{background-color:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2l1_ .edgeLabel rect{opacity:0.5;background-color:rgb(252, 252, 252);fill:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2l1_ .labelBkg{background-color:rgba(252, 252, 252, 0.5);}#chatgpt-mermaid-_r_2l1_ .cluster rect{fill:rgb(243, 243, 243);stroke:rgba(0, 0, 0, 0.1);stroke-width:1px;}#chatgpt-mermaid-_r_2l1_ .cluster text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2l1_ .cluster span{color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2l1_ div.mermaidTooltip{position:absolute;text-align:center;max-width:200px;padding:2px;font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:12px;background:rgb(243, 243, 243);border:1px solid rgba(0, 0, 0, 0.1);border-radius:2px;pointer-events:none;z-index:100;}#chatgpt-mermaid-_r_2l1_ .flowchartTitleText{text-anchor:middle;font-size:18px;fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2l1_ rect.text{fill:none;stroke-width:0;}#chatgpt-mermaid-_r_2l1_ .icon-shape,#chatgpt-mermaid-_r_2l1_ .image-shape{background-color:rgb(252, 252, 252);text-align:center;}#chatgpt-mermaid-_r_2l1_ .icon-shape p,#chatgpt-mermaid-_r_2l1_ .image-shape p{background-color:rgb(252, 252, 252);padding:2px;}#chatgpt-mermaid-_r_2l1_ .icon-shape .label rect,#chatgpt-mermaid-_r_2l1_ .image-shape .label rect{opacity:0.5;background-color:rgb(252, 252, 252);fill:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2l1_ .label-icon{display:inline-block;height:1em;overflow:visible;vertical-align:-0.125em;}#chatgpt-mermaid-_r_2l1_ .node .label-icon path{fill:currentColor;stroke:revert;stroke-width:revert;}#chatgpt-mermaid-_r_2l1_ .node .neo-node{stroke:rgb(83, 154, 248);}#chatgpt-mermaid-_r_2l1_ [data-look="neo"].node rect,#chatgpt-mermaid-_r_2l1_ [data-look="neo"].cluster rect,#chatgpt-mermaid-_r_2l1_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-_r_2l1_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2l1_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-_r_2l1_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-_r_2l1_-gradient);stroke-width:1px;}#chatgpt-mermaid-_r_2l1_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2l1_ [data-look="neo"].node .neo-line path{stroke:rgb(83, 154, 248);filter:none;}#chatgpt-mermaid-_r_2l1_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-_r_2l1_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2l1_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-_r_2l1_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-_r_2l1_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2l1_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-_r_2l1_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2l1_ .node text{font-size:14px;font-weight:600;letter-spacing:normal;fill:rgb(65, 65, 65);}#chatgpt-mermaid-_r_2l1_ .edgeLabels text{font-size:13px;font-weight:600;letter-spacing:-0.08px;fill:rgb(65, 65, 65);}#chatgpt-mermaid-_r_2l1_ .node tspan[font-weight="normal"],#chatgpt-mermaid-_r_2l1_ .edgeLabels tspan[font-weight="normal"]{font-weight:600;}#chatgpt-mermaid-_r_2l1_ .edgeLabel .label rect{opacity:1;rx:13px;ry:13px;fill:rgb(252, 252, 252);stroke:rgb(219, 219, 219);stroke-width:1px;}#chatgpt-mermaid-_r_2l1_ .node rect,#chatgpt-mermaid-_r_2l1_ .node circle,#chatgpt-mermaid-_r_2l1_ .node ellipse,#chatgpt-mermaid-_r_2l1_ .node polygon,#chatgpt-mermaid-_r_2l1_ .node path{fill:rgb(243, 243, 243);stroke:rgba(0, 0, 0, 0.1);stroke-width:1px;}#chatgpt-mermaid-_r_2l1_ .node rect{rx:16px;ry:16px;}#chatgpt-mermaid-_r_2l1_ .mermaid-decision .label-container{fill:rgb(249, 249, 249);stroke:rgb(219, 219, 219);stroke-dasharray:2,2;}#chatgpt-mermaid-_r_2l1_ .edgePaths .flowchart-link{stroke:rgb(143, 143, 143);stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;}#chatgpt-mermaid-_r_2l1_ .marker{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2l1_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}生成界面自动渲染结构与证据校验截图与视觉评估交互测试汇总失败案例分析失败原因调整组件默认值优化 Display Skill补充训练示例运行回归评测审核并发布新版本
  你可以通过这套机制，在不训练基础模型的情况下持续改善生成效果。等积累了足够多的真实失败案例、人工偏好和高质量生成结果，再评估是否值得进行模型微调。
  九、我建议你的实际开发顺序
  阶段 开发内容 重点参考
  第一阶段 统一基础设计系统及业务组件 OpenAI Apps SDK UI
  第二阶段 建立组件注册与 DisplayPlan 渲染 json-render
  第三阶段 自动生成组件说明与 Skill A2UI
  第四阶段 模型自主选择、组合界面 Thesys Open Intelligent UI
  第五阶段 增量渲染、状态保持、多 Agent 更新 A2UI、AG-UI
  第六阶段 自动化视觉评估与 Benchmark Thesys Benchmark
  第七阶段 高级自定义交互、HTML、3D 沙箱 CopilotKit
  我的建议是，现阶段先深入研究这三个仓库：

1. thesysdev/open-intelligent-ui
2. a2ui-project/a2ui
3. vercel-labs/json-render
   第一个研究产品效果，第二个研究系统架构，第三个研究工程落地。

从更长期的产品角度来看，我甚至认为你可以将 Display 从一个成果展示功能，逐渐发展为 Dovspace 的通用生成式界面引擎。

未来，任务管理、项目分析、Agent 协作、成果验收、设计评审，都可以共享这套能力。保留稳定的工作区、导航和操作入口，把内部需要因任务而变化的展示区域交给 Agent 自主组织。

这可能成为你的产品区别于 Linear、Jira 等传统项目管理软件的一项核心能力。

我觉得继续查看一些开源项目，比如 T3 code、orca、paseo 等。
最近比较火的这个开源 Agent 助手，你看看他们有没有针对 intelligent UI 的对应实现。
思考了 6m 22s
我继续调研了 T3 Code、Orca、Paseo 及其插件生态，并实际查看了它们的核心源码。这次发现比之前研究的几个通用 Generative UI 框架更值得你关注，因为这些项目已经将生成式界面用在了真实的 Coding Agent 工作流中。

尤其是 Paseo，我发现它有一个社区插件，几乎就是你之前设想的 Display 系统的雏形。

它已经实现了 Git Diff、测试结果、设计对比、验收证据、项目进度、多 Agent 工作状态等组件，并且允许 Agent 自主组合这些组件。
一、调研结果总览
截至 2026 年 12 月 21 日，按照本次查询到的 GitHub 数据和公开实现：
项目 GitHub Stars 内置生成式 UI 社区生成式 UI 主要技术路线
Orca 198.8k ✅ ✅ HTML、MCP Apps、JSX DSL、GenUI
T3 Code 106.6k ✅ 支持 MCP Apps 扩展 HTML、Chromium、MCP Apps
Paseo 28.5k 提供扩展机制 ✅ 非常丰富 DSL、A2UI、OpenUI、json-render
OpenClaw — ✅ ✅ HTML Widget、持久化 Dashboard
前三个项目的 Stars 来自仓库页面，属于动态数据。GitHub

如果进一步对比它们与 ChatGPT Intelligent UI 的能力：
能力 T3 Code Orca（含插件） Paseo（含插件） ChatGPT
Agent 自主生成界面 ✅ ✅ ✅ ✅
直接生成 HTML ✅ ✅ ✅ ✅
声明式组件组合 未发现通用内置实现 ✅ ✅ ✅
类 JSX 描述界面 — ✅ 有类似 DSL ✅
边生成边渲染组件 未确认 部分实现 ✅ ✅
本地交互计算 ✅ ✅ ✅ ✅
交互结果返回 Agent MCP Apps MCP Apps ✅ 支持受限操作
专用软件开发组件 以独立功能为主 部分实现 ✅ 通用能力
自动检查生成结果 浏览器预览 部分插件支持 编译与修复 训练和评测体系
这里需要注意，Orca 和 Paseo 的部分能力来自第三方插件。三个项目都没有公开一套与 OpenAI 完全相同的内部模型训练及编译运行架构。
二、Paseo：我认为最值得你深入研究的项目
Paseo 的生成式 UI 生态已经相当丰富。

我找到了以下几个插件。
插件 技术实现 主要能力
Generative UI 自研 DSL 88 个组件、流式生成、证据展示
Gen-UI Plus 扩展 DSL 89 个组件、MCP、Skills
Interactive UI OpenUI、A2UI 自主生成、独立工作面板
JSON Render Vercel json-render JSON Patch、表单、Dashboard
A2UI A2UI v1.0 跨轮次更新、原生组件
A2UI for Paseo A2UI SDK 多问题决策、原生表单
HTML Frame HTML、SVG、Three.js 自定义复杂可视化
Codex Style Visualizer HTML 类似 Codex 的交互式展示
Artifact Viewer HTML、React 成果预览、版本管理、编辑
这些插件均可在 Paseo 的公开插件目录中找到。Paseo plugin

其中有三个特别值得研究。
2.1 Generative UI — 与你的 Display 最接近
GitHub：anh-chu/paseo-plugin-genui

- 开源协议：Apache 2.0
- 插件目录安装量：约 5,900 次
- 组件数量：88 个
- 交互示例：176 个
- 技术栈：TypeScript、React Native、自定义 DSL、Daemon RPC
  该项目从 ComicBit/bb-plugin-genui 移植而来。GitHub

可以直接查看它提供的效果截图：

- 聊天界面与交互式计划
- 完整组件 Gallery
- 交互式 Playground
- 地图与数据交互
  它是如何实现的？
  Agent 在正常回复中输出一个特殊的 ui 代码块。

例如，下面是我按照它的语法编写并实际通过编译的例子：
$n = 3

Card("复测", [
Slider($n, 1, 4),
Metric("已测比例", fmt($n * 25) + "%"),
Button("复测", Send("复测剩余宽度"))
])
Paseo 会将它渲染成包含滑块、动态指标和操作按钮的交互界面。

用户移动滑块时，程序在本地重新计算数值。用户点击复测按钮时，才向 Agent 发送新的请求。
系统架构
#chatgpt-mermaid-_r_2on_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(13, 13, 13);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-_r_2on_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_2on_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_2on_ .error-icon{fill:rgb(243, 243, 243);}#chatgpt-mermaid-_r_2on_ .error-text{fill:rgb(13, 13, 13);stroke:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2on_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-_r_2on_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-_r_2on_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-_r_2on_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-_r_2on_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-_r_2on_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-_r_2on_ .marker{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2on_ .marker.cross{stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2on_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-_r_2on_ p{margin:0;}#chatgpt-mermaid-_r_2on_ .label{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2on_ .cluster-label text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2on_ .cluster-label span{color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2on_ .cluster-label span p{background-color:transparent;}#chatgpt-mermaid-_r_2on_ .label text,#chatgpt-mermaid-_r_2on_ span{fill:rgb(13, 13, 13);color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2on_ .node rect,#chatgpt-mermaid-_r_2on_ .node circle,#chatgpt-mermaid-_r_2on_ .node ellipse,#chatgpt-mermaid-_r_2on_ .node polygon,#chatgpt-mermaid-_r_2on_ .node path{fill:rgb(222, 234, 251);stroke:rgb(83, 154, 248);stroke-width:1px;}#chatgpt-mermaid-_r_2on_ .rough-node .label text,#chatgpt-mermaid-_r_2on_ .node .label text,#chatgpt-mermaid-_r_2on_ .image-shape .label,#chatgpt-mermaid-_r_2on_ .icon-shape .label{text-anchor:middle;}#chatgpt-mermaid-_r_2on_ .node .katex path{fill:#000;stroke:#000;stroke-width:1px;}#chatgpt-mermaid-_r_2on_ .rough-node .label,#chatgpt-mermaid-_r_2on_ .node .label,#chatgpt-mermaid-_r_2on_ .image-shape .label,#chatgpt-mermaid-_r_2on_ .icon-shape .label{text-align:center;}#chatgpt-mermaid-_r_2on_ .node.clickable{cursor:pointer;}#chatgpt-mermaid-_r_2on_ .root .anchor path{fill:rgb(143, 143, 143)!important;stroke-width:0;stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2on_ .arrowheadPath{fill:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2on_ .edgePath .path{stroke:rgb(143, 143, 143);stroke-width:1px;}#chatgpt-mermaid-_r_2on_ .flowchart-link{stroke:rgb(143, 143, 143);fill:none;}#chatgpt-mermaid-_r_2on_ .edgeLabel{background-color:rgb(252, 252, 252);text-align:center;}#chatgpt-mermaid-_r_2on_ .edgeLabel p{background-color:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2on_ .edgeLabel rect{opacity:0.5;background-color:rgb(252, 252, 252);fill:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2on_ .labelBkg{background-color:rgba(252, 252, 252, 0.5);}#chatgpt-mermaid-_r_2on_ .cluster rect{fill:rgb(243, 243, 243);stroke:rgba(0, 0, 0, 0.1);stroke-width:1px;}#chatgpt-mermaid-_r_2on_ .cluster text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2on_ .cluster span{color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2on_ div.mermaidTooltip{position:absolute;text-align:center;max-width:200px;padding:2px;font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:12px;background:rgb(243, 243, 243);border:1px solid rgba(0, 0, 0, 0.1);border-radius:2px;pointer-events:none;z-index:100;}#chatgpt-mermaid-_r_2on_ .flowchartTitleText{text-anchor:middle;font-size:18px;fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2on_ rect.text{fill:none;stroke-width:0;}#chatgpt-mermaid-_r_2on_ .icon-shape,#chatgpt-mermaid-_r_2on_ .image-shape{background-color:rgb(252, 252, 252);text-align:center;}#chatgpt-mermaid-_r_2on_ .icon-shape p,#chatgpt-mermaid-_r_2on_ .image-shape p{background-color:rgb(252, 252, 252);padding:2px;}#chatgpt-mermaid-_r_2on_ .icon-shape .label rect,#chatgpt-mermaid-_r_2on_ .image-shape .label rect{opacity:0.5;background-color:rgb(252, 252, 252);fill:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2on_ .label-icon{display:inline-block;height:1em;overflow:visible;vertical-align:-0.125em;}#chatgpt-mermaid-_r_2on_ .node .label-icon path{fill:currentColor;stroke:revert;stroke-width:revert;}#chatgpt-mermaid-_r_2on_ .node .neo-node{stroke:rgb(83, 154, 248);}#chatgpt-mermaid-_r_2on_ [data-look="neo"].node rect,#chatgpt-mermaid-_r_2on_ [data-look="neo"].cluster rect,#chatgpt-mermaid-_r_2on_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-_r_2on_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2on_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-_r_2on_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-_r_2on_-gradient);stroke-width:1px;}#chatgpt-mermaid-_r_2on_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2on_ [data-look="neo"].node .neo-line path{stroke:rgb(83, 154, 248);filter:none;}#chatgpt-mermaid-_r_2on_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-_r_2on_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2on_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-_r_2on_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-_r_2on_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2on_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-_r_2on_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2on_ .node text{font-size:14px;font-weight:600;letter-spacing:normal;fill:rgb(65, 65, 65);}#chatgpt-mermaid-_r_2on_ .edgeLabels text{font-size:13px;font-weight:600;letter-spacing:-0.08px;fill:rgb(65, 65, 65);}#chatgpt-mermaid-_r_2on_ .node tspan[font-weight="normal"],#chatgpt-mermaid-_r_2on_ .edgeLabels tspan[font-weight="normal"]{font-weight:600;}#chatgpt-mermaid-_r_2on_ .edgeLabel .label rect{opacity:1;rx:13px;ry:13px;fill:rgb(252, 252, 252);stroke:rgb(219, 219, 219);stroke-width:1px;}#chatgpt-mermaid-_r_2on_ .node rect,#chatgpt-mermaid-_r_2on_ .node circle,#chatgpt-mermaid-_r_2on_ .node ellipse,#chatgpt-mermaid-_r_2on_ .node polygon,#chatgpt-mermaid-_r_2on_ .node path{fill:rgb(243, 243, 243);stroke:rgba(0, 0, 0, 0.1);stroke-width:1px;}#chatgpt-mermaid-_r_2on_ .node rect{rx:16px;ry:16px;}#chatgpt-mermaid-_r_2on_ .mermaid-decision .label-container{fill:rgb(249, 249, 249);stroke:rgb(219, 219, 219);stroke-dasharray:2,2;}#chatgpt-mermaid-_r_2on_ .edgePaths .flowchart-link{stroke:rgb(143, 143, 143);stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;}#chatgpt-mermaid-_r_2on_ .marker{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2on_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}组件目录 Catalog自动生成组件使用说明注入 Agent 上下文Agent 生成 Markdown 与 UIDSLTimeline Transformer普通 MarkdownUI 代码块HTML App 代码块流式编译器语法与组件校验表达式求值React Native Renderer隔离 iframe用户操作Send / Queue错误诊断Agent 自动修正
这里最重要的能力是，Agent 可以在普通消息里自主决定何时生成 UI，以及如何组合组件。
它已经实现的组件
我查看了它的组件注册源码，发现它已经深入到了软件开发和项目管理领域。
分类 组件
Layout Card、Row、Stack、Grid、Tabs、Carousel
Content Text、Metric、Badge、File、Image、Sources
Data Table、Chart、Progress、Timeline、Tree、Diagram
Inputs Slider、Toggle、Checkbox 类控件、Form、EditableTable
Widgets Timer、Quiz、Flashcards、Walkthrough
Project Changes、Commits、PullRequest、Threads、Tests
Dev Logs、StackTrace、Findings、Coverage、Pipeline、Benchmark
Manage Board、Roadmap、Status、Plan、Decision、Estimate
Evidence Acceptance、Compare、Transcript、Provenance
Media Gallery、Map、Hotspots、ImageSearch
尤其是最后几类组件，其设计目标与你的 Display 高度重合。
重点关注 Evidence 组件
组件 能力 对 Dovspace 的意义
Acceptance 验收标准与结果矩阵 判断任务是否真正完成
Compare 图片对比、像素差异 对比设计稿、修改前后效果
Transcript 文本转录与对齐 检查音视频分析结果
Provenance 版本、构建、部署来源 确认实际部署了哪个版本
Tests 读取测试报告 展示实际测试结果
Changes 读取 Git 变化 展示 Agent 完成的代码修改
Threads 展示相关工作线程 多 Agent 协作结果
Hotspots 图片交互热点 标注截图中的问题位置
代码可以直接参考 shared/core/catalog.ts。

它已经能够直接读取 JUnit、Vitest、Jest、覆盖率报告、Git 变更等数据，部分信息可以直接从工作区获取。Paseo plugin
最值得阅读的源码
源码 实现内容 建议优先级
catalog.ts 组件定义、参数、类型和能力边界 P0
instructions.ts 自动生成给 Agent 的 UI 使用说明 P0
streaming.ts 流式编译 P0
evaluate.ts 表达式求值、状态计算 P0
validate.ts DSL 校验 P0
live-ui.tsx 实时界面、交互与状态持久化 P0
index.client.tsx 接入 Paseo 聊天时间线 P1
index.server.ts Agent 生命周期、数据和工具注册 P1
fallback.ts 失败降级与自动修复 P1
acceptance.ts 验收证据解析 P0
我实际运行了它的核心编译器
为了确认这些功能的实际行为，我提取了该插件的 TypeScript 核心模块，在 Node.js 24 环境中进行了独立测试。
测试项目 实际结果
UI 代码只生成了一半 ✅ 成功生成已有组件树
完整 UI 代码 ✅ 编译成功
修改滑块绑定状态 ✅ 75% 自动更新为 100%
完成按钮代码生成 ✅ 补充 Send 操作
JUnit 测试报告尚未加载 ✅ 显示 Loading 节点
加载模拟 JUnit 报告 ✅ 正确解析一项失败、一项通过
使用不存在的组件 ✅ 返回诊断信息和 Error 节点
验收状态填写 done ✅ 识别为 claimed，即声称完成
测试结果与验收结论矛盾 ⚠️ 未自动识别跨组件冲突
最后一点非常重要。

我特意构造了一个案例：

- 测试报告显示 320px 宽度下按钮溢出，测试失败。
- Agent 同时生成一张验收卡片，将 320px 标记为通过。
  结果是两个组件都成功生成，核心编译器没有报告两者之间的矛盾。

这恰好是你之前构建 Dovspace 时提出的核心问题。

当聊天中的结论、任务状态和实际代码证据不一致时，系统能否主动发现？

这个插件已经解决了大量展示问题，但依然需要你自己的事实管理和证据一致性校验机制。

本次测试覆盖编译、求值和证据解析核心，没有运行完整 Paseo 客户端、真实 Agent 调用及移动端渲染。
2.2 Interactive UI — 最接近你想要的产品形态
查看插件

这个插件有一个非常值得关注的设计。

它支持两种使用模式：

- Chat UI Only
- Chat UI + Panels
  即 Agent 可以在聊天消息中生成交互式内容，也可以直接在独立工作面板中生成内容。

它支持：

- 根据用户问题主动选择展示方式。
- 调整对比数据与权重。
- 在截图上选择编号热点。
- 将计划复制到独立面板继续编辑。
- 将多个选择统一提交给 Agent。
- 保存面板状态和历史记录。
- 在 OpenUI 和 A2UI 之间切换运行时。Paseo plugin
  这正好可以解决你之前提到的 Agent 页面和 PM 页面割裂的问题。
  #chatgpt-mermaid-_r_2p4_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(13, 13, 13);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-_r_2p4_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_2p4_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_2p4_ .error-icon{fill:rgb(243, 243, 243);}#chatgpt-mermaid-_r_2p4_ .error-text{fill:rgb(13, 13, 13);stroke:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2p4_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-_r_2p4_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-_r_2p4_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-_r_2p4_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-_r_2p4_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-_r_2p4_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-_r_2p4_ .marker{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2p4_ .marker.cross{stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2p4_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-_r_2p4_ p{margin:0;}#chatgpt-mermaid-_r_2p4_ .label{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2p4_ .cluster-label text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2p4_ .cluster-label span{color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2p4_ .cluster-label span p{background-color:transparent;}#chatgpt-mermaid-_r_2p4_ .label text,#chatgpt-mermaid-_r_2p4_ span{fill:rgb(13, 13, 13);color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2p4_ .node rect,#chatgpt-mermaid-_r_2p4_ .node circle,#chatgpt-mermaid-_r_2p4_ .node ellipse,#chatgpt-mermaid-_r_2p4_ .node polygon,#chatgpt-mermaid-_r_2p4_ .node path{fill:rgb(222, 234, 251);stroke:rgb(83, 154, 248);stroke-width:1px;}#chatgpt-mermaid-_r_2p4_ .rough-node .label text,#chatgpt-mermaid-_r_2p4_ .node .label text,#chatgpt-mermaid-_r_2p4_ .image-shape .label,#chatgpt-mermaid-_r_2p4_ .icon-shape .label{text-anchor:middle;}#chatgpt-mermaid-_r_2p4_ .node .katex path{fill:#000;stroke:#000;stroke-width:1px;}#chatgpt-mermaid-_r_2p4_ .rough-node .label,#chatgpt-mermaid-_r_2p4_ .node .label,#chatgpt-mermaid-_r_2p4_ .image-shape .label,#chatgpt-mermaid-_r_2p4_ .icon-shape .label{text-align:center;}#chatgpt-mermaid-_r_2p4_ .node.clickable{cursor:pointer;}#chatgpt-mermaid-_r_2p4_ .root .anchor path{fill:rgb(143, 143, 143)!important;stroke-width:0;stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2p4_ .arrowheadPath{fill:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2p4_ .edgePath .path{stroke:rgb(143, 143, 143);stroke-width:1px;}#chatgpt-mermaid-_r_2p4_ .flowchart-link{stroke:rgb(143, 143, 143);fill:none;}#chatgpt-mermaid-_r_2p4_ .edgeLabel{background-color:rgb(252, 252, 252);text-align:center;}#chatgpt-mermaid-_r_2p4_ .edgeLabel p{background-color:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2p4_ .edgeLabel rect{opacity:0.5;background-color:rgb(252, 252, 252);fill:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2p4_ .labelBkg{background-color:rgba(252, 252, 252, 0.5);}#chatgpt-mermaid-_r_2p4_ .cluster rect{fill:rgb(243, 243, 243);stroke:rgba(0, 0, 0, 0.1);stroke-width:1px;}#chatgpt-mermaid-_r_2p4_ .cluster text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2p4_ .cluster span{color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2p4_ div.mermaidTooltip{position:absolute;text-align:center;max-width:200px;padding:2px;font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:12px;background:rgb(243, 243, 243);border:1px solid rgba(0, 0, 0, 0.1);border-radius:2px;pointer-events:none;z-index:100;}#chatgpt-mermaid-_r_2p4_ .flowchartTitleText{text-anchor:middle;font-size:18px;fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2p4_ rect.text{fill:none;stroke-width:0;}#chatgpt-mermaid-_r_2p4_ .icon-shape,#chatgpt-mermaid-_r_2p4_ .image-shape{background-color:rgb(252, 252, 252);text-align:center;}#chatgpt-mermaid-_r_2p4_ .icon-shape p,#chatgpt-mermaid-_r_2p4_ .image-shape p{background-color:rgb(252, 252, 252);padding:2px;}#chatgpt-mermaid-_r_2p4_ .icon-shape .label rect,#chatgpt-mermaid-_r_2p4_ .image-shape .label rect{opacity:0.5;background-color:rgb(252, 252, 252);fill:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2p4_ .label-icon{display:inline-block;height:1em;overflow:visible;vertical-align:-0.125em;}#chatgpt-mermaid-_r_2p4_ .node .label-icon path{fill:currentColor;stroke:revert;stroke-width:revert;}#chatgpt-mermaid-_r_2p4_ .node .neo-node{stroke:rgb(83, 154, 248);}#chatgpt-mermaid-_r_2p4_ [data-look="neo"].node rect,#chatgpt-mermaid-_r_2p4_ [data-look="neo"].cluster rect,#chatgpt-mermaid-_r_2p4_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-_r_2p4_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2p4_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-_r_2p4_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-_r_2p4_-gradient);stroke-width:1px;}#chatgpt-mermaid-_r_2p4_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2p4_ [data-look="neo"].node .neo-line path{stroke:rgb(83, 154, 248);filter:none;}#chatgpt-mermaid-_r_2p4_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-_r_2p4_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2p4_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-_r_2p4_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-_r_2p4_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2p4_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-_r_2p4_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2p4_ .node text{font-size:14px;font-weight:600;letter-spacing:normal;fill:rgb(65, 65, 65);}#chatgpt-mermaid-_r_2p4_ .edgeLabels text{font-size:13px;font-weight:600;letter-spacing:-0.08px;fill:rgb(65, 65, 65);}#chatgpt-mermaid-_r_2p4_ .node tspan[font-weight="normal"],#chatgpt-mermaid-_r_2p4_ .edgeLabels tspan[font-weight="normal"]{font-weight:600;}#chatgpt-mermaid-_r_2p4_ .edgeLabel .label rect{opacity:1;rx:13px;ry:13px;fill:rgb(252, 252, 252);stroke:rgb(219, 219, 219);stroke-width:1px;}#chatgpt-mermaid-_r_2p4_ .node rect,#chatgpt-mermaid-_r_2p4_ .node circle,#chatgpt-mermaid-_r_2p4_ .node ellipse,#chatgpt-mermaid-_r_2p4_ .node polygon,#chatgpt-mermaid-_r_2p4_ .node path{fill:rgb(243, 243, 243);stroke:rgba(0, 0, 0, 0.1);stroke-width:1px;}#chatgpt-mermaid-_r_2p4_ .node rect{rx:16px;ry:16px;}#chatgpt-mermaid-_r_2p4_ .mermaid-decision .label-container{fill:rgb(249, 249, 249);stroke:rgb(219, 219, 219);stroke-dasharray:2,2;}#chatgpt-mermaid-_r_2p4_ .edgePaths .flowchart-link{stroke:rgb(143, 143, 143);stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;}#chatgpt-mermaid-_r_2p4_ .marker{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2p4_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}用户提出问题Agent 判断展示需求简短回答聊天内交互组件独立工作面板持续编辑与更新提交反馈给 Agent
  我建议你的 Display 也采用这种渐进式的呈现方式。

简单结果留在聊天中，值得持续查看、比较和操作的结果进入 Display 面板。
2.3 A2UI — 最值得研究持续更新机制
查看插件

这个插件已经实现了 A2UI v1.0 的部分能力。

它有一个关键特点：

Agent 可以在后续对话中更新之前生成的界面。

即使插件或服务端重新启动，也可以从历史消息中重新构建界面状态。

其他能力还包括：

- 使用 a2ui_render 工具。
- 原生组件渲染。
- 本地表单状态。
- 用户主动提交后才向 Agent 发送数据。
- 跨设备适配。
- 旧版界面的替换提示。
  它目前仍有部分协议功能未支持。Paseo plugin

这个机制非常适合你的长期项目成果展示。
三、Orca：已经拥有专门的 Intelligent UI 实现
GitHub：stablyai/orca

Orca 是这几个项目中另一个值得深入研究的对象。

它同时具备三条实现路线。
3.1 官方内置 Inline Visuals
Orca 已经原生实现了 Agent 在聊天中生成图表、报告、交互页面和原型的能力，桌面端和移动端均提供支持。Orca Docs

其实现方式比较直接。

1. Orca 为当前聊天创建一个独立目录。
2. Agent 根据内置 Skill 生成 HTML 文件。
3. Agent 在回答中插入一个特殊引用标记。
4. Orca 解析标记。
5. 客户端加载 HTML，在隔离环境中显示。
6. Orca 将主题变量传递给生成页面。
   例如：
   ::orca-visual{file="report.html" title="测试结果"}
   最值得阅读的源码

- 官方 orca-chat-visuals/SKILL.md
- 界面引用指令解析器
- 沙箱页面构建
- NativeChatInlineVisual.tsx
- 移动端渲染组件
  它的官方 Skill 非常值得你参考，里面直接规定了：
- 什么时候应该生成可视化内容。
- HTML 文件应该保存在哪里。
- 图片资源如何引用。
- 如何控制页面宽度。
- 如何使用主题变量。
- 哪些视觉设计方式应该避免。
- 允许加载哪些资源。
  Orca 还已经上线 MCP Apps，允许 Claude 和 Codex 的工具返回交互式应用，并向 Agent 发送更新。orca.dev
  3.2 Orca Intelligent UI 插件
  GitHub：lyh20073/orca-intelligent-ui

这是一个确实以 Intelligent UI 为目标的独立社区项目，提供中文文档和演示。

- 中文 README
- Bilibili 演示视频
- Intelligent UI Skill
- 基础组件
- 交互示例
- 渲染器
  它采用受限 JSX 描述界面，提供：
- 15 个可复用基础组件。
- 10 个独立演示。
- 多视图状态联动。
- 动态参数调节。
- 本地模板积累。
- Skill 自动调用。
- MCP 渲染工具。
- Orca 和 DeepSeek Harness 双端支持。GitHub
  其中一个非常值得学习的方向是组件库的持续积累。

新的任务可以使用已有组件，也可以生成新的组合，并将有价值的组合沉淀为可复用模板。

这适合你后续探索 Agent 如何不断改进自己的展示能力。
3.3 Orca Generative UI 插件
GitHub：Chulan-824/orca-plugin-genui

这个项目与前面介绍的 Paseo 插件存在直接关系。
#chatgpt-mermaid-_r_2p9_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(13, 13, 13);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-_r_2p9_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_2p9_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_2p9_ .error-icon{fill:rgb(243, 243, 243);}#chatgpt-mermaid-_r_2p9_ .error-text{fill:rgb(13, 13, 13);stroke:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2p9_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-_r_2p9_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-_r_2p9_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-_r_2p9_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-_r_2p9_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-_r_2p9_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-_r_2p9_ .marker{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2p9_ .marker.cross{stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2p9_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-_r_2p9_ p{margin:0;}#chatgpt-mermaid-_r_2p9_ .label{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2p9_ .cluster-label text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2p9_ .cluster-label span{color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2p9_ .cluster-label span p{background-color:transparent;}#chatgpt-mermaid-_r_2p9_ .label text,#chatgpt-mermaid-_r_2p9_ span{fill:rgb(13, 13, 13);color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2p9_ .node rect,#chatgpt-mermaid-_r_2p9_ .node circle,#chatgpt-mermaid-_r_2p9_ .node ellipse,#chatgpt-mermaid-_r_2p9_ .node polygon,#chatgpt-mermaid-_r_2p9_ .node path{fill:rgb(222, 234, 251);stroke:rgb(83, 154, 248);stroke-width:1px;}#chatgpt-mermaid-_r_2p9_ .rough-node .label text,#chatgpt-mermaid-_r_2p9_ .node .label text,#chatgpt-mermaid-_r_2p9_ .image-shape .label,#chatgpt-mermaid-_r_2p9_ .icon-shape .label{text-anchor:middle;}#chatgpt-mermaid-_r_2p9_ .node .katex path{fill:#000;stroke:#000;stroke-width:1px;}#chatgpt-mermaid-_r_2p9_ .rough-node .label,#chatgpt-mermaid-_r_2p9_ .node .label,#chatgpt-mermaid-_r_2p9_ .image-shape .label,#chatgpt-mermaid-_r_2p9_ .icon-shape .label{text-align:center;}#chatgpt-mermaid-_r_2p9_ .node.clickable{cursor:pointer;}#chatgpt-mermaid-_r_2p9_ .root .anchor path{fill:rgb(143, 143, 143)!important;stroke-width:0;stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2p9_ .arrowheadPath{fill:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2p9_ .edgePath .path{stroke:rgb(143, 143, 143);stroke-width:1px;}#chatgpt-mermaid-_r_2p9_ .flowchart-link{stroke:rgb(143, 143, 143);fill:none;}#chatgpt-mermaid-_r_2p9_ .edgeLabel{background-color:rgb(252, 252, 252);text-align:center;}#chatgpt-mermaid-_r_2p9_ .edgeLabel p{background-color:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2p9_ .edgeLabel rect{opacity:0.5;background-color:rgb(252, 252, 252);fill:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2p9_ .labelBkg{background-color:rgba(252, 252, 252, 0.5);}#chatgpt-mermaid-_r_2p9_ .cluster rect{fill:rgb(243, 243, 243);stroke:rgba(0, 0, 0, 0.1);stroke-width:1px;}#chatgpt-mermaid-_r_2p9_ .cluster text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2p9_ .cluster span{color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2p9_ div.mermaidTooltip{position:absolute;text-align:center;max-width:200px;padding:2px;font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:12px;background:rgb(243, 243, 243);border:1px solid rgba(0, 0, 0, 0.1);border-radius:2px;pointer-events:none;z-index:100;}#chatgpt-mermaid-_r_2p9_ .flowchartTitleText{text-anchor:middle;font-size:18px;fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2p9_ rect.text{fill:none;stroke-width:0;}#chatgpt-mermaid-_r_2p9_ .icon-shape,#chatgpt-mermaid-_r_2p9_ .image-shape{background-color:rgb(252, 252, 252);text-align:center;}#chatgpt-mermaid-_r_2p9_ .icon-shape p,#chatgpt-mermaid-_r_2p9_ .image-shape p{background-color:rgb(252, 252, 252);padding:2px;}#chatgpt-mermaid-_r_2p9_ .icon-shape .label rect,#chatgpt-mermaid-_r_2p9_ .image-shape .label rect{opacity:0.5;background-color:rgb(252, 252, 252);fill:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2p9_ .label-icon{display:inline-block;height:1em;overflow:visible;vertical-align:-0.125em;}#chatgpt-mermaid-_r_2p9_ .node .label-icon path{fill:currentColor;stroke:revert;stroke-width:revert;}#chatgpt-mermaid-_r_2p9_ .node .neo-node{stroke:rgb(83, 154, 248);}#chatgpt-mermaid-_r_2p9_ [data-look="neo"].node rect,#chatgpt-mermaid-_r_2p9_ [data-look="neo"].cluster rect,#chatgpt-mermaid-_r_2p9_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-_r_2p9_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2p9_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-_r_2p9_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-_r_2p9_-gradient);stroke-width:1px;}#chatgpt-mermaid-_r_2p9_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2p9_ [data-look="neo"].node .neo-line path{stroke:rgb(83, 154, 248);filter:none;}#chatgpt-mermaid-_r_2p9_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-_r_2p9_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2p9_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-_r_2p9_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-_r_2p9_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2p9_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-_r_2p9_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2p9_ .node text{font-size:14px;font-weight:600;letter-spacing:normal;fill:rgb(65, 65, 65);}#chatgpt-mermaid-_r_2p9_ .edgeLabels text{font-size:13px;font-weight:600;letter-spacing:-0.08px;fill:rgb(65, 65, 65);}#chatgpt-mermaid-_r_2p9_ .node tspan[font-weight="normal"],#chatgpt-mermaid-_r_2p9_ .edgeLabels tspan[font-weight="normal"]{font-weight:600;}#chatgpt-mermaid-_r_2p9_ .edgeLabel .label rect{opacity:1;rx:13px;ry:13px;fill:rgb(252, 252, 252);stroke:rgb(219, 219, 219);stroke-width:1px;}#chatgpt-mermaid-_r_2p9_ .node rect,#chatgpt-mermaid-_r_2p9_ .node circle,#chatgpt-mermaid-_r_2p9_ .node ellipse,#chatgpt-mermaid-_r_2p9_ .node polygon,#chatgpt-mermaid-_r_2p9_ .node path{fill:rgb(243, 243, 243);stroke:rgba(0, 0, 0, 0.1);stroke-width:1px;}#chatgpt-mermaid-_r_2p9_ .node rect{rx:16px;ry:16px;}#chatgpt-mermaid-_r_2p9_ .mermaid-decision .label-container{fill:rgb(249, 249, 249);stroke:rgb(219, 219, 219);stroke-dasharray:2,2;}#chatgpt-mermaid-_r_2p9_ .edgePaths .flowchart-link{stroke:rgb(143, 143, 143);stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;}#chatgpt-mermaid-_r_2p9_ .marker{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2p9_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}ComicBit / bb-plugin-genuianh-chu /paseo-plugin-genuiChulan-824 /orca-plugin-genuiPaseo 原生时间线Orca MCP ServerOrca 侧边栏与内联预览
它将 Paseo 的组件语言移植到了 Orca，并提供：

- 88 个组件的目录。
- 176 个示例。
- 可交互 Playground。
- .genui 文件编辑器。
- MCP Server。
- 错误诊断和 Agent 自我修正。
- 侧边栏实时展示。
  但需要区分目录覆盖和实际实现。目前大约 50 个组件提供原生交互式 DOM 渲染，部分 Git 数据、Compare、Acceptance、直接向 Agent 回传等能力仍处于第二阶段规划中。GitHub

另外，Orca 的这两个社区插件均被官方目录标为未经人工审核的高权限插件，适合先阅读源码再评估集成。Orca Plugins
四、T3 Code：采用了更轻量的架构
GitHub：pingdotgg/t3code

官方 Visual Replies 与 MCP Apps 文档

T3 Code 已经实现了：

- Agent 自主生成 HTML 图表。
- 交互式报告。
- UI Mockup。
- 多张截图组合。
- 聊天内渲染。
- 深色和浅色主题适配。
- MCP Apps 交互。
- 移动端展示。
  它最值得参考的地方是生成后的验证流程。
  4.1 两个核心工具
  我在源码中找到了两个专门用于生成式 UI 的内置工具。
  工具 作用
  html_preview 调用浏览器预览生成页面
  html_render 将完成的页面发布到聊天中
  其中 html_preview 可以返回：
- 页面截图。
- 页面实际高度。
- 浏览器控制台信息。
- 缺失的图片。
- 指定屏幕宽度下的渲染结果。
- 明暗主题预览。
  可直接查看 工具定义源码。
  运行机制
  #chatgpt-mermaid-_r_2pa_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(13, 13, 13);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-_r_2pa_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_2pa_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_2pa_ .error-icon{fill:rgb(243, 243, 243);}#chatgpt-mermaid-_r_2pa_ .error-text{fill:rgb(13, 13, 13);stroke:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2pa_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-_r_2pa_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-_r_2pa_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-_r_2pa_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-_r_2pa_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-_r_2pa_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-_r_2pa_ .marker{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2pa_ .marker.cross{stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2pa_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-_r_2pa_ p{margin:0;}#chatgpt-mermaid-_r_2pa_ .label{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2pa_ .cluster-label text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2pa_ .cluster-label span{color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2pa_ .cluster-label span p{background-color:transparent;}#chatgpt-mermaid-_r_2pa_ .label text,#chatgpt-mermaid-_r_2pa_ span{fill:rgb(13, 13, 13);color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2pa_ .node rect,#chatgpt-mermaid-_r_2pa_ .node circle,#chatgpt-mermaid-_r_2pa_ .node ellipse,#chatgpt-mermaid-_r_2pa_ .node polygon,#chatgpt-mermaid-_r_2pa_ .node path{fill:rgb(222, 234, 251);stroke:rgb(83, 154, 248);stroke-width:1px;}#chatgpt-mermaid-_r_2pa_ .rough-node .label text,#chatgpt-mermaid-_r_2pa_ .node .label text,#chatgpt-mermaid-_r_2pa_ .image-shape .label,#chatgpt-mermaid-_r_2pa_ .icon-shape .label{text-anchor:middle;}#chatgpt-mermaid-_r_2pa_ .node .katex path{fill:#000;stroke:#000;stroke-width:1px;}#chatgpt-mermaid-_r_2pa_ .rough-node .label,#chatgpt-mermaid-_r_2pa_ .node .label,#chatgpt-mermaid-_r_2pa_ .image-shape .label,#chatgpt-mermaid-_r_2pa_ .icon-shape .label{text-align:center;}#chatgpt-mermaid-_r_2pa_ .node.clickable{cursor:pointer;}#chatgpt-mermaid-_r_2pa_ .root .anchor path{fill:rgb(143, 143, 143)!important;stroke-width:0;stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2pa_ .arrowheadPath{fill:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2pa_ .edgePath .path{stroke:rgb(143, 143, 143);stroke-width:1px;}#chatgpt-mermaid-_r_2pa_ .flowchart-link{stroke:rgb(143, 143, 143);fill:none;}#chatgpt-mermaid-_r_2pa_ .edgeLabel{background-color:rgb(252, 252, 252);text-align:center;}#chatgpt-mermaid-_r_2pa_ .edgeLabel p{background-color:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2pa_ .edgeLabel rect{opacity:0.5;background-color:rgb(252, 252, 252);fill:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2pa_ .labelBkg{background-color:rgba(252, 252, 252, 0.5);}#chatgpt-mermaid-_r_2pa_ .cluster rect{fill:rgb(243, 243, 243);stroke:rgba(0, 0, 0, 0.1);stroke-width:1px;}#chatgpt-mermaid-_r_2pa_ .cluster text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2pa_ .cluster span{color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2pa_ div.mermaidTooltip{position:absolute;text-align:center;max-width:200px;padding:2px;font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:12px;background:rgb(243, 243, 243);border:1px solid rgba(0, 0, 0, 0.1);border-radius:2px;pointer-events:none;z-index:100;}#chatgpt-mermaid-_r_2pa_ .flowchartTitleText{text-anchor:middle;font-size:18px;fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2pa_ rect.text{fill:none;stroke-width:0;}#chatgpt-mermaid-_r_2pa_ .icon-shape,#chatgpt-mermaid-_r_2pa_ .image-shape{background-color:rgb(252, 252, 252);text-align:center;}#chatgpt-mermaid-_r_2pa_ .icon-shape p,#chatgpt-mermaid-_r_2pa_ .image-shape p{background-color:rgb(252, 252, 252);padding:2px;}#chatgpt-mermaid-_r_2pa_ .icon-shape .label rect,#chatgpt-mermaid-_r_2pa_ .image-shape .label rect{opacity:0.5;background-color:rgb(252, 252, 252);fill:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2pa_ .label-icon{display:inline-block;height:1em;overflow:visible;vertical-align:-0.125em;}#chatgpt-mermaid-_r_2pa_ .node .label-icon path{fill:currentColor;stroke:revert;stroke-width:revert;}#chatgpt-mermaid-_r_2pa_ .node .neo-node{stroke:rgb(83, 154, 248);}#chatgpt-mermaid-_r_2pa_ [data-look="neo"].node rect,#chatgpt-mermaid-_r_2pa_ [data-look="neo"].cluster rect,#chatgpt-mermaid-_r_2pa_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-_r_2pa_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2pa_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-_r_2pa_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-_r_2pa_-gradient);stroke-width:1px;}#chatgpt-mermaid-_r_2pa_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2pa_ [data-look="neo"].node .neo-line path{stroke:rgb(83, 154, 248);filter:none;}#chatgpt-mermaid-_r_2pa_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-_r_2pa_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2pa_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-_r_2pa_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-_r_2pa_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2pa_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-_r_2pa_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2pa_ .node text{font-size:14px;font-weight:600;letter-spacing:normal;fill:rgb(65, 65, 65);}#chatgpt-mermaid-_r_2pa_ .edgeLabels text{font-size:13px;font-weight:600;letter-spacing:-0.08px;fill:rgb(65, 65, 65);}#chatgpt-mermaid-_r_2pa_ .node tspan[font-weight="normal"],#chatgpt-mermaid-_r_2pa_ .edgeLabels tspan[font-weight="normal"]{font-weight:600;}#chatgpt-mermaid-_r_2pa_ .edgeLabel .label rect{opacity:1;rx:13px;ry:13px;fill:rgb(252, 252, 252);stroke:rgb(219, 219, 219);stroke-width:1px;}#chatgpt-mermaid-_r_2pa_ .node rect,#chatgpt-mermaid-_r_2pa_ .node circle,#chatgpt-mermaid-_r_2pa_ .node ellipse,#chatgpt-mermaid-_r_2pa_ .node polygon,#chatgpt-mermaid-_r_2pa_ .node path{fill:rgb(243, 243, 243);stroke:rgba(0, 0, 0, 0.1);stroke-width:1px;}#chatgpt-mermaid-_r_2pa_ .node rect{rx:16px;ry:16px;}#chatgpt-mermaid-_r_2pa_ .mermaid-decision .label-container{fill:rgb(249, 249, 249);stroke:rgb(219, 219, 219);stroke-dasharray:2,2;}#chatgpt-mermaid-_r_2pa_ .edgePaths .flowchart-link{stroke:rgb(143, 143, 143);stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;}#chatgpt-mermaid-_r_2pa_ .marker{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2pa_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}Agent 生成 HTMLhtml_previewHeadless Chromium截图、控制台与布局数据结果是否满足需求html_render保存为会话附件客户端隔离渲染需要调整可以发布
  官方文档也明确介绍了通过内置 Chromium 在发布前检查可视化结果的流程。T3 Code Docs
  推荐研究的源码
  文件 功能
  tools.ts HTML 工具定义
  handlers.ts 工具执行逻辑
  HtmlRender.ts 服务端预览与发布
  htmlRender.ts 布局与主题规范
  HtmlRenderFrame.tsx Web 渲染器
  mcpApp.ts MCP Apps 协议
  在本次检查范围内，没有发现 T3 Code 内置与 OpenAI 类似的通用 JSX 流式编译系统。

它的优势是工程实现比较直接，而且适合自由度要求较高的成果展示。
五、额外发现：OpenClaw 已经在做持久化展示系统
这个项目对你的 Display 也很有价值。

- OpenClaw Show Widget
- Session Dashboards
  OpenClaw 已经实现了让 Agent 通过 show_widget 生成并展示交互式界面的能力。

更重要的是，用户能够把聊天中生成的 Widget 固定到当前会话的 Dashboard。

它支持：

- Agent 生成独立 HTML Widget。
- 将 Widget 固定到 Dashboard。
- 创建持久化的数据报告。
- 更新已经存在的报告。
- 定时刷新展示内容。
- 分别管理不同展示对象的权限。
  其中原生结构化报告支持文本、指标、表格、图表和链接，单份报告最多包含 24 个内容块。OpenClaw

这个设计已经比较接近你想实现的持续成果展示页面。
六、一个对你非常重要的发现：你自己的 Dovspace 已具备接入基础
我顺便检查了你目前的 Crsei/dovspace-paseo 仓库。

你当前 main 分支中的版本情况：
模块 版本
Paseo App 0.17.4
Paseo Server 0.17.4
Plugin SDK 0.17.4
而 anh-chu/paseo-plugin-genui 的插件清单要求 Paseo 0.14.0 或以上。

你的项目已经满足它声明的最低版本要求。

另外，我还确认了你仓库中的以下扩展机制仍然存在。
已有源码 可以复用的能力
agent-stream/view.tsx 聊天消息渲染和插件接入
plugins/timeline/index.ts 加载时间线转换器
plugins/timeline/model.ts 将普通消息转换为自定义组件
PM Integration 对接 PM 服务和工作区
插件接口文档 客户端与服务端插件开发
这意味着你完全可以先基于现有插件机制验证 Generative UI，减少修改底层 Agent 通信协议的工作量。

不过，目前只能确认版本门槛和关键接口存在，尚未完成插件在你的定制分支中的完整安装与兼容性测试。

还有一个需要注意的技术细节：你当前的 Timeline Transformer 会采用第一个成功接管消息的转换器。因此，如果同时启用多个生成式 UI 插件，需要处理它们竞争同一条消息的问题。
七、我现在会如何调整之前的 Display 技术方案？
经过这次研究，我会调整之前建议你从组件协议和渲染器开始自研的开发顺序。

现有开源项目已经解决了相当多的基础工程问题。
7.1 建议直接复用与自主开发的部分
系统模块 参考实现 建议
UI 描述语言 Paseo GenUI 优先复用
流式编译器 Paseo GenUI 优先复用
表达式求值 Paseo GenUI 优先复用
组件注册表 Paseo GenUI 复用并扩展
Skill 自动生成 Paseo GenUI、A2UI 复用并扩展
React Native 渲染器 Paseo GenUI 评估复用
组件 Gallery Paseo GenUI 优先复用
HTML 预览与修正 T3 Code 参考实现
高级 HTML 沙箱 Orca、T3 Code 参考实现
持久化成果面板 OpenClaw 参考实现
多 Agent 成果归并 Dovspace 自主开发
证据可信度校验 Dovspace 自主开发
项目级事实一致性 Dovspace 自主开发
展示版本管理 Dovspace 自主开发
UI 质量评测 Dovspace 自主开发
7.2 推荐的最终架构
#chatgpt-mermaid-_r_2pn_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(13, 13, 13);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-_r_2pn_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_2pn_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-_r_2pn_ .error-icon{fill:rgb(243, 243, 243);}#chatgpt-mermaid-_r_2pn_ .error-text{fill:rgb(13, 13, 13);stroke:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2pn_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-_r_2pn_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-_r_2pn_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-_r_2pn_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-_r_2pn_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-_r_2pn_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-_r_2pn_ .marker{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2pn_ .marker.cross{stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2pn_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-_r_2pn_ p{margin:0;}#chatgpt-mermaid-_r_2pn_ .label{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2pn_ .cluster-label text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2pn_ .cluster-label span{color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2pn_ .cluster-label span p{background-color:transparent;}#chatgpt-mermaid-_r_2pn_ .label text,#chatgpt-mermaid-_r_2pn_ span{fill:rgb(13, 13, 13);color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2pn_ .node rect,#chatgpt-mermaid-_r_2pn_ .node circle,#chatgpt-mermaid-_r_2pn_ .node ellipse,#chatgpt-mermaid-_r_2pn_ .node polygon,#chatgpt-mermaid-_r_2pn_ .node path{fill:rgb(222, 234, 251);stroke:rgb(83, 154, 248);stroke-width:1px;}#chatgpt-mermaid-_r_2pn_ .rough-node .label text,#chatgpt-mermaid-_r_2pn_ .node .label text,#chatgpt-mermaid-_r_2pn_ .image-shape .label,#chatgpt-mermaid-_r_2pn_ .icon-shape .label{text-anchor:middle;}#chatgpt-mermaid-_r_2pn_ .node .katex path{fill:#000;stroke:#000;stroke-width:1px;}#chatgpt-mermaid-_r_2pn_ .rough-node .label,#chatgpt-mermaid-_r_2pn_ .node .label,#chatgpt-mermaid-_r_2pn_ .image-shape .label,#chatgpt-mermaid-_r_2pn_ .icon-shape .label{text-align:center;}#chatgpt-mermaid-_r_2pn_ .node.clickable{cursor:pointer;}#chatgpt-mermaid-_r_2pn_ .root .anchor path{fill:rgb(143, 143, 143)!important;stroke-width:0;stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2pn_ .arrowheadPath{fill:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2pn_ .edgePath .path{stroke:rgb(143, 143, 143);stroke-width:1px;}#chatgpt-mermaid-_r_2pn_ .flowchart-link{stroke:rgb(143, 143, 143);fill:none;}#chatgpt-mermaid-_r_2pn_ .edgeLabel{background-color:rgb(252, 252, 252);text-align:center;}#chatgpt-mermaid-_r_2pn_ .edgeLabel p{background-color:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2pn_ .edgeLabel rect{opacity:0.5;background-color:rgb(252, 252, 252);fill:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2pn_ .labelBkg{background-color:rgba(252, 252, 252, 0.5);}#chatgpt-mermaid-_r_2pn_ .cluster rect{fill:rgb(243, 243, 243);stroke:rgba(0, 0, 0, 0.1);stroke-width:1px;}#chatgpt-mermaid-_r_2pn_ .cluster text{fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2pn_ .cluster span{color:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2pn_ div.mermaidTooltip{position:absolute;text-align:center;max-width:200px;padding:2px;font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:12px;background:rgb(243, 243, 243);border:1px solid rgba(0, 0, 0, 0.1);border-radius:2px;pointer-events:none;z-index:100;}#chatgpt-mermaid-_r_2pn_ .flowchartTitleText{text-anchor:middle;font-size:18px;fill:rgb(13, 13, 13);}#chatgpt-mermaid-_r_2pn_ rect.text{fill:none;stroke-width:0;}#chatgpt-mermaid-_r_2pn_ .icon-shape,#chatgpt-mermaid-_r_2pn_ .image-shape{background-color:rgb(252, 252, 252);text-align:center;}#chatgpt-mermaid-_r_2pn_ .icon-shape p,#chatgpt-mermaid-_r_2pn_ .image-shape p{background-color:rgb(252, 252, 252);padding:2px;}#chatgpt-mermaid-_r_2pn_ .icon-shape .label rect,#chatgpt-mermaid-_r_2pn_ .image-shape .label rect{opacity:0.5;background-color:rgb(252, 252, 252);fill:rgb(252, 252, 252);}#chatgpt-mermaid-_r_2pn_ .label-icon{display:inline-block;height:1em;overflow:visible;vertical-align:-0.125em;}#chatgpt-mermaid-_r_2pn_ .node .label-icon path{fill:currentColor;stroke:revert;stroke-width:revert;}#chatgpt-mermaid-_r_2pn_ .node .neo-node{stroke:rgb(83, 154, 248);}#chatgpt-mermaid-_r_2pn_ [data-look="neo"].node rect,#chatgpt-mermaid-_r_2pn_ [data-look="neo"].cluster rect,#chatgpt-mermaid-_r_2pn_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-_r_2pn_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2pn_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-_r_2pn_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-_r_2pn_-gradient);stroke-width:1px;}#chatgpt-mermaid-_r_2pn_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2pn_ [data-look="neo"].node .neo-line path{stroke:rgb(83, 154, 248);filter:none;}#chatgpt-mermaid-_r_2pn_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-_r_2pn_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2pn_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-_r_2pn_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-_r_2pn_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2pn_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-_r_2pn_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-_r_2pn_ .node text{font-size:14px;font-weight:600;letter-spacing:normal;fill:rgb(65, 65, 65);}#chatgpt-mermaid-_r_2pn_ .edgeLabels text{font-size:13px;font-weight:600;letter-spacing:-0.08px;fill:rgb(65, 65, 65);}#chatgpt-mermaid-_r_2pn_ .node tspan[font-weight="normal"],#chatgpt-mermaid-_r_2pn_ .edgeLabels tspan[font-weight="normal"]{font-weight:600;}#chatgpt-mermaid-_r_2pn_ .edgeLabel .label rect{opacity:1;rx:13px;ry:13px;fill:rgb(252, 252, 252);stroke:rgb(219, 219, 219);stroke-width:1px;}#chatgpt-mermaid-_r_2pn_ .node rect,#chatgpt-mermaid-_r_2pn_ .node circle,#chatgpt-mermaid-_r_2pn_ .node ellipse,#chatgpt-mermaid-_r_2pn_ .node polygon,#chatgpt-mermaid-_r_2pn_ .node path{fill:rgb(243, 243, 243);stroke:rgba(0, 0, 0, 0.1);stroke-width:1px;}#chatgpt-mermaid-_r_2pn_ .node rect{rx:16px;ry:16px;}#chatgpt-mermaid-_r_2pn_ .mermaid-decision .label-container{fill:rgb(249, 249, 249);stroke:rgb(219, 219, 219);stroke-dasharray:2,2;}#chatgpt-mermaid-_r_2pn_ .edgePaths .flowchart-link{stroke:rgb(143, 143, 143);stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;}#chatgpt-mermaid-_r_2pn_ .marker{fill:rgb(143, 143, 143);stroke:rgb(143, 143, 143);}#chatgpt-mermaid-_r_2pn_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}生成式 UI 引擎Dovspace 业务事实层Agent 执行层Display Skill组件 CatalogDisplay AgentDSL CompilerValidatorRuntime成果与证据收集版本和来源管理一致性校验授权后的项目快照Coding AgentTesting AgentDesign AgentResearch Agent聊天内展示任务详情展示项目 Display独立交互工具用户反馈与持续更新
未来你的产品可以只有一套生成式 UI 引擎，同时服务于不同的展示区域。

例如：

- 聊天中的即时回答。
- 单个任务的交付结果。
- 多 Agent 共同完成的工作。
- 项目级整体成果。
- 测试与验收页面。
- 独立的交互式分析工具。
  八、我的最终建议
  如果我们现在正式开始进行 Dovspace 的 Intelligent UI 开发，我建议优先深入研究以下五个项目。
  顺序 项目 研究目标
  1 anh-chu/paseo-plugin-genui 直接复用编译器、组件库与渲染机制
  2 ComicBit/bb-plugin-genui 研究原始实现和证据型组件
  3 pingdotgg/t3code 学习生成、预览、修正、发布流程
  4 lyh20073/orca-intelligent-ui 学习 JSX、Skill 和组件积累
  5 OpenClaw Dashboards 学习持久化和持续更新
  其中第一个项目，我建议直接作为你下一阶段技术验证的基础。

你的长期竞争力可以集中在三个方向。

1. Agent 知道应该展示什么。 根据用户意图，从多个智能体的工作成果中选择最重要的信息。
2. 系统能够保证展示内容可信。 让 Git、测试报告、截图、项目状态和实际部署版本相互核验。
3. 界面能够随着工作持续演进。 用户可以反复查看、操作、追问、修改和验收同一批成果。
   目前这些开源项目在生成界面这件事情上，已经有了比较成熟的探索。而你一直关注的多智能体协作、业务事实一致性以及项目成果验收，仍然有很大的产品创新空间。
