import {
  cases,
  csv,
  days,
  materials,
  median,
  query,
  recipes,
  recommend,
  revision,
  rows,
  runTests,
  total,
} from "./model.mjs";
const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (k) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[k],
  );
const byId = (id) => recipes.find((r) => r.id === id);
let resources;
const icon = (name) => resources.symbols[name];
const pick = (key, options, actual) =>
  `<div class="seg">${options.map(([id, label]) => `<button data-do="${key}" data-val="${id}" aria-pressed="${String(actual) === String(id)}">${label}</button>`).join("")}</div>`;
const cmd = (key, label, symbol, cls = "", value = "") =>
  `<button class="control ${cls}" data-do="${key}" data-val="${value}">${symbol ? icon(symbol) : ""}${label}</button>`;
const tag = (text, style = "") => `<span class="tag ${style}">${text}</span>`;
const short = (day) => day.slice(5).replace("-", "/");
const detail = (key, value) =>
  `<div class="datum"><span>${key}</span><strong>${value}</strong></div>`;
const s = {
  id: "weekly",
  tab: "use",
  drawer: false,
  version: 2,
  start: days[0],
  end: days[6],
  day: "",
  sheet: false,
  screen: 0,
  split: 50,
  mode: "pm",
  size: "large",
  layout: "cover",
  team: "全部",
  period: "all",
  apiStart: days[0],
  apiEnd: days[6],
  response: null,
  run: null,
  check: 0,
  step: 0,
  node: 1,
  prompt: recipes[0].example,
  type: "",
  without: [],
  stale: false,
  draft: null,
  inputRows: "",
  custom: null,
};
function shell() {
  const recipe = byId(s.id);
  const generation = s.tab === "generate";
  return `<div class="frame ${s.drawer ? "drawer" : ""}">
  <aside aria-label="交付目录">
    <div class="brand"><span class="logo">${icon("Layers")}</span>Workbench <button data-do="menu" class="mobile" aria-label="关闭目录">${icon("X")}</button></div>
    <nav>
      ${recipes
        .map(
          (
            r,
            i,
          ) => `${i === 0 ? '<div class="caption">体验成果</div>' : ""}${i === 4 ? '<div class="caption">工程与协作</div>' : ""}
        <button data-do="visit" data-val="${r.id}" aria-current="${!generation && r.id === s.id}">${icon(r.icon)}<span>${r.name}</span>${icon("ChevronRight")}</button>`,
        )
        .join("")}
    </nav>
    <div class="local">${icon("ShieldCheck")} 离线演示 · 操作仅在本页生效</div>
  </aside>
  ${s.drawer ? '<button class="scrim" aria-label="收起目录" data-do="menu"></button>' : ""}
  <section class="work">
    <header>
      <button data-do="menu" class="mobile directory" aria-label="打开目录">${icon("Menu")}<small>目录</small></button>
      <span class="crumb">交付体验 ${icon("ChevronRight")}</span><b>${generation ? "Agent 生成" : recipe.name}</b>
      <div class="grow"></div>
      ${generation ? cmd("close", "返回体验", "ArrowLeft") : cmd("generate", "Agent 生成", "Sparkles", "agent")}
    </header>
    <main>
      ${
        generation
          ? generator()
          : `<div class="tabs">
        ${[
          ["use", "体验", "PanelsTopLeft"],
          ["proof", "依据", "ClipboardCheck"],
          ["notes", "说明", "BookOpen"],
        ]
          .map(
            ([key, name, symbol]) =>
              `<button data-do="tab" data-val="${key}" aria-pressed="${s.tab === key}">${icon(symbol)}${name}</button>`,
          )
          .join("")}
        <div class="grow"></div>${tag(recipe.id === "data" && s.custom ? "本地输入" : recipe.source)}
      </div>
      ${s.draft?.id === recipe.id ? `<div class="notice">${icon("Sparkles")}<span>已用示例材料生成「${recipe.type}」 · ${esc(s.draft.text)}</span><button aria-label="关闭提示" data-do="clearDraft">${icon("X")}</button></div>` : ""}
      ${s.tab === "use" ? views[recipe.id]() : supplement(recipe)}`
      }
    </main>
  </section></div>`;
}
function heading(name, opts = "") {
  return `<div class="lead"><h1>${name}</h1>${opts}</div>`;
}
const versions = () =>
  pick(
    "version",
    [
      [1, "v1 初版"],
      [2, "v2 修正版"],
    ],
    s.version,
  );
const teams = ["研发", "设计", "测试"];
function records(items) {
  return `<div class="table">${items.length ? items.map((r) => `<div><time>${short(r.day)}</time><span class="team c${teams.indexOf(r.team)}">${r.team}</span><span>${r.title}</span><b>${r.hours} h</b></div>`).join("") : '<p class="empty">此范围内没有记录</p>'}</div>`;
}
function weekly() {
  const result = query(s.start, s.end, s.version);
  const items = result.items ?? [];
  const subset = s.day ? items.filter((r) => r.day === s.day) : items;
  const select = (id, name, selected) =>
    `<label class="dayfield">${name}<select data-field="${id}" aria-label="${name}">${days.map((day) => `<option value="${day}" ${day === selected ? "selected" : ""}>${short(day)}</option>`).join("")}</select></label>`;
  const disabled = !items.length ? "disabled" : "";
  const lines = csv(items);
  return (
    heading("周报导出", versions()) +
    `<div class="filters">
    <div class="dates">${icon("CalendarDays")}<span>2026</span>${select("start", "起始日", s.start)}<span>→</span>${select("end", "结束日", s.end)}</div>
    <button class="control primary" data-do="csv" ${disabled}>${icon("ArrowDownToLine")}${s.sheet ? "收起 CSV" : "生成 CSV"}</button>
    </div>
    ${
      result.error
        ? `<div class="warning" role="alert">${icon("CircleAlert")}${result.error}</div>`
        : `
    <div class="hero">
      <div class="totals"><div><span>累计工时</span><strong>${result.hours}<small> h</small></strong></div><div><span>工作记录</span><strong>${items.length}<small> 条</small></strong></div>
      <span class="timezone">Asia/Shanghai</span></div>
      <div class="bars">${days
        .map((day) => {
          const h = total(items.filter((r) => r.day === day));
          return `<button data-do="day" data-val="${day}" aria-pressed="${day === s.day}" aria-label="${short(day)} · ${h} 小时" ${h ? "" : "disabled"}>
          <span class="stem" style="--height:${h * 11}%"><b>${h}</b></span>
          <span>${short(day)}</span></button>`;
        })
        .join("")}</div>
    </div>
    <div class="resultline ${s.version === 1 ? "bad" : ""}">${icon(s.version === 1 ? "CircleAlert" : "CircleCheck")}<span>${s.version === 1 ? "初版漏掉结束日 " + short(s.end) + " 的记录" : "已包含结束日 " + short(s.end) + " 的 2 条记录"}</span>${cmd("retest", "去复测", "ArrowUpRight", "link")}</div>
    ${
      s.sheet
        ? `<section class="panel csv"><div class="lead"><h2>CSV 预览 · ${items.length} 条</h2>${cmd("selectCsv", "选中全文", "Clipboard")}</div>
      <textarea readonly aria-label="CSV 结果">${esc(lines)}</textarea>
      ${typeof window !== "undefined" && window.self === window.top ? `<a class="control primary" href="data:text/csv;charset=utf-8,%EF%BB%BF${encodeURIComponent(lines)}" download="weekly-v${s.version}.csv">${icon("ArrowDownToLine")}下载 CSV</a>` : "<small>沙箱中可选中并复制全文</small>"}</section>`
        : ""
    }
    <div class="lead sub"><h2>${s.day ? short(s.day) : "每日"}明细 <small>${subset.length} 条</small></h2>${s.day ? cmd("day", "查看全部", "RotateCcw", "link") : "<small>点击柱形查看当天记录</small>"}</div>
    ${records(subset)}`
    }`
  );
}
function compare() {
  const image = resources.sprites[s.screen];
  return (
    heading(
      "移动端改版",
      pick(
        "screen",
        [
          [0, "项目列表"],
          [1, "导航抽屉"],
        ],
        s.screen,
      ),
    ) +
    `
    <div class="comparison panel">
    <div class="compare-controls"><button data-do="split" data-val="100">改前</button><input data-field="split" type="range" min="0" max="100" value="${s.split}" aria-label="改前区域占比"><button data-do="split" data-val="0">改后</button></div>
    <div class="phone" style="--split:${s.split}%">
      <img src="${image}" alt="改后"><img class="before" src="${image}" alt="改前"><i></i>
      <input data-field="split" type="range" min="0" max="100" value="${s.split}" aria-label="拖动分界线">
    </div></div>
    <div class="resultline">${icon("ScanLine")}${s.screen ? "查看抽屉底部增加的项目搜索框" : "查看顶部筛选旁新增的收藏入口"} · 390 × 844</div>`
  );
}
function perf() {
  const labels = { cover: "卡片", browse: "浏览", table: "表格", compact: "摘要" };
  const read = (version, layout) => resources.cold[[version, s.mode, s.size, layout].join("/")];
  const points = Object.entries(labels).map(([layout, name]) => ({
    name,
    layout,
    before: median(read("before", layout)),
    after: median(read("after", layout)),
  }));
  const limit = Math.max(...points.flatMap((p) => [p.before, p.after]));
  const group = (v) => median(points.flatMap((p) => read(v, p.layout)));
  const a = group("before"),
    b = group("after");
  const delta = (x, y) => (((x - y) / x) * 100).toFixed(1);
  return (
    heading(
      "首条可操作时间",
      pick(
        "mode",
        [
          ["pm", "独立 PM"],
          ["paseo", "Paseo 内嵌"],
        ],
        s.mode,
      ),
    ) +
    `
    <div class="lead sub"><span>冷开中位数 · 毫秒</span>${pick(
      "size",
      [
        ["small", "24 个项目"],
        ["large", "108 个项目"],
      ],
      s.size,
    )}</div>
    <div class="panel">
    <div class="impact"><strong>${a} ${icon("ArrowRight")} ${b} <small>ms</small></strong>${tag("下降 " + delta(a, b) + "%", "good")}</div>
    <div class="legend"><i></i>改前 <i></i>改后 <small>每版 20 个样本</small></div>
    ${points
      .map(
        ({
          name,
          layout,
          before,
          after,
        }) => `<button data-do="layout" data-val="${layout}" class="pair" aria-pressed="${s.layout === layout}">
      <span>${name}</span><div>${[before, after].map((n) => `<div><i style="width:${(100 * n) / limit}%"></i>${n}</div>`).join("")}</div></button>`,
      )
      .join("")}
    </div>
    <div class="lead sub"><h2>${labels[s.layout]}布局 · 原始样本</h2><small>单位 ms</small></div>
    <div class="samples">${["before", "after"]
      .map(
        (v, i) =>
          `<div><strong>${i ? "改后" : "改前"}</strong>${read(v, s.layout)
            .map((ms) => `<span>${ms}</span>`)
            .join("")}</div>`,
      )
      .join("")}</div>`
  );
}

function analysis() {
  const selected = (s.custom ?? rows).filter(
    (r) => s.period === "all" || r.day.slice(5, 7) === s.period,
  );
  const sum = total(selected);
  const categories = teams.map((t) => total(selected.filter((r) => r.team === t)));
  const steps = categories.map(
    (n, i) => (100 * categories.slice(0, i + 1).reduce((a, b) => a + b)) / (sum || 1),
  );
  const shown = s.team === "全部" ? selected : selected.filter((r) => r.team === s.team);
  const head = heading(
    "团队工时",
    pick(
      "period",
      [
        ["all", s.custom ? "全部" : "整周"],
        ["02", "2 月"],
        ["03", "3 月"],
      ],
      s.period,
    ),
  );
  if (!sum) return head + '<div class="panel empty">本月没有工时记录，请选择其他范围。</div>';
  return (
    head +
    `
    <div class="panel breakdown">
      <div class="ring" style="--first:${steps[0]}%;--second:${steps[1]}%"><div><small>${s.team}工时</small><strong>${total(shown)} h</strong></div></div>
      <div>${teams.map((team, i) => `<button class="teamrow" data-do="team" data-val="${team}" aria-pressed="${s.team === team}"><i class="c${i}"></i>${team}<b>${categories[i]} h</b><span>${((categories[i] * 100) / sum).toFixed(1)}%</span></button>`).join("")}</div>
    </div>
    <div class="lead sub"><h2>${s.team} · ${shown.length} 条明细</h2>${s.team !== "全部" ? cmd("team", "查看全部", "RotateCcw", "link", "全部") : "<small>选择岗位筛选明细</small>"}</div>${records(shown)}`
  );
}
const presets = [
  ["跨月", days[0], days[6]],
  ["倒置", days[6], days[0]],
  ["非法日期", "2026-02-29", days[6]],
  ["空结果", "2026-03-02", "2026-03-06"],
];
function api() {
  const result = s.response;
  return (
    heading("接口调试", tag("离线处理 · 无网络请求")) +
    `
    <div class="panel">
      <div class="route">${tag("GET", "good")} <code>/reports/weekly</code></div>
      <div class="inputs"><label>start<input data-field="apiStart" value="${esc(s.apiStart)}" maxlength="20"></label><label>end<input data-field="apiEnd" maxlength="20" value="${esc(s.apiEnd)}"></label></div>
      <div class="controls">${presets.map(([name], i) => cmd("preset", name, null, "compact", i)).join("")}${cmd("request", "运行请求", "Play", "primary")}</div>
    </div>
    <div class="lead sub"><h2>本地响应</h2>${result ? tag(result.status + " " + { 200: "OK", 400: "Bad Request", 422: "Unprocessable Content" }[result.status], result.status === 200 ? "good" : "bad") : ""}</div>
    <pre class="code">${result ? esc(JSON.stringify(result, null, 2)) : "运行后在这里查看响应"}</pre>`
  );
}
function tests() {
  const results = s.run;
  const check = results?.[s.check];
  const outcome = (code, n) => "HTTP " + code + (n === undefined ? "" : " · " + n + " 条");
  return (
    heading("边界复测", versions()) +
    `
    <div class="lead sub">
      <span class="outcome">${results ? `${tag(results.filter((t) => t.passed).length + " 通过", "good")} ${tag(results.filter((t) => !t.passed).length + " 失败", results.every((t) => t.passed) ? "" : "bad")}` : "5 项待测"}</span>
      ${cmd("run", results ? "重新运行" : "运行 5 项用例", "Play", "primary")}
    </div>
    <div class="checks">${cases
      .map(([name], i) => {
        const item = results?.[i];
        return `<button data-do="check" data-val="${i}" aria-pressed="${s.check === i}">
        <span class="mono">0${i + 1}</span> ${name}<div class="grow"></div>
        ${item ? tag(item.passed ? "通过" : "失败", item.passed ? "good" : "bad") : tag("未测")}${icon("ChevronRight")}</button>`;
      })
      .join("")}</div>
    <section class="panel inset"><h2>${cases[s.check][0]}</h2>
      ${detail("输入", cases[s.check][1] + " → " + cases[s.check][2])}
      ${detail("期望", outcome(cases[s.check][3], cases[s.check][4]))}
      ${detail("实际", check ? outcome(check.result.status, check.result.count) : "尚未执行")}
      ${check && !check.passed ? `<p class="warning">结束日未计入，少了 ${check.count - check.result.count} 条记录。</p>` : ""}
      <div class="controls">${cmd("visit", "返回周报", "ArrowLeft", "link", "weekly")}${check && !check.passed ? cmd("fix", "切到 v2 并复测", "Play", "primary") : ""}</div>
    </section>`
  );
}
const events = [
  ["09:04", "产品", "确认统计边界", "按上海日期计算，包含开始和结束当天。", "交给开发", ""],
  ["09:18", "开发", "交付初版", "交付跨月筛选与 CSV 生成页面。", "交给测试", 1],
  ["09:26", "测试", "复现漏日", "周报只包含 12 条记录，3 月 1 日的两条被遗漏。", "退回开发", 1],
  ["09:42", "开发", "修复结束日", "从小于结束日改为小于等于结束日。", "交给测试", 2],
  ["09:49", "测试", "独立复核", "跨月范围应有 14 条。同日范围还需要单独验证。", "等待人工判断", 2],
];
function agents() {
  const [time, role, title, description, next, version] = events[s.step];
  return (
    heading("跨月周报交接", tag("演练 · " + (s.step + 1) + " / " + events.length)) +
    `
    <div class="path">${events
      .map(
        (
          [at, owner, name],
          i,
        ) => `<button class="hop" data-do="step" data-val="${i}" aria-pressed="${s.step === i}">
      <span>${at}</span><i>${i + 1}</i><b>${owner}</b><span>${name}</span></button>`,
      )
      .join("")}</div>
    <section class="panel inset"><div class="lead"><small>${time} · ${role}</small>${tag(next, s.step === 2 ? "bad" : "")}</div>
      <h2>${title}</h2><p>${description}</p>
      ${version ? cmd("eventTest", "查看 v" + version + " 用例", "ListChecks", "link", version) : ""}
    </section>
    <div class="lead sub">${s.step ? cmd("step", "上一步", "ArrowLeft", "", s.step - 1) : "<span></span>"}${s.step === events.length - 1 ? cmd("step", "重新回放", "RotateCcw", "", 0) : cmd("step", "下一步", "ArrowRight", "primary", s.step + 1)}</div>`
  );
}
const graph = [
  [
    "Paseo 容器",
    "AppWindow",
    "pm-container/index.web.tsx",
    "嵌入 PM 页面并管理标签与展示空间。",
    [1],
  ],
  [
    "统一工作台",
    "PanelsTopLeft",
    "workbench/UnifiedWorkbench.tsx",
    "根据阅读位置切换场景、交付目录和版本阅读器。",
    [2, 3],
  ],
  ["产品场景", "BookOpen", "workbench/Scenarios.tsx", "把故事的明确引用定位到任务和发布版本。", []],
  [
    "成果阅读器",
    "Layers",
    "delivery/ResultReader.tsx",
    "核对版本和可读材料，再由 ResultArticle 选择首屏。",
    [4, 5],
  ],
  [
    "发布内容",
    "FileText",
    "service/TaskDisplays.tsx",
    "解析卡片、静态 HTML、黑板与 Markdown 正文。",
    [],
  ],
  [
    "离线应用",
    "ShieldCheck",
    "delivery/OfflineApp.tsx",
    "验证摘要，获准后在隔离框中执行，停止时重置。",
    [],
  ],
];
function architecture() {
  const item = graph[s.node];
  const upstream = graph.filter((node) => node[4].includes(s.node));
  return (
    heading("工作台调用关系") +
    `<section class="graph panel">
    ${graph.map(([name, symbol], i) => `<button data-do="node" data-val="${i}" aria-pressed="${s.node === i}" class="node n${i} ${item[4].includes(i) || upstream.includes(graph[i]) ? "neighbor" : ""}">${icon(symbol)}${name}</button>`).join("")}
    </section>
    <section class="panel inset"><h2>${item[0]}</h2><p>${item[3]}</p><code>${item[2]}</code>
    ${detail("来自", upstream.map((x) => x[0]).join("、") || "入口")}
    ${detail("指向", item[4].map((i) => graph[i][0]).join("、") || "当前图的末端")}</section>`
  );
}
const views = { weekly, compare, perf, data: analysis, api, tests, agents, graph: architecture };
function supplement(recipe) {
  const proof = s.tab === "proof";
  const own = recipe.id === "data" && s.custom;
  const source = own ? "本地输入" : recipe.source;
  const evidence = own ? "按本次在生成器中填写的记录汇总。关闭或停止后清除。" : recipe.proof;
  return (
    heading(recipe.name + " · " + (proof ? "依据" : "说明")) +
    `<section class="panel supplement">
    <h2>${icon(recipe.icon)}${proof ? source : recipe.action}</h2>
    <p>${proof ? evidence : recipe.note}</p>
    ${proof ? recipe.needs.map((name) => detail("输入", name)).join("") : ""}
    ${proof && recipe.id === "perf" ? "<code>docs/qa-evidence/p1-daily/performance/{before,after}/samples.json</code>" : ""}
    ${proof && recipe.id === "compare" ? `<code>docs/qa-evidence/p1-daily/${s.screen ? "navigation" : "projects"}-390.webp</code>` : ""}
    <div class="controls">${cmd("tab", "返回体验", "ArrowLeft", "", "use")}${cmd("generate", "查看生成规则", "Sparkles", "link")}</div></section>`
  );
}

function propose() {
  return recommend({
    text: s.prompt,
    type: s.type,
    inputs: materials.map((name) => ({
      name,
      revision: s.stale ? "demo-1" : revision,
      available: !s.without.includes(name),
    })),
  });
}
function parseData() {
  if (!s.inputRows.trim()) return { items: null };
  const items = [];
  for (const line of s.inputRows.trim().split(/\r?\n/)) {
    const parts = line.split(/[,，]/).map((v) => v.trim());
    const [date, team, amount] = parts;
    const day = "2026-" + date;
    if (
      parts.length !== 3 ||
      !days.includes(day) ||
      !teams.includes(team) ||
      !/^([1-9]|1[0-9]|2[0-4])$/.test(amount)
    ) {
      return { error: "第 " + (items.length + 1) + " 行格式不符。示例为 02-28,研发,6" };
    }
    items.push({ day, team, hours: Number(amount), title: "输入记录 " + (items.length + 1) });
  }
  return { items };
}
function suggestion() {
  const { recipe, reason, choices, ready, missing, conflict } = propose();
  if (!recipe)
    return `<div class="warning">${reason}</div><div class="controls">${choices.map((r) => cmd("choose", r.type, r.icon, "", r.id)).join("")}</div>`;
  const reporting = recipe.id === "data";
  const error = reporting && parseData().error;
  return `<div class="suggested">
    <div class="lead"><h2>${icon(recipe.icon)}${recipe.name} · ${recipe.action}</h2>${tag(ready ? "可生成" : "待补充", ready ? "good" : "bad")}</div>
    <p>${esc(reason)}，使用「${recipe.type}」模板。${conflict ? "指定类型与文字提示不一致，请核对主操作。" : ""}</p>
    ${
      reporting
        ? `<label class="dataset">可替换工时明细 · 留空使用演练数据<textarea maxlength="1600" data-field="inputRows" rows="3" placeholder="02-28,研发,6&#10;03-01,测试,3">${esc(s.inputRows)}</textarea></label>
    <small>每行填月日、岗位（研发、设计或测试）、整数工时（1–24）。限 02-23 至 03-01。</small>
    <div id="inputError" role="alert">${error || ""}</div>`
        : ""
    }
    <div class="materials">${recipe.needs.map((name) => `<label><input type="checkbox" data-material="${name}" ${s.without.includes(name) ? "" : "checked"}>${name}</label>`).join("")}</div>
    <label class="stale"><input type="checkbox" data-field="stale" ${s.stale ? "checked" : ""}>演练材料属于旧修订</label>
    ${!ready ? `<p class="warning" role="alert">${s.stale ? "修订不符，不能沿用旧版。" : ""}请补充本版的${missing.join("、")}。</p>` : ""}
    <button class="control primary" data-do="apply" ${ready && !error ? "" : "disabled"}>${icon("WandSparkles")}生成并体验</button>
  </div>`;
}
function generator() {
  return (
    heading("从任务生成展示", tag("本地规则演示")) +
    `
  <div class="panel create">
    <label>任务描述<textarea data-field="prompt" maxlength="180" rows="2" placeholder="输入要验证的动作">${esc(s.prompt)}</textarea></label>
    <div class="presets">${recipes.map((r) => cmd("example", r.type, null, "compact", r.id)).join("")}</div>
    <label>指定类型<select data-field="type"><option value="">自动判断</option>${recipes.map((r) => `<option value="${r.id}" ${s.type === r.id ? "selected" : ""}>${r.type}</option>`).join("")}</select></label>
    <div id="suggestion" aria-live="polite">${suggestion()}</div>
  </div>
  <p class="foot">模板使用本包内的演示材料。修改文字可测试选型，未连接模型、实际仓库或发布服务。</p>`
  );
}
export function render(data) {
  resources = data;
  return shell();
}
function visit(id) {
  s.id = id;
  s.tab = "use";
  s.drawer = false;
}
function switchVersion(v) {
  if (s.version === v) return;
  s.version = v;
  s.run = null;
  s.check = 0;
  s.day = "";
  s.sheet = false;
}
const actions = {
  menu: () => (s.drawer = !s.drawer),
  visit,
  tab: (v) => (s.tab = v),
  day: (v) => (s.day = v === s.day ? "" : v),
  version: (v) => switchVersion(+v),
  csv: () => (s.sheet = !s.sheet),
  retest: () => visit("tests"),
  screen: (v) => {
    s.screen = +v;
    s.split = 50;
  },
  split: (v) => (s.split = +v),
  mode: (v) => (s.mode = v),
  size: (v) => (s.size = v),
  layout: (v) => (s.layout = v),
  period: (v) => (s.period = v),
  team: (v) => (s.team = s.team === v ? "全部" : v),
  preset: (v) => {
    [, s.apiStart, s.apiEnd] = presets[+v];
    s.response = null;
  },
  request: () => (s.response = query(s.apiStart, s.apiEnd)),
  run: () => {
    s.run = runTests(s.version);
    s.check = Math.max(
      0,
      s.run.findIndex((t) => !t.passed),
    );
  },
  check: (v) => (s.check = +v),
  fix: () => {
    switchVersion(2);
    actions.run();
  },
  step: (v) => (s.step = +v),
  eventTest: (v) => {
    switchVersion(+v);
    visit("tests");
  },
  node: (v) => (s.node = +v),
  generate: () => {
    s.prompt = byId(s.id).example;
    s.tab = "generate";
    s.type = "";
    s.stale = false;
    s.without = [];
  },
  choose: (v) => (s.type = v),
  close: () => (s.tab = "use"),
  clearDraft: () => (s.draft = null),
  example: (v) => {
    s.type = "";
    s.prompt = byId(v).example;
    s.without = [];
    s.stale = false;
  },
  apply: () => {
    const proposal = propose();
    if (!proposal.ready) return;
    if (proposal.recipe.id === "data") {
      const input = parseData();
      if (input.error) return;
      s.custom = input.items;
      s.team = "全部";
      s.period = "all";
    }
    s.draft = { id: proposal.recipe.id, text: s.prompt || proposal.recipe.type };
    visit(s.draft.id);
  },
};
export function start(data) {
  resources = data;
  const host = document.getElementById("bench");
  document.getElementById("static").remove();
  host.inert = false;
  function draw(focus, top = false) {
    host.innerHTML = shell();
    if (top) window.scrollTo(0, 0);
    if (focus) host.querySelector(focus)?.focus({ preventScroll: true });
  }
  draw();
  host.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-do]");
    if (!button) return;
    const { do: key, val: value } = button.dataset;
    if (key === "selectCsv") {
      host.querySelector(".csv textarea").select();
      return;
    }
    actions[key](value);
    const nav = ["visit", "apply", "generate", "close", "eventTest", "retest", "tab"].includes(key);
    const menuTarget = s.drawer ? "aside button" : "header button";
    const selector =
      key === "menu"
        ? menuTarget
        : `[data-do="${key}"]${value === undefined ? "" : '[data-val="' + value + '"]'}`;
    draw(nav ? '[data-do="tab"][aria-pressed=true], [data-field="prompt"]' : selector, nav);
    if (key === "csv" && s.sheet) host.querySelector(".csv").scrollIntoView({ block: "nearest" });
    if (key === "request") host.querySelector(".code").scrollIntoView({ block: "nearest" });
  });
  host.addEventListener("input", (event) => {
    const input = event.target;
    const field = input.dataset.field;
    if (field === "split") {
      s.split = +input.value;
      host.querySelector(".phone").style.setProperty("--split", s.split + "%");
      for (const slider of host.querySelectorAll("[data-field=split]")) slider.value = input.value;
    } else if (field === "inputRows") {
      s.inputRows = input.value;
      const error = parseData().error;
      host.querySelector("#inputError").textContent = error || "";
      host.querySelector("[data-do=apply]").disabled = !!error || !propose().ready;
    } else if (field === "prompt") {
      s.prompt = input.value;
      host.querySelector("#suggestion").innerHTML = suggestion();
    } else if (field === "apiStart" || field === "apiEnd") {
      s[field] = input.value;
      if (s.response) {
        s.response = null;
        host.querySelector("pre").textContent = "参数已改变，请重新运行";
        host.querySelector(".sub .tag")?.remove();
      }
    }
  });
  host.addEventListener("change", (event) => {
    const input = event.target;
    const { field, material } = input.dataset;
    if (material) {
      s.without = input.checked
        ? s.without.filter((n) => n !== material)
        : [...s.without, material];
      draw('[data-material="' + material + '"]');
    } else if (["stale", "type", "start", "end"].includes(field)) {
      s[field] = field === "stale" ? input.checked : input.value;
      if (field === "start" || field === "end") {
        s.day = "";
        s.sheet = false;
      }
      draw('[data-field="' + field + '"]');
    }
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && s.drawer) {
      s.drawer = false;
      draw("header button");
    }
  });
}
