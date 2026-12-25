// The catalogue describes the inputs each local renderer actually consumes.
// It has no network, workspace credentials or authority to publish.
export const recipes = [
  {
    id: "weekly",
    name: "跨月周报",
    icon: "CalendarRange",
    type: "功能体验",
    source: "应用演练",
    action: "试用导出",
    example: "开发跨月周报导出，包含结束日",
    pattern: /周报|导出|试用|前端|功能开发|网页|页面开发|交互原型/i,
    needs: ["离线页面", "周报明细"],
    note: "切换两版，比较结束日的记录。点日期柱查看当天明细，再生成 CSV。",
    proof:
      "演练日历为 2026 年 2 月 23 日至 3 月 1 日，采用上海日期。v1 故意漏掉结束日，v2 包含首尾两日。两个版本共享同一组输入。",
  },
  {
    id: "compare",
    name: "界面改版",
    icon: "Columns2",
    type: "产品设计",
    source: "历史截图",
    action: "对照两版",
    example: "对比移动端项目列表改版前后",
    pattern: /界面|改版|设计|截图|前后对比|像素|视觉|UI\b/i,
    needs: ["改前截图", "改后截图"],
    note: "拖动分隔线查看相同位置的变化。用两端按钮分别查看原图。",
    proof:
      "P1 页面记录，2026-12-25。中文浅色，Linux Chrome 138，390 × 844 浏览器视口，100% 缩放。两张图取自同一对照文件。",
  },
  {
    id: "perf",
    name: "项目打开速度",
    icon: "Gauge",
    type: "性能优化",
    source: "历史实测",
    action: "比较耗时",
    example: "对比项目列表的冷开性能",
    pattern: /性能|加载|耗时|冷开|延迟|提速|P95/i,
    needs: ["基线样本", "候选样本"],
    note: "选择入口和项目数，点击布局查看每次测量。较低的耗时更好。",
    proof:
      "仓库 P1 性能记录。2026-12-25，Linux Chrome 138，1440 × 900，隔离环境。冷开从新上下文导航开始，至首个可用项目按钮中心通过命中检查后的下一帧。每版 80 次。",
  },
  {
    id: "data",
    name: "工时分析",
    icon: "ChartPie",
    type: "数据分析",
    source: "演练数据",
    action: "探索数据",
    example: "按团队分析工时分布",
    pattern: /工时|图表|统计|仪表盘|数据分析|分布|报表/i,
    needs: ["周报明细"],
    note: "按岗位查看占比，再筛选具体日期。切回全部可核对每条工时。",
    proof: "演练数据。各岗位按实际条目求和，以所选日期范围的总工时为分母。无记录时不计算占比。",
  },
  {
    id: "api",
    name: "周报 API",
    icon: "Braces",
    type: "后端接口",
    source: "本地模拟",
    action: "运行请求",
    example: "调试周报 API 的错误响应",
    pattern: /接口|API\b|后端|请求|响应|契约/i,
    needs: ["请求契约", "本地处理器", "周报明细"],
    note: "修改请求参数或选择错误样例，再运行请求。内容仅由页面中的本地处理器计算。",
    proof:
      "GET /reports/weekly 是示例契约。start 与 end 为上海日历日期。日期格式错误返回 400，起止倒置返回 422，无匹配项返回 200 与空数组。没有调用 PM。",
  },
  {
    id: "tests",
    name: "边界复测",
    icon: "ListChecks",
    type: "测试验证",
    source: "本地断言",
    action: "运行用例",
    example: "复测周报的结束日边界",
    pattern: /复测|测试|回归|用例|断言|验证/i,
    needs: ["测试用例", "本地处理器", "周报明细"],
    note: "选一个版本并运行，点任意用例核对期望和实际。修正版也需要执行后才有结果。",
    proof:
      "对本页的周报处理函数运行固定输入和独立预期值。每次结果只适用于所选演示版本，不代表线上结果或正式验收。",
  },
  {
    id: "agents",
    name: "协作回放",
    icon: "Workflow",
    type: "Agent 协作",
    source: "演练回放",
    action: "逐步回放",
    example: "回放 Agent 之间的返工与交接",
    pattern: /协作|交接|返工|Agent\b|Bot\b|分派|回放/i,
    needs: ["交接事件"],
    note: "沿时间线逐步回看交接，进入对应版本复测。",
    proof:
      "参考跨月周报情景重新编排的演练事件。时间、角色均为示例，没有读取或启动实际 Agent 会话。",
  },
  {
    id: "graph",
    name: "工作台架构",
    icon: "Network",
    type: "架构设计",
    source: "源码关系",
    action: "追踪调用",
    example: "梳理工作台模块架构和调用关系",
    pattern: /架构|模块|拓扑|调用|依赖|关系图/i,
    needs: ["模块与调用边"],
    note: "选择节点，高亮直接关联的模块。箭头表示页面嵌入、渲染或读取方向。",
    proof:
      "根据 Paseo 的 pm-container 和 PM 的正式页面入口整理。仅列出与本次交付相关的静态关系，没有推断运行次数。",
  },
];

export const materials = [...new Set(recipes.flatMap((r) => r.needs))];
export const revision = "demo-2";
export function recommend({ text, type, inputs, target = revision }) {
  const explicit = recipes.find((r) => r.id === type);
  const matches = recipes.filter((r) => r.pattern.test(text));
  const strong = matches.filter(
    (r) =>
      r.id !== "weekly" &&
      !(r.id === "compare" && /架构设计/.test(text) && !/界面|截图|改版/.test(text)),
  );
  const choices = strong.length ? strong : matches;
  if (!explicit && choices.length !== 1)
    return {
      reason: choices.length
        ? "有多种交付意图，请选定一个主要动作。"
        : "无法判断要验证的动作，请指定任务类型。",
      choices,
    };
  const recipe = explicit ?? choices[0];
  const missing = recipe.needs.filter(
    (name) => !inputs.some((f) => f.name === name && f.revision === target && f.available),
  );
  const reason = explicit ? "按指定类型选择" : "命中「" + text.match(recipe.pattern)[0] + "」";
  return {
    recipe,
    missing,
    reason,
    ready: !missing.length,
    conflict: !!(explicit && choices.length && !choices.includes(explicit)),
    target,
  };
}

// All dates here are business dates (Asia/Shanghai), not browser-local instants.
export const rows = [
  ["02-23", "设计", "周报信息层级", 3],
  ["02-23", "研发", "接入日历组件", 2],
  ["02-24", "研发", "导出接口", 5],
  ["02-24", "测试", "准备边界用例", 2],
  ["02-25", "设计", "移动端筛选", 4],
  ["02-25", "研发", "日期选择", 2],
  ["02-26", "研发", "CSV 编码", 6],
  ["02-26", "测试", "回归筛选", 2],
  ["02-27", "研发", "统一日期口径", 4],
  ["02-27", "设计", "空状态", 1],
  ["02-28", "测试", "复现跨月问题", 2],
  ["02-28", "研发", "结束日修复", 2],
  ["03-01", "测试", "独立复测", 2],
  ["03-01", "设计", "导出预览", 1],
].map(([day, team, title, hours]) => ({ day: "2026-" + day, team, title, hours }));
export const days = [...new Set(rows.map((r) => r.day))];
export const total = (items) => items.reduce((n, r) => n + r.hours, 0);
function validDay(s) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s
  );
}
export function query(start, end, version = 2) {
  if (!validDay(start) || !validDay(end))
    return { status: 400, error: "请输入有效日期，格式为 YYYY-MM-DD" };
  if (start > end) return { status: 422, error: "结束日不能早于开始日" };
  const items = rows.filter((r) => r.day >= start && (version === 1 ? r.day < end : r.day <= end));
  return { status: 200, count: items.length, hours: total(items), items };
}
export function csv(items) {
  return [
    "日期,岗位,工作项,工时",
    ...items.map((r) => [r.day, r.team, r.title, r.hours].join(",")),
  ].join("\r\n");
}
export const cases = [
  ["跨月保留结束日", days[0], days[6], 200, 14],
  ["单日同时为首尾", days[6], days[6], 200, 2],
  ["起止倒置", days[6], days[0], 422],
  ["无记录日期", "2026-03-02", "2026-03-03", 200, 0],
  ["非法日期", "2026-02-29", days[6], 400],
];
export function runTests(version) {
  return cases.map(([name, start, end, expected, count]) => {
    const result = query(start, end, version);
    return {
      name,
      start,
      end,
      expected,
      count,
      result,
      passed: expected === result.status && count === result.count,
    };
  });
}
export function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[Math.floor((values.length - 1) / 2)] + sorted[Math.floor(values.length / 2)]) / 2;
}
