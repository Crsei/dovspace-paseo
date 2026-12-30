export const catalog = [
  {
    id: "TASK-071",
    title: "我的首页布局",
    headline: "首页布局 · 亲手排出工作区",
    icon: "panels",
    color: "#12745d",
    origin: "首页布局引擎 · 示例组件",
    boundary: "只在本次体验内应用",
    intro: "拖动组件，或用箭头把项目进度移到第一行。修改宽度、隐藏组件，再试试应用、重载和撤销。",
    source: "service/home/layout.ts · initialHome、move、resize、fitPanels",
    note: "使用正式首页的排序和宽度计算。演练区用内存保存布局，重置或停止即清空。实际首页按账号、工作区在浏览器中保存。",
  },
  {
    id: "TASK-073",
    title: "固定与跟随",
    headline: "同一份发布 · 固定与跟随",
    icon: "pin",
    color: "#6150ab",
    origin: "正式版本解析 · 隔离样本",
    boundary: "不修改真实发布或授权",
    intro: "同时操作固定版和跟随版。切换初版与新版，试试缺少历史、撤权或删除后两张卡会显示什么。",
    source: "service/home/publications.ts · resolvePin 与 delivery/model.ts · pinnedDisplay",
    note: "两版周报和同名发布是受控输入，使用首页的版本选择、历史解析和去重规则。可以用阅读器标题旁的图钉将这份成果真正放到个人首页。",
  },
  {
    id: "TASK-070",
    title: "会话与来源",
    headline: "会话范围 · 哪些记录可见",
    icon: "scope",
    color: "#2164a5",
    origin: "首页筛选规则 · 隔离记录",
    boundary: "不读取真实会话或主机",
    intro: "勾选另一工作区离线，再切换会话范围。把两条受限记录改为各一条，核对计数与来源详情。",
    source: "service/home/session-scope.ts · homeRows 与 homeRestrictions",
    note: "使用正式筛选与受限记录计数逻辑。来源、连接状态和订阅范围由本地样本驱动。真实的会话所有权、授权和订阅不受影响。",
  },
  {
    id: "TASK-065",
    title: "跨月日期复验",
    headline: "跨月日期 · 再算一次首尾边界",
    icon: "calendar",
    color: "#b14b2e",
    origin: "原提交 · 4 条合成时间样例",
    boundary: "只复算样例，不调用外部 SDK",
    intro: "切换上海时间与 UTC，或缩小日期范围。查看原始四个时间点的归属，再对照原报告。",
    source: "TASK-065 · delivery.txt · SHA-256 79bae1dfd4fe",
    note: "从原提交文件逐条提取时间、当地日期与判断结果。当前筛选按所选时区重新计算。自定义范围只供试算，不能代替产品导出测试或人工审核。",
  },
];
export const filename = (id) => id.toLowerCase() + "-experience.html";
export function publication(meta, target, file, previous) {
  const { headline, source, intro, note } = meta;
  const recap = {
    revision: target.revision,
    entries: [
      {
        day: "2026-12-28",
        source,
        request: "在工作台中直接操作这项交付，保留原始材料。",
        change: note,
      },
    ],
  };
  return [
    "```pm-display markdown " + headline,
    '<!--pm-layout {"primary":{"type":"LivePreview"},"secondary":[]}-->',
    "<!--pm-recap " + JSON.stringify(recap) + "-->",
    "[打开交互文件](pm-attachment:" + file + ")",
    "",
    intro,
    "",
    note,
    "",
    previous,
    "",
    "源修订 · " + target.revision.slice(0, 12) + "　 体验不会更改任务状态或审核记录。",
    "```",
  ].join("\n");
}
