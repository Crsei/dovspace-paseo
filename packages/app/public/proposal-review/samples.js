/* Only the two local examples below can render interactive content. */
window.reviewSamples = (() => {
  const paths = {
    board: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
    split: "M3 4h18v16H3zM12 4v16",
    chevron: "M6 9l6 6 6-6",
    prev: "M15 5l-7 7 7 7",
    next: "M9 5l7 7-7 7",
    right: "M3 12h17m-6-6 6 6-6 6",
    check: "M4 12l5 5L20 6",
    close: "m6 6 12 12M6 18 18 6",
    add: "M5 12h14M12 5v14",
    minus: "M5 12h14",
    fit: "M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5M8 8h8v8H8z",
    expand: "M14 4h6v6m0-6-7 7M10 20H4v-6m0 6 7-7",
    stage: "M3 4h18v13H3zM8 21h8m-4-4v4",
    note: "M7 4h10a4 4 0 0 1 4 4v7a4 4 0 0 1-4 4H9l-5 3v-4a4 4 0 0 1-1-3V8a4 4 0 0 1 4-4ZM8 10h8m-8 4h5",
    skip: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM8 12h8",
    history: "M3 5v5h5M3 10a9 9 0 1 1 1 7M12 7v5l3 2",
    reset: "M3 5v5h5M3 10a9 9 0 1 1 1 7",
    info: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 5 2.3c-1 .8-2 1-2 2.7m0 3h.01",
    copy: "M8 8h13v13H8zM16 5V3H3v13h2",
    list: "M9 3h6v4H9zM8 5H5v16h14V5h-3M9 12h6m-6 4h4",
    download: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
    lock: "M6 10V8a6 6 0 1 1 12 0v2m-14 0h16v11H4zM12 14v3",
    pin: "M5 10a7 7 0 1 1 14 0q0 5-7 12-7-7-7-12Zm5 0a2 2 0 1 0 4 0 2 2 0 0 0-4 0Z",
    sparkle: "m12 2 2.8 7.2L22 12l-7.2 2.8L12 22l-2.8-7.2L2 12l7.2-2.8L12 2Z",
    search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6",
    folder: "M3 5h7l2 2h9v13H3z",
    pen: "M3 21 5 5l8-2 8 8-2 8-16 2Zm0 0 8-8m-1-2a2 2 0 1 0 4 0 2 2 0 1 0-4 0ZM7 5l12 12",
    phone: "M7 3h10a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm4 15h2",
    box: "M3 7l9-5 9 5v10l-9 5-9-5V7Zm0 0 9 5 9-5m-9 5v10M8 4l9 5",
    flag: "M5 22V4q4-3 8 0t7 0v10q-3 3-7 0t-8 0",
    star: "m12 2 3.1 6.4 7.1 1-5.1 5 .9 7.1-6-3.4-6 3.4.9-7.1-5.1-5 7.1-1Z",
    layers: "m12 2 10 5-10 5L2 7ZM2 12l10 5 10-5M2 17l10 5 10-5",
    calendar: "M4 5h16v16H4ZM8 3v4m8-4v4M4 10h16M8 14h1m3 0h1m3 0h.01M8 17h1",
    save: "M4 3h12l5 5v13H4zM8 3v6h8V3M8 21v-8h9v8",
    hand: "M7 12V5a1.5 1.5 0 0 1 3 0v6-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v6-4a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-13 4l-4-6a2 2 0 0 1 3-1l2 2Z",
    more: "M5 12h.1m6.9 0h.1m6.9 0h.1",
  };
  const icon = (name, size = 16) =>
    `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
  const escape = (value) =>
    String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  const examples = {
    sidebar: {
      title: "项目侧栏",
      icon: "split",
      revision: "sidebar-1",
      instruction: "输入项目名称或点选项目。三个区域会同步展示同一次操作。",
      groups: [
        {
          name: "搜索入口",
          options: ["简洁搜索", "快捷键提示"],
          tips: ["只保留搜索框，减少视觉干扰。", "常驻键盘提示，方便反复查找。"],
        },
        {
          name: "选中状态",
          options: ["细线标记", "整行高亮"],
          tips: ["用左侧竖线标记当前项目。", "用浅色背景标记整行，便于扫读。"],
        },
        {
          name: "侧栏底部",
          options: ["紧凑工具栏", "山景插画"],
          tips: ["节省纵向空间，保留更多项目。", "用插画划分项目区和个人收藏。"],
        },
      ],
      initial: { query: "", project: 0, stars: [1] },
      checks:
        "搜索「移动」后只显示移动端开发。清空后恢复所有项目。切换项目后，收藏状态按项目分别保留。",
    },
    weekly: {
      title: "跨月周报",
      icon: "calendar",
      revision: "weekly-1",
      instruction: "各方案共用上海日期。选「只查结束日」，核对页面和 CSV 的行数。",
      groups: [
        {
          name: "日期筛选",
          options: ["自定日期", "常用范围"],
          tips: ["可在三天样本内自由选择起止日。", "一键复现跨月和结束日两种情况。"],
        },
        {
          name: "导出范围",
          options: ["不含结束日", "含结束日"],
          tips: ["保留旧逻辑，用来复现漏日。", "日期区间两端都计入 CSV。"],
        },
        {
          name: "结果预览",
          options: ["工时列表", "逐日对照"],
          tips: ["按日期阅读工作项与工时。", "对照每一天在 CSV 中是否存在。"],
        },
      ],
      initial: { start: "2024-02-29", end: "2024-03-01" },
      checks: "跨月应导出 2 行，单查 3 月 1 日应导出 1 行，均不得含 3 月 2 日。全部样本为 3 行。",
    },
  };
  const projects = [
    ["pen", "产品设计", 12],
    ["phone", "移动端开发", 8],
    ["box", "组件库", 24],
    ["flag", "品牌设计", 5],
  ];
  const days = [
    ["2024-02-29", "设计评审", 4],
    ["2024-03-01", "跨月验证", 6],
    ["2024-03-02", "下周计划", 2],
  ];
  const presets = [
    [0, 1, "跨月两天"],
    [1, 1, "只查结束日"],
    [0, 2, "全部"],
  ];
  function report(data, inclusive) {
    const { start, end } = data;
    const valid = start && end && start <= end && start >= days[0][0] && end <= days[2][0];
    const rows = days.filter(([day]) => valid && day >= start && day <= end);
    const csv = rows.filter(([day]) => inclusive || day < end);
    return { valid, rows, csv };
  }
  function describe(scene, data) {
    if (scene === "sidebar")
      return `当前项目为${projects[data.project][1]}，${data.query ? "搜索「" + data.query + "」" : "显示所有项目"}，收藏 ${data.stars.length} 项`;
    return `上海日期 ${data.start || "未选"} 至 ${data.end || "未选"}`;
  }
  function sidebar(group, variant, data, compact) {
    if (group === 0)
      return `<label class="searchbox">${icon("search")}<input type="search" maxlength="32" data-field="query" value="${escape(data.query)}" placeholder="搜索项目" aria-label="搜索项目" />${variant ? "<kbd>Ctrl K</kbd>" : ""}</label>`;
    if (group === 1) {
      const matches = projects
        .map(([symbol, name, count], index) => {
          if (!name.includes(data.query.trim())) return "";
          const active = data.project === index;
          return `<button data-action="project" data-value="${index}" class="project row-${variant}" aria-pressed="${active}"><i class="project-icon pi-${index}">${icon(symbol, 14)}</i>${name}<small>${count}</small></button>`;
        })
        .filter(Boolean);
      if (compact && matches.length === 4) matches.splice(data.project === 3 ? 0 : 3, 1);
      return matches.join("") || '<p class="no-match">没有匹配的项目</p>';
    }
    const starred = data.stars.includes(data.project);
    return `<button class="favorite" data-action="star" aria-pressed="${starred}">${icon("star", 17)}${starred ? "已收藏当前项目" : "收藏当前项目"}<small>${data.stars.length}</small></button>
      ${variant ? '<svg class="mountains" viewBox="0 0 360 123" preserveAspectRatio="none" aria-hidden="true"><use href="#horizon"/></svg>' : ""}`;
  }
  function weekly(group, variant, data, compact, config) {
    if (group === 0) {
      if (!variant)
        return `<div class="dates">${["start", "end"].map((id, i) => `<input aria-label="${i ? "结束日期" : "开始日期"}" type="date" min="2024-02-29" max="2024-03-02" data-field="${id}" value="${escape(data[id])}"/>`).join("<span>至</span>")}</div>`;
      return `<div class="ranges">${presets.map(([start, end, title], i) => `<button data-action="range" data-value="${i}" aria-pressed="${data.start === days[start][0] && data.end === days[end][0]}">${title}</button>`).join("")}</div>`;
    }
    const { rows, csv, valid } = report(data, group === 1 ? variant : config[1]);
    if (!valid) return '<p class="warn">请在样本内选择有效的日期区间</p>';
    if (group === 1) {
      const gap = rows.length - csv.length;
      return `<div class="export-row"><strong>CSV · ${csv.length} 行</strong><button data-action="csv" data-value="${variant}">${icon("download", 14)} 导出 CSV</button></div><div class="result ${gap ? "warn" : "ok"}">${gap ? "漏掉 " + data.end.slice(5) + " · 缺 1 行" : "与页面 " + rows.length + " 行一致"}</div>`;
    }
    return rows
      .map((row) => {
        const match = csv.includes(row)
          ? '<em class="ok">已导出</em>'
          : '<em class="warn">缺失</em>';
        return `<div class="day"><span>${row[0].slice(5)}</span><b>${row[1]}</b>${variant ? match : "<span>" + row[2] + " 小时</span>"}</div>`;
      })
      .join("");
  }
  function part(scene, g, v, data, compact, config) {
    const content =
      scene === "sidebar" ? sidebar(g, v, data, compact) : weekly(g, v, data, compact, config);
    return `<div class="part p${g} v${v} ${scene}" data-part="${g}">${content}</div>`;
  }
  function panel(scene, config, data) {
    const order = scene === "sidebar" ? [0, 1, 2] : [0, 2, 1];
    const labels = scene === "sidebar" ? ["", "我的项目", ""] : ["上海日期", "", "页面记录"];
    return `<div class="app-panel ${scene}"><div class="organization">${scene === "sidebar" ? '<span class="product-icon">' + icon("layers", 17) + "</span>远山设计社" : '<span class="product-icon">' + icon("calendar", 17) + "</span>研发周报"}</div>${order.map((g) => (labels[g] ? `<div class="section-label">${labels[g]}</div>` : "") + part(scene, g, config[g], data, false, config)).join("")}</div>`;
  }
  function range(i) {
    const [start, end] = presets[i];
    return { start: days[start][0], end: days[end][0] };
  }
  function summary(scene, input, selected) {
    if (scene === "sidebar") {
      const matches = projects.filter((p) => p[1].includes(input.query.trim()));
      if (input.query)
        return matches.length
          ? "匹配项目　" + matches.map((p) => p[1]).join(" · ")
          : "没有匹配的项目";
      return describe(scene, input);
    }
    const { valid, rows, csv } = report(input, selected[1]);
    if (!valid) return "请选择有效日期";
    return `${input.start.slice(5)} 至 ${input.end.slice(5)}　页面 ${rows.length} 行 · 组合 CSV ${csv.length} 行`;
  }
  return { icon, escape, examples, panel, part, range, report, describe, summary };
})();
