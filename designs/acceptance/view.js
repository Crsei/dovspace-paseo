(() => {
  const root = document.getElementById("da-review");
  const db = JSON.parse(root.querySelector("#da-model").textContent);
  const { list, sections, pilot, history: prior, context: ctx } = db;
  const first = pilot.runs[2],
    fixed = pilot.runs[4];
  const duration = (a, b) =>
    ((Date.parse(b.finishedAt) - Date.parse(a.startedAt)) / 1000).toFixed(3);
  const span = duration(pilot.runs[0], pilot.runs.at(-1));
  const main = list.filter((i) => i.current);
  const previous = main.filter((i) => i.old.state === "通过").length;
  const passed = main.filter((i) => i.current.state === "通过").length;
  const partial = main.filter((i) => i.current.state === "部分验证").length;
  const blocked = main.filter((i) => i.current.state === "受阻").length;
  const fresh = list.filter((i) => !i.current);
  const phases = Object.keys(sections);
  const byId = Object.fromEntries(list.map((i) => [i.id, i]));
  const codeOf = (r) => r.id.split(".")[0];
  const changeSet = main.filter((i) => i.current.state !== i.old.state);
  const gaps = main.filter((i) => i.current.state !== "通过");
  const top = ["R12.6", "R2.4", "R10.5", "R11.4", "R13.2", "R11.2"];
  const changes = top
    .map((key) => byId[key])
    .filter((i) => changeSet.includes(i))
    .concat(changeSet.filter((i) => !top.includes(i.id)));
  const counts = {
    change: changes,
    open: gaps,
    missing: fresh,
    main,
    ...Object.fromEntries(phases.map((key) => [key, list.filter((i) => codeOf(i) === key)])),
  };
  for (const [key, kind] of Object.entries({
    good: "通过",
    part: "部分验证",
    block: "受阻",
    bad: "失败",
  })) {
    counts[key] = main.filter((i) => i.current.state === kind);
    if (!counts[key].length) delete counts[key];
  }
  counts.recovered = main.filter((i) => i.old.state === "失败" && i.current.state === "通过");
  const perPage = 6;
  const dimensions = [
    "用户目标",
    "体验步骤",
    "正确结果",
    "失败反例",
    "原始证据",
    "修复复验",
    "版本历史",
    "资源成本",
  ];
  const icons = [
    "Box",
    "Monitor",
    "SquareCheckBig",
    "Bug",
    "FileSearch",
    "RotateCcw",
    "History",
    "Clock3",
  ];
  const scopeNames = {
    project: "项目总览",
    task: "单项任务",
    work: "工作台成果",
    checks: "上轮验证",
  };
  const scopeIcons = {
    project: "Layers3",
    task: "ClipboardCheck",
    work: "PanelsTopLeft",
    checks: "ReceiptText",
  };
  const versions = [first.initial.slice(0, 8), fixed.initial.slice(0, 8)];
  const choiceTitles = ["两天都显示", "导出与页面一致", "排除次日数据", "清空后恢复"];
  const esc = (v) =>
    String(v)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  const icon = (name) =>
    `<svg class="da-icon" aria-hidden="true"><use href="#da-icon-${name}"></use></svg>`;
  const tone = (s) =>
    ({
      通过: "pass",
      已核对: "pass",
      已恢复: "pass",
      满足: "pass",
      有记录: "pass",
      有复验依据: "pass",
      材料不全: "warn",
      首版冲突: "fail",
      待核对: "warn",
      已验证: "pass",
      已整理: "notice",
      已观察: "notice",
      失败: "fail",
      未通过: "fail",
      有线索: "notice",
      未找到: "warn",
      冲突: "fail",
      受阻: "stop",
      部分验证: "warn",
      部分: "warn",
      未计量: "warn",
      缺少: "warn",
      待复核: "warn",
    })[s] || "idle";
  const statusIcon = (s) =>
    ({
      notice: "FileSearch",
      pass: "CircleCheck",
      fail: "CircleX",
      warn: "CircleDot",
      stop: "CircleMinus",
      idle: "CircleDashed",
    })[tone(s)];
  const status = (s) =>
    `<span class="da-status da-${tone(s)}">${icon(statusIcon(s))}${esc(s)}</span>`;
  const btn = (key, value, html, cls = "", picked, label) =>
    `<button type="button" class="${cls}" data-act="${key}" data-key="${esc(value)}"${picked === undefined ? "" : ' aria-pressed="' + picked + '"'}${label ? ' aria-label="' + esc(label) + '"' : ""}>${html}</button>`;
  const pickWithDraft = (field, value, options, label) =>
    `<div class="da-pickset">${picker(field, value, options, label)}${btn("view", "paste", icon("ClipboardCheck") + "粘贴核对", "da-action")}</div>`;
  const picker = (key, value, options, label) =>
    `<label class="da-select"><select aria-label="${esc(label)}" data-field="${key}">${options.map(([id, s]) => `<option value="${esc(id)}" ${String(id) === String(value) ? "selected" : ""}>${esc(s)}</option>`).join("")}</select>${icon("ChevronDown")}</label>`;
  const range = (field, current, options, label) =>
    `<div class="da-range" role="group" aria-label="${label}">${options.map(([id, text]) => btn(field, id, text, "", String(id) === String(current))).join("")}</div>`;
  const title = (text, meta, extra = "") =>
    `<div class="da-title"><div><h2>${esc(text)}</h2><div class="da-sub">${esc(meta)}</div></div>${extra}</div>`;
  const dataLine = (label, html) =>
    `<div class="da-dl"><span>${esc(label)}</span><div>${html}</div></div>`;
  const raw = (label, value, expand = false) =>
    `<details class="da-raw" ${expand ? "open" : ""}><summary>${icon("FileCode2")}${esc(label)}${icon("ChevronDown")}</summary><pre>${esc(typeof value === "string" ? value : JSON.stringify(value, null, 2))}</pre></details>`;
  const frame = (summary, menu, mainView, label) =>
    summary +
    `<div class="da-frame"><div class="da-menu" role="region" aria-label="${label}">${menu}</div><article class="da-detail" aria-label="核对详情">${mainView}</article></div>`;
  const labelBar = (id, name, state) =>
    `<div class="da-detail-top"><div class="da-id">${esc(id)}</div>${status(state)}</div><h3>${esc(name)}</h3>`;
  const smallTitle = (name, tail = "") =>
    `<div class="da-minor"><strong>${esc(name)}</strong>${tail}</div>`;
  const tag = (name) => `<span class="da-tag">${esc(name)}</span>`;
  const trail = (text, follow = "") =>
    `<div class="da-trail">${icon("GitBranch")}<div><strong>影响范围</strong><p>${esc(text)}</p>${follow}</div></div>`;
  const grid = (rows) =>
    `<div class="da-matrix">${rows.map(([s, value], i) => `<div> <span class="da-dimension">${icon(icons[i])}${dimensions[i]}</span>${status(s)}<span class="da-value">${esc(value)}</span></div>`).join("")}</div>`;
  const diff = (before, after) =>
    `<div class="da-pair">${[before, after].map(([label, state, text]) => `<section><div class="da-sub">${esc(label)} ${status(state)}</div><p>${esc(text)}</p></section>`).join("")}</div>`;
  const subnav = (current, items) =>
    `<div class="da-subnav" role="group" aria-label="查看维度">${items.map(([id, label]) => btn("view", id, label, "", id === current)).join("")}</div>`;
  const compact = (key, current, options, label) =>
    '<div class="da-compact">' + picker(key, current, options, label) + "</div>";
  const action = (key, id, text, ico = "ArrowUpRight") =>
    btn(key, id, esc(text) + icon(ico), "da-action");
  const more = (body) => `<div class="da-actions">${body}</div>`;
  const readLine = (file, source) =>
    dataLine("记录位置", `<code>${esc(file)}</code> ${esc(source || "")}`);
  const localFiles =
    Boolean(root.closest("[data-dovspace-library]")) && location.protocol === "file:";
  const sourceLink = (url, label) =>
    localFiles
      ? `<a class="da-origin-link" target="_blank" rel="noopener noreferrer" href="${url}">${esc(label)} ${icon("ArrowUpRight")}</a>`
      : "";
  const projectSources = {
    "R2.4": [["R2.4-menu-back", "返回工作区"]],
    "R10.5": [["R10.5-no-tick", "暂停期间零触发"]],
    "R12.6": [
      ["R12.6-control-before", "完成前"],
      ["R12.6-control-after", "仅标记完成"],
      ["R12.6-control-edited", "修改标准后"],
    ],
    "R13.2": [
      ["R13.2-unread", "未读提醒"],
      ["R13.2-seen", "标为已阅后"],
    ],
  };
  function openSources(id) {
    const links = projectSources[id] || [];
    return links
      .map(([file, label]) =>
        sourceLink("../usage-mainline/retest/" + file + ".png", "浏览器实拍 · " + label),
      )
      .join("");
  }
  const modelReceipt = () => raw("核查回执 · receipt.json", pilot);
  const checks = lastRound();
  const defaults = {
    scope: "project",
    filter: "change",
    feature: "R12.6",
    task: "pilot",
    criterion: 1,
    work: "pilot",
    period: "both",
    selection: "weekly",
    useTask: true,
    useRun: true,
    view: "result",
  };
  const state = { ...defaults };
  const returnStack = [];
  const rootView = root.querySelector(".da-content");
  const nav = root.querySelector(".da-nav");
  const source = root.querySelector("#da-origin");
  const notice = root.querySelector(".da-announce");
  const menuEntry = (field, key, label, line, selected, side = "") =>
    btn(
      field,
      key,
      `<span class="da-row-copy"><strong>${esc(label)}</strong><span>${line}</span></span>${side}${icon("ChevronRight")}`,
      "da-entry",
      selected,
    );
  const statusPair = (i) => {
    if (!i.current) return tag(i.branch ? "分支" : "新增主线");
    if (i.current.state === i.old.state) return status(i.current.state);
    return `<span class="da-switch">${status(i.old.state)}${icon("ArrowRight")}${status(i.current.state)}</span>`;
  };
  const focusTitle = {
    "R12.6": "完成任务后保留原签核",
    "R10.5": "保存暂停计划不触发执行",
    "R2.4": "从 Agent Chat 返回 PM",
    "R7.3": "验证 GitHub 只读连接",
    "R7.5": "核对远端 PR 状态",
    "R10.1": "创建 PR 检查规则",
    "R10.2": "试跑已验证的规则",
    "R11.4": "发布工作台展示",
    "R11.5": "复现首版导出漏日",
    "R12.1": "在原工作卡上安排返工",
    "R3.7": "从 PM 页面发起对话",
  };
  const functionName = (i) => focusTitle[i.id] || i.name;
  const groups = {
    R1: [
      "新成员能进入正确的工作区，退出后不再看到私人内容。",
      "登录和成员授权决定后续项目、附件和会话的可见范围。",
      ["R4.6", "R13.7"],
    ],
    R2: [
      "开发者能从项目进入正确的 Agent 会话并继续工作。",
      "主机、会话和页面入口发生变化时，需要复查原工作区和对话的归属。",
      ["R3.4", "R9.3"],
    ],
    R3: [
      "切换、重连或中止对话后，用户能分清已执行的内容和草稿。",
      "恢复出错可能重复执行指令，或把草稿送入另一段对话。",
      ["R2.4", "R9.5"],
    ],
    R4: [
      "把人、执行位置和共享资料限定在授权项目。",
      "项目归属和访问范围会影响任务分派、知识引用与执行目录。",
      ["R5.2", "R9.3"],
    ],
    R5: [
      "让一项需求变成可分配、可复核的任务。",
      "范围和依赖会改变后续执行顺序。跨视图操作后还要查回原任务。",
      ["R6.4", "R9.2"],
    ],
    R6: [
      "协作者依据最新的要求和讨论继续开发。",
      "要求变化可能使会话简报、历史测试和原验收失效。",
      ["R9.3", "R12.5"],
    ],
    R7: [
      "从任务查明代码改动、远端检查和评审是否对应同一提交。",
      "连接范围变动会影响 PR 读取和依赖该连接的规则。",
      ["R7.5", "R10.1"],
    ],
    R8: [
      "不同助手能在约定范围内分工，并保持各自上下文。",
      "成员、模型和角色变化会影响派工与独立核查。",
      ["R9.2", "R12.1"],
    ],
    R9: [
      "把讨论交给正确的执行者，让答复回到原工作。",
      "身份或工作卡绑定变化会影响后续派工、提醒和复验。",
      ["R11.4", "R12.1"],
    ],
    R10: [
      "规则只在授权的时点和范围内执行一次。",
      "触发、暂停和恢复的变化可能造成重复派工、写入和费用。",
      ["R9.5", "R13.6"],
    ],
    R11: [
      "验收人能试用实际成果并指出哪一项不符合要求。",
      "切换版本后要检查原件、证据和补测单是否仍指向同一版。",
      ["R12.1", "R12.3"],
    ],
    R12: [
      "修复交给另一位核查人验证，保留原失败和决定。",
      "候选版本、签核和完成状态会影响交付回查与项目回顾。",
      ["R13.1", "R13.2"],
    ],
    R13: [
      "从原讨论或回顾查到当时的交付，结束后收回临时权限。",
      "清理与撤权会影响链接、通知和仍在运行的计划。",
      ["R4.6", "R10.4"],
    ],
  };
  const focus = {
    "R12.6": [
      "审核人完成任务后，仍能确认签过哪一版。",
      "只改变完成状态时保留签核。修改验收标准后旧审核仅供回查，新版需要重新审核。",
      ["R12.5", "R13.1", "R13.2"],
      "完成任务后，工作台把已通过的提交显示成了「未签核」。",
      "完成后仍显示「已验收」。再改验收标准，当前版本显示「已完成 · 未签核」。",
    ],
    "R2.4": [
      "在项目和对话之间切换，回到原处并保留未发草稿。",
      "菜单返回和未发草稿都受路由变化影响。还应检查从项目页面直接发起的会话。",
      ["R3.4", "R3.7"],
      "从菜单进入 Agent Chat 后，两次返回 PM 都出现 404。",
      "带或不带返回地址都回到原工作区。取消离开后草稿仍在。",
    ],
    "R10.5": [
      "配置计划时不会意外启动助手。",
      "保存、启用与暂停决定是否产生额外执行。试跑与定时运行需要不同回执。",
      ["R10.6", "R13.6"],
    ],
    "R2.5": [
      "安装后能在宿主打开插件，对照来源和实际运行版本。",
      "安装成功还要检查同一个运行实例能否打开 PM、Bots 和会话任务面板。",
      ["R8.1", "R9.3"],
    ],
    "R5.2": [
      "负责人保存后的主任务可以从原项目找回，重试不会重复创建。",
      "新任务的修订用于简报和工作台定位。重复创建会造成执行和成果分散。",
      ["R6.4", "R11.1"],
    ],
    "R6.1": [
      "协作者能识别验收要求何时更新，避免沿用历史结论。",
      "条目顺序或内容变化后重新核对编号、简报和旧证据。",
      ["R6.4", "R12.5", "R12.6"],
    ],
    "R7.2": [
      "按仓库限定只读连接，确认哪些权限已经生效。",
      "保存不代表连接验证通过。依赖身份验证的远端检查和规则都应继续显示缺口。",
      ["R7.3", "R7.5", "R10.1"],
    ],
    "R7.5": [
      "能分清公开 PR 信息与当前项目连接实际取到的检查。",
      "没有插件身份回执时，公开快照不能作为自动化通过的证明。",
      ["R7.3", "R10.2"],
    ],
    "R8.3": [
      "核查人需要明确职责和可用工具，且不能改动候选。",
      "助手角色和权限会影响是否能做独立复验。需要核对实际可见的工具。",
      ["R8.4", "R9.2", "R12.1"],
    ],
    "R8.4": [
      "在正确的项目会话里询问助手，并保留彼此独立的草稿。",
      "仅答对一条标准不足以证明助手理解完整要求。建议再查四条和缺年份输入。",
      ["R6.4", "R9.4", "R12.1"],
    ],
    "R10.1": [
      "使用已经验证的只读连接创建 PR 检查规则。",
      "连接未就绪时，草稿可以保留，试运行与自动执行无法据此确认。",
      ["R7.3", "R10.2"],
    ],
    "R10.2": [
      "规则试跑后能回查目标 PR、执行结果和未覆盖范围。",
      "没有真实试跑回执，不能确认规则读取到了当前提交或生成过提醒。",
      ["R10.1", "R7.5"],
    ],
    "R11.2": [
      "按任务安排检查面板，切换项目时保留各自布局。",
      "面板组合需要复查任务切换、窄屏操作和刷新恢复。",
      ["R11.1", "R13.3"],
    ],
    "R11.4": [
      "验收人可以打开一份固定版本，看到它引用的构建和输出。",
      "首版展示是补测和两版对照的来源。后续发布不得覆盖首版原件。",
      ["R11.5", "R11.6", "R12.2"],
    ],
    "R13.1": [
      "从产品故事中回查当时的选择和实际结果。",
      "故事引用的版本要固定，原文件不可见时不能静默替换。",
      ["R12.2", "R13.5"],
    ],
    "R13.2": [
      "在原讨论、工作台和收件箱找回答复与对应版本。",
      "一个入口标为已阅，不应使其他人的待答项消失。",
      ["R9.4", "R13.3"],
    ],
    "R13.3": [
      "从独立与内嵌入口都能回到原来的任务和评论位置。",
      "路由、视口或历史页改变时要验证选中项、补测草稿和返回位置。",
      ["R2.4", "R3.7", "R13.4"],
    ],
    "R7.3": [
      "确认项目能否在获准的仓库范围内读取 PR。",
      "缺少验证过的连接，不能确认远端检查，也不能完成依赖该连接的规则试跑。",
      ["R7.2", "R7.5", "R10.2"],
    ],
    "R3.7": [
      "从当前项目发起对话，回来时不丢页面位置。",
      "新入口需要单独核查页面来源、后台答复以及前后两段对话的边界。",
      ["R2.4", "R3.4", "R13.3"],
    ],
    "R11.5": [
      "让验收人识别页面和导出内容不一致的地方。",
      "成功发现漏日说明核对流程有效。首版 CSV 仍然有缺陷，需补测并返工。",
      ["R11.6", "R12.3"],
    ],
    "R12.1": [
      "原作者接到反例后修复，另一位助手用同一条检查复验。",
      "12 月 28 日另有一次隔离试点。它能补充方法证据，但不会改写本轮结果。",
      ["R11.6", "R12.3"],
    ],
  };

  function projectHeader() {
    const steps = [
      [passed, "通过", "good"],
      [partial, "部分验证", "part"],
      [blocked, "受阻", "block"],
      [main.length - passed - partial - blocked, "失败", "bad"],
    ].filter((row) => row[0] > 0);
    return `<div class="da-project-info">
      <div class="da-run">
        <div class="da-sub">Dovspace 使用主线 · 隔离复测</div>
        <div class="da-figure"><b>${passed}</b><span>/ ${main.length} 项通过</span><em>+${passed - previous}</em></div>
      </div>
      <div class="da-summary">
        <div class="da-bar-head">
          <span>12 月 26 日首测 ${previous} 项通过 ${icon("ArrowRight")} 12 月 27 日复测</span>
          ${btn("view", state.view === "coverage" ? "result" : "coverage", icon("ListChecks") + (state.view === "coverage" ? "返回逐项查看" : "核对全部 " + list.length + " 项"), "da-link")}
        </div>
        <div class="da-bar" aria-hidden="true">${steps.map(([n, , name]) => `<span class="da-${name}" style="flex:${n}"></span>`).join("")}</div>
        <div class="da-key">${steps.map(([n, text, name]) => btn("filter", name, `<i class="da-${name}"></i>${text} ${n}`, "", name === state.filter)).join("")}</div>
      </div>
    </div>`;
  }
  function coverage() {
    const branches = fresh.filter((i) => i.branch).length;
    const extra = fresh
      .filter((i) => !i.branch)
      .map((i) => i.id)
      .join("、");
    const rows = [
      [
        phases.length + " 组功能",
        "按使用场景整理目标。项目走查与单项任务的范围分开统计。",
        "R1",
        "从注册开始",
      ],
      [
        list.filter((i) => i.action).length + " 项有操作",
        "操作清单包含主线和分支。步骤齐全不能证明已经执行。",
        "R11",
        "看工作台操作",
      ],
      [
        list.filter((i) => i.expect).length + " 项有判据",
        "每个条目都有预期。缺少本轮记录的项目不能沿用其他版本结论。",
        "missing",
        "查覆盖缺口",
      ],
      [
        counts.recovered.length + " 项由失败转通过",
        "完成后签核消失、返回 PM 出错、暂停计划提前执行，均留有首测记录。",
        "recovered",
        "看首测失败",
      ],
      [
        main.length + " 项有两轮记录",
        branches + " 项分支及 " + extra + " 未纳入该轮。清单和记录按编号关联，当前构建仍需单验。",
        "main",
        "看全部主线",
      ],
      [
        gaps.length + " 项未完全通过",
        "需核对 GitHub 授权、助手日期理解和同卡返工。优先处理会阻塞后续工作的连接。",
        "open",
        "看待补验",
      ],
      [
        changes.length + " 项结论变化",
        "首测 " +
          previous +
          " 项通过，复测 " +
          passed +
          " 项通过。状态变化不等于每项都修改了代码。",
        "change",
        "看版本变化",
      ],
      [
        "单项费用未知",
        "主线没有逐项账单。12/28 单独试点有派工和用时，完整模型费用未知。",
        "pilot",
        "看试点用时",
      ],
    ];
    return (
      projectHeader() +
      `<section class="da-coverage"><h3>项目材料覆盖了哪些维度？</h3>
      <p class="da-sub">当前清单 ${list.length} 项 · 按编号对应 12/26 和 12/27 的隔离验证记录</p>
      ${rows
        .map(
          ([value, label, key, name], i) => `<div>
        <span class="da-dimension">${icon(icons[i])}${dimensions[i]}</span>
        <strong class="da-now">${esc(value)}</strong><span class="da-impact">${esc(label)}</span>
        ${btn(key === "pilot" ? "time" : "filter", key, name + icon("ChevronRight"), "da-hop")}
      </div>`,
        )
        .join("")}</section>`
    );
  }
  function impact(item) {
    const info = focus[item.id] || groups[codeOf(item)];
    const next = info[2].filter((id) => id !== item.id && byId[id]);
    const rel = next
      .map((id) =>
        btn(
          "jump",
          id,
          `<span>${id}</span> ${esc(byId[id].name)}${icon("ChevronRight")}`,
          "da-hop",
        ),
      )
      .join("");
    return trail(info[1], `<div class="da-related"><span>建议复查</span>${rel}</div>`);
  }
  function projectDetail(item) {
    const info = focus[item.id] || groups[codeOf(item)];
    const stage = codeOf(item);
    const { id, old, current } = item;
    const live = current?.state || "未纳入";
    const head =
      labelBar(id + "  /  " + sections[stage], functionName(item), live) +
      `<p class="da-intent">${esc(info[0])}</p>` +
      subnav(state.view, [
        ["result", "变化与影响"],
        ["audit", "八维核对"],
        ["proof", "实测依据"],
      ]);
    if (state.view === "audit") return head + projectMatrix(item, info, live);
    if (state.view === "proof") return head + projectEvidence(item);
    const compare = current
      ? diff(
          ["12/26 首测", old.state, info[3] || old.detail],
          ["12/27 复测", live, info[4] || current.detail],
        )
      : `<div class="da-record"><b>${item.branch ? "分支检查" : "本轮之外的主线项"}</b><p>12 月 27 日的 64 项中没有这条记录。是否在其他版本验证过仍需查证。</p></div>${dataLine("体验步骤", esc(item.action))}`;
    let target = "";
    if (id === "R12.1") target = action("task", "pilot", "看 12/28 单项复验");
    else if (stage === "R11" || stage === "R12") target = action("task", "trial", "查看隔离任务");
    return (
      head +
      compare +
      dataLine("验收标准", esc(item.expect)) +
      impact(item) +
      more(action("view", "proof", current ? "查看实测记录" : "查看清单来源", "FileText") + target)
    );
  }

  function projectMatrix(item, info, live) {
    const { old, current } = item;

    const failed = old?.state === "失败";
    return grid([
      ["已整理", info[0]],
      ["有记录", item.action],
      ["有记录", item.expect],
      [failed ? "有记录" : "待核对", failed ? old.detail : "本轮记录未单列可稳定重现的失败样本。"],
      [current ? "有记录" : "缺少", current?.detail || "该轮没有这项的实测记录。"],
      [
        live,
        current
          ? "仅代表隔离构建。" +
            (live === "受阻" ? "需解除阻塞再重验。" : "变更后按本项判据另行核对。")
          : "按本项操作在目标版本补测。",
      ],
      [
        old ? "有记录" : "缺少",
        old ? "12/26 " + old.state + " → 12/27 " + live : "无本轮可比版本。",
      ],
      ["未计量", "现有记录没有单项耗时、Token 和费用。"],
    ]);
  }
  function projectEvidence(item) {
    const { id, old, current } = item;

    return (
      dataLine("体验步骤", esc(item.action)) +
      dataLine("通过条件", esc(item.expect)) +
      (current
        ? `<div class="da-record"><b>12/27 · 复测原文</b><p>${esc(current.detail)}</p></div>
         <div class="da-record"><b>12/26 · 首测原文</b><p>${esc(old.detail)}</p></div>
         ${dataLine("复测环境", esc(ctx.platform))}
         ${readLine("docs/qa-evidence/usage-mainline/", "两轮 README.md 第 " + old.line + "、" + current.line + " 行")}
         ${raw("来源与版本 · " + id, { id, initial: old, retest: current, run: ctx.run, versions: ctx.versions })}`
        : `<div class="da-record">本项没有该轮回执。当前清单仅描述要验证的动作。</div>`) +
      (id === "R12.6" ? raw("对照任务 · 状态与修订", ctx.control) : "") +
      readLine("docs/developer/usage-checklist.md", "第 " + item.line + " 行") +
      openSources(id)
    );
  }

  function project() {
    if (state.view === "coverage") return coverage();
    const opts = [
      ["change", "变化项 · " + changes.length],
      ["open", "待补验 · " + gaps.length],
      ["missing", "未纳入 · " + fresh.length],
      ["main", "全部主线 · " + main.length],
    ];
    for (const [key, label] of Object.entries({
      good: "通过",
      part: "部分验证",
      block: "受阻",
      bad: "失败",
      recovered: "修复回归",
    })) {
      if (counts[key]) opts.push([key, label + " · " + counts[key].length]);
    }
    for (const key of phases) opts.push([key, key + " " + sections[key]]);
    const items = counts[state.filter];
    const chosen = items.find((i) => i.id === state.feature) || items[0];
    const pg = Math.floor(items.indexOf(chosen) / perPage),
      pages = Math.ceil(items.length / perPage);
    const pager =
      pages > 1
        ? `<div class="da-pager">${btn("page", -1, icon("ChevronLeft"), "da-square", undefined, "上一页")}
      <span>${pg + 1} / ${pages}</span>${btn("page", 1, icon("ChevronRight"), "da-square", undefined, "下一页")}</div>`
        : "";
    const m = `${returnStack.length ? btn("back", "", icon("ArrowLeft") + "返回 " + returnStack.at(-1).id, "da-carry da-link") : ""}<div class="da-list-title">${picker("filter", state.filter, opts, "选择核查范围或功能组")}${pager}</div>
      ${compact(
        "feature",
        chosen.id,
        items.map((r) => [r.id, r.id + " " + functionName(r)]),
        "核查项",
      )}
      <div class="da-list">${items
        .slice(pg * perPage, (pg + 1) * perPage)
        .map((item) =>
          menuEntry(
            "feature",
            item.id,
            functionName(item),
            `<span class="da-code">${item.id}</span> ${statusPair(item)}`,
            chosen === item,
          ),
        )
        .join("")}</div>
      <div class="da-list-footer">${btn("filter", state.filter === "missing" ? "change" : "missing", state.filter === "missing" ? "返回变化项" : `另有 ${fresh.length} 项未纳入复测` + icon("ArrowUpRight"), "da-link")}</div>`;
    return frame(projectHeader(), m, projectDetail(chosen), "功能核查清单");
  }

  const workspaceSources = [
    ["pilot", "TASK-060 · 返工与复验"],
    ["trial", ctx.task + " · 隔离周报任务"],
  ];

  const basePath = "docs/qa-evidence/r121/";
  const taskExpect = [
    "按上海自然日选取 2024 年 2 月 29 日至 3 月 1 日。两天各一行，按日期排列。",
    "导出 CSV。日期、任务、工时和行序与页面逐行一致，包含所选结束日。",
    "选择跨月的前两天。页面和文件均不应出现 3 月 2 日的下周计划。",
    "清空日期筛选，页面恢复原有三行，仍能再次选择日期范围。",
  ];
  const taskImpacts = [
    "筛选决定页面可见行，也决定下游导出的输入。换时区或改筛选时，复查单日和跨月两种范围。",
    "样本中补回 3 月 1 日的 6 小时，合计从 4 小时恢复到 10 小时。依赖该 CSV 的汇总需要重算。",
    "如果多带入次日数据，选区会多出 2 小时。需复查按日汇总以及边界日期。",
    "清空后再选一天，检查旧条件是否残留，避免下一次导出仍沿用上次日期。",
  ];
  const taskNext = ["两天分别出现", "逐行一致，单日也要有结果", "范围外记录为零", "清空后恢复三行"];
  const readouts = [
    ["两个目标日期各有一行", "2 月 29 日和 3 月 1 日各一行"],
    ["仅 2 月 29 日，文件少了 6 小时", "两行齐全，工时依次为 4 和 6"],
    ["没有 3 月 2 日", "没有 3 月 2 日，工时未多计"],
    ["清空后显示三行", "恢复三行，日期顺序一致"],
  ];
  function trialResult(isPilot, index, side) {
    if (isPilot) return [first, fixed][side].actual.observation.checks[index] ? "通过" : "失败";
    if (!side) return ["已观察", "失败", "已观察", "待核对"][index];
    const record = ctx.approval.criteria[index];
    return record[1] === "pass" ? "通过" : "待复核";
  }
  function costs(isPilot) {
    if (!isPilot) return "没有按此任务归集耗时和模型费用。";
    return `${pilot.runs.length} 次派工 · ${span} 秒 · 费用未知`;
  }
  function csvView(index) {
    const rows = db.weekly[index];
    return raw(
      (index ? "fixed" : "first") + ".csv · " + rows.split(String.fromCharCode(10)).length + " 行",
      rows,
      true,
    );
  }
  function timeLabel(value) {
    return new Date(Date.parse(value) + 8 * 3600000).toISOString().slice(11, 19);
  }
  function runLog() {
    const actions = ["拆分工作", "首版交付", "独立核查", "修复边界", "再次核查", "汇报结果"];
    return (
      smallTitle("同一工作卡的 6 次派工", tag("上海时间")) +
      `<div class="da-runs">${pilot.runs
        .map(
          (
            r,
            i,
          ) => `<div><time>${timeLabel(r.startedAt)}</time><b>${actions[i]}</b><span>${esc(r.model)}</span>
      <span>${r.actual ? status(r.actual.exitCode ? "失败" : "通过") : esc(duration(r, r) + " s")}</span><code>${r.id.slice(0, 8)}</code></div>`,
        )
        .join("")}</div>` +
      dataLine("时间与成本", esc(costs(true))) +
      modelReceipt() +
      sourceLink("../r121/receipt.json", "打开完整核查回执") +
      sourceLink("../r121/weekly-replay.html", "查看周报返工回放")
    );
  }
  function task() {
    const isPilot = state.task === "pilot";
    const index = state.criterion;
    const summary = title(
      "周报导出支持跨月日期范围",
      isPilot
        ? "12/28 · 同卡自动返工试点 · 独立核查通过，未做正式签核"
        : "12/27 · 隔离 PM · 测试账号已审核，任务已完成",
      pickWithDraft("task", state.task, workspaceSources, "选择任务"),
    );
    const menu =
      compact(
        "criterion",
        index,
        choiceTitles.map((name, i) => [i, "第 " + (i + 1) + " 条 · " + name]),
        "验收标准",
      ) +
      smallTitle("验收标准", tag("4 条")) +
      `<div class="da-list">${choiceTitles
        .map((label, i) =>
          menuEntry(
            "criterion",
            i,
            label,
            `<span class="da-code">第 ${i + 1} 条</span>${status(trialResult(isPilot, i, 1))}`,
            i === index,
          ),
        )
        .join("")}</div>` +
      `<div class="da-side-note"><b>${isPilot ? "同卡返工 1 次" : "独立测试账号签核"}</b>
       <p>${isPilot ? "第 2 条有两个失败用例。四条标准和五个用例分别计数。" : "仅对这份隔离任务有效，不能沿用到 TASK-060。"}</p></div>`;
    const earlier = trialResult(isPilot, index, 0);
    const live = trialResult(isPilot, index, 1);
    const head =
      labelBar(
        "第 " + (index + 1) + " 条 / " + (isPilot ? "TASK-060" : ctx.task),
        ctx.criteria[index],
        live,
      ) +
      `<p class="da-intent">${esc(taskExpect[index])}</p>` +
      subnav(state.view, [
        ["result", "两版对照"],
        ["audit", "八维核对"],
        ["proof", "实测依据"],
      ]);
    let content;
    if (state.view === "proof") {
      content =
        csvView(0) +
        csvView(1) +
        (isPilot
          ? runLog() + readLine(basePath + "receipt.json", "")
          : dataLine(
              "签核依据",
              esc(ctx.approval.criteria[index][0] + " · " + ctx.approval.criteria[index][1]),
            ) +
            raw("两次发布 · 不同的 v1", db.displays) +
            raw("隔离审核快照", ctx.approval) +
            readLine("docs/qa-evidence/usage-mainline/retest/evidence.json", ""));
    } else if (state.view === "audit") {
      content = grid([
        ["有记录", "填报人可以按自然日导出完整周报。"],
        ["有记录", taskExpect[index]],
        ["有记录", taskNext[index]],
        [
          index === 1 ? "有记录" : "待核对",
          index === 1 ? "首版 CSV 漏了 3 月 1 日。" : "本条没有单独的历史失败样本。",
        ],
        ["有记录", isPilot ? "固定数据、核查回执和两份 CSV。" : "两次发布均有独立文件版本与依据。"],
        [
          live,
          isPilot
            ? "在相同用例上独立复验。本次检验样本逻辑，不含真实时区转换。"
            : "隔离 Web 实测和测试账号审核。",
        ],
        [
          "有记录",
          isPilot
            ? versions.join(" → ")
            : db.displays.map((d) => d.post.slice(0, 8) + " v1").join(" → "),
        ],
        ["部分", costs(isPilot)],
      ]);
    } else {
      const ids = isPilot ? versions : db.displays.map((d) => d.post.slice(0, 8));
      content =
        diff(
          [
            "首版 · " + ids[0],
            earlier,
            earlier === "待核对" ? "首版未单列这项结果" : readouts[index][0],
          ],
          ["修复 · " + ids[1], live, readouts[index][1]],
        ) +
        (isPilot && index === 1 ? miniChecks() : "") +
        trail(taskImpacts[index]) +
        dataLine(
          "适用范围",
          isPilot
            ? "隔离主机与预设缺陷。未测生产导出、真机或时区换算。"
            : "独立 PM 的隔离任务。修复文件由受控脚本生成。",
        ) +
        more(
          action("work", isPilot ? "pilot" : "fixed", "试用交付") +
            action("view", "proof", "查看实测记录", "FileText"),
        );
    }
    return frame(summary, menu, head + content, "任务验收标准");
  }
  function miniChecks() {
    const labels = ["选区", "CSV", "排除次日", "清空", "仅结束日"];
    const marks = (name, record) =>
      `<div class="da-check-row"><b>${name}</b>${record.actual.observation.checks.map((ok, i) => `<span class="${ok ? "da-pass" : "da-fail"}" aria-label="${labels[i]}${ok ? "通过" : "失败"}">${icon(ok ? "CircleCheck" : "CircleX")}</span>`).join("")}</div>`;
    return `<div class="da-checks"><div class="da-check-row"><b>用例</b>${labels.map((l) => "<span>" + l + "</span>").join("")}</div>${marks("首版", first)}${marks("修复", fixed)}</div>`;
  }

  const materialNames = {
    pilot: "TASK-060 · 两版交付与核查回执",
    initial: "TASK-001 · 首版发布 55587ba2",
    fixed: "TASK-001 · 修复发布 713d227c",
  };
  function workRows() {
    const isPilot = state.work === "pilot";
    const i = state.work === "initial" ? 0 : 1;
    const pick = (enabled, yes, no) => (enabled ? ["有记录", yes] : ["缺少", no]);
    const gate = state.useTask && state.useRun;
    const linked = gate && i === 1;
    return [
      pick(
        state.useTask,
        "填报人导出选中自然日的全部记录。",
        "加入原任务，确认导出对象和日期边界。",
      ),
      ["有记录", "选择跨月两天，打开文件并核对原始行。"],
      pick(
        state.useTask,
        "与任务第 2 条逐行比较，结束日也要导出。",
        "只有文件时无法判断应有几行。",
      ),
      pick(isPilot || !i, "首版缺失 3 月 1 日。", "当前材料仅有修复版。请对照首版。"),
      pick(state.useRun, "保留文件摘要和对应检查记录。", "已有文件，缺少对应的运行或发布记录。"),
      pick(
        linked,
        isPilot ? "原用例在修复版通过，恢复缺陷后再次失败。" : "对应隔离任务的复测和签核已记录。",
        i ? "请同时核对任务及回执。" : "首版只有失败依据。",
      ),
      pick(
        isPilot && state.useRun,
        "两个候选、一次退回、两次独立运行。",
        "还需比对同一要求下的两个版本和退回记录。",
      ),
      [
        isPilot && state.useRun ? "部分" : "未计量",
        isPilot && state.useRun ? costs(true) : "没有可归属本次交付的费用。",
      ],
    ];
  }
  function workPreview() {
    const both = state.work === "pilot";
    const showFirst = state.work !== "fixed";
    const records = db.weekly[1].split(String.fromCharCode(10)).map((s) => s.split(","));
    const sample = [...records, ["2024-03-02", "下周计划", "2"]];
    const selected = { both: records, single: [records[1]], all: sample }[state.period];
    const old = state.period === "all" ? sample : selected.filter((r) => r[0] < "2024-03-01");
    const total = (rows) => rows.reduce((sum, item) => sum + Number(item[2]), 0);
    const cells = (i) => {
      if (!i) return `<span class="da-fail">漏行</span>`;
      return `<span>${esc(i[2])} 小时</span>`;
    };
    const preview = `<div class="da-local">
       <div class="da-trial-head"><b>周报 · 2024 年</b>${range(
         "period",
         state.period,
         [
           ["both", "跨月两天"],
           ["single", "只查结束日"],
           ["all", "清空筛选"],
         ],
         "试用日期范围",
       )}</div>
       <table aria-label="页面和导出内容对照"><thead><tr><th>日期与任务</th><th>页面</th>${showFirst ? "<th>首版 CSV</th>" : ""}${state.work !== "initial" ? "<th>修复版 CSV</th>" : ""}</tr></thead>
       <tbody>${selected.map((r) => `<tr><td>${esc(r[0].slice(5))} <span>${esc(r[1])}</span></td><td>${cells(r)}</td>${showFirst ? "<td>" + cells(old.find((x) => x[0] === r[0])) + "</td>" : ""}${state.work !== "initial" ? "<td>" + cells(r) + "</td>" : ""}</tr>`).join("")}</tbody>
       <tfoot><tr><th>合计</th><td>${total(selected)} 小时</td>${showFirst ? "<td>" + total(old) + " 小时</td>" : ""}${state.work !== "initial" ? "<td>" + total(selected) + " 小时</td>" : ""}</tr></tfoot></table>
       <div class="da-notice">${state.period === "both" ? "固定输入 · 两份下载文件与存档摘要已核对。" : "本地试算 · 根据样本和边界规则计算，不新增实测记录。"}</div></div>`;
    let consequence = "修复版返回所选行。若再改结束日规则，需复查筛选与汇总。";
    if (state.period === "all")
      consequence = "清空后恢复三行。这个操作看不出结束日遗漏，需要有结束日的反例。";
    else if (both)
      consequence = "只改了结束日边界。3 月 1 日的 6 小时回到导出结果。依赖旧文件的汇总可能偏低。";
    else if (showFirst)
      consequence = "首版漏了 3 月 1 日，合计少 6 小时。应从此处补测，再看修复版。";
    return preview + trail(consequence);
  }
  function workProof(isPilot, initialOnly) {
    let body = (initialOnly || isPilot ? csvView(0) : "") + (!initialOnly ? csvView(1) : "");
    if (state.useTask) body += raw("关联要求", isPilot ? taskExpect : ctx.criteria);
    if (state.useRun)
      body += isPilot ? runLog() : raw("发布与原件标识", db.displays[initialOnly ? 0 : 1], true);
    else body += dataLine("检查记录", "未选入分析。");

    return body;
  }
  function workbench() {
    const isPilot = state.work === "pilot",
      initialOnly = state.work === "initial";
    const rows = workRows();
    const complete = rows.filter((row) => row[0] === "有记录").length;
    const summary = title(
      "跨月周报 · 核对交付材料",
      isPilot
        ? "12/28 · 同一工作卡 · 预设缺陷与修复结果"
        : "12/27 · 隔离 PM · 发布 v1 · " + (initialOnly ? "首版" : "修复版"),
      pickWithDraft("work", state.work, Object.entries(materialNames), "选择工作台内容"),
    );
    const choose = (key, what, detail) =>
      `<label class="da-material"><input type="checkbox" data-field="${key}" ${state[key] ? "checked" : ""}><span><b>${what}</b><small>${detail}</small></span></label>`;
    const artifactName = { pilot: "首版和修复版 CSV", initial: "首版 CSV", fixed: "修复版 CSV" }[
      state.work
    ];
    const menu =
      smallTitle("纳入分析的材料") +
      `<div class="da-artifact">${icon("FileSpreadsheet")}<div><b>${artifactName}</b><small>工作台原件 · 已选</small></div></div>` +
      choose("useTask", "关联任务", isPilot ? "TASK-060 · 四条标准" : "TASK-001 · 四条标准") +
      choose(
        "useRun",
        isPilot ? "运行与复验回执" : "发布与证据记录",
        isPilot
          ? "6 次派工 · 2 次独立核查"
          : db.displays[initialOnly ? 0 : 1].post.slice(0, 8) + " · v1",
      ) +
      `<div class="da-side-note"><b>${complete} / 8 个维度有完整记录</b><div class="da-bars" aria-hidden="true">${rows.map((r) => `<i class="da-${tone(r[0])}"></i>`).join("")}</div>
       <p>${rows
         .filter((r) => r[0] !== "有记录")
         .map((r) => dimensions[rows.indexOf(r)])
         .join("、")}仍待补充。</p>
       ${action("view", "audit", "逐项核对", "ListChecks")}</div>`;
    let finding = "有复验依据";
    if (!state.useTask || !state.useRun) finding = "材料不全";
    else if (initialOnly) finding = "首版冲突";
    const content =
      labelBar(
        isPilot
          ? "TASK-060 / 成果回放"
          : "TASK-001 / 版本 " + db.displays[initialOnly ? 0 : 1].post.slice(0, 8),
        initialOnly ? "首版漏掉了哪一天？" : "导出的工时与页面一致吗？",
        finding,
      ) +
      subnav(state.view, [
        ["result", "试用成果"],
        ["audit", "八维核对"],
        ["proof", "实测依据"],
      ]);
    let body;
    if (state.view === "audit")
      body =
        grid(rows) + `<div class="da-notice">只检查材料是否齐全，不能据此签核或完成任务。</div>`;
    else if (state.view === "proof") body = workProof(isPilot, initialOnly);
    else body = workPreview();
    return frame(
      summary,
      menu,
      content +
        body +
        more(
          action("task", isPilot ? "pilot" : "trial", "回到对应任务", "ArrowLeft") +
            (state.view === "proof" ? "" : action("view", "proof", "查看原件", "FileSpreadsheet")),
        ),
      "纳入核查的材料",
    );
  }

  function lastRound() {
    const scenarios = [
      "并行步骤汇合，原作者修复后再次核查",
      "启动回执丢失，恢复时不重复派工",
      "限额开启，费用未知时停止新派工",
      "核查后文件改变，不发送成功报告",
      "替换失败检查不能冒充原要求通过",
      "返工限额为零，失败后等待处理",
    ];
    const faults = Object.values(prior.lint).flat().length;
    const typeFiles = Object.keys(prior.lint).length;
    const diffTimes = db.timing;
    return [
      {
        id: "weekly",
        name: "跨月周报复算",
        summary: "0 → 1 → 0",
        kind: "通过",
        subject: "相同检查还能发现旧缺陷吗？",
        outcome: "修复版通过，放回原缺陷后失败，再恢复修复版又通过。两份 CSV 与回执相符。",
        scope: "只复算隔离样本，没有重新启动模型或改变任务。",
        method: "node scripts/pm/rework/build.mjs",
        detail: () =>
          miniChecks() +
          more(action("work", "pilot", "打开两版试用")) +
          raw("三次实算 · 退出码与样本", pilot.mutation) +
          readLine(basePath + "receipt.json"),
      },
      {
        id: "bots",
        name: "Bots 调度与限额",
        summary: "6 / 6 场景",
        kind: "通过",
        subject: "费用未知、回执丢失时能否停在正确位置？",
        outcome: "六组离线断言全部符合预期。G03 的工作卡需人工介入，说明缺少费用时自动派工已暂停。",
        scope: "真实本地调度器和 Node 检查。模型回复、价格和 PM 为模拟。",
        method: "node --import tsx scripts/bench-orchestration/reliability.mjs",
        detail: () =>
          prior.smoke.map((s, i) => raw(s.id + " · " + scenarios[i], s, i === 2)).join(""),
      },
      {
        id: "criteria",
        name: "PM 验收标准识别",
        summary: "模板 2 条 · 周报 4 条",
        kind: "通过",
        subject: "不同入口读到的是同一组验收标准吗？",
        outcome:
          "两组分别识别出 2 条、4 条，顺序一致。已拒绝过期修订。页面通过、文件失败会显示冲突。",
        scope: "本地解析和受控数据，无真实 PM 提交、审核或线上写入。",
        method: "PM · Markdown、任务简报、Web 审阅、提交数据转换",
        detail: () => raw("四组离线检查输出", prior.review.join(String.fromCharCode(10)), true),
      },
      {
        id: "browser",
        name: "方案评审页",
        summary: "选择、收藏与刷新",
        kind: "通过",
        subject: "切换一项设计时，其他选择保留吗？",
        outcome: "组合由 1B、2B、3B 变为 1A、2B、3B。筛选到移动端开发，取消收藏，刷新后仍未收藏。",
        scope: "本机离线 Chrome，未在原生端或线上环境执行。",
        method: "Playwright · 同一标签页刷新",
        detail: () => raw("操作前后 · 浏览器记录", prior.ui, true),
      },
      {
        id: "speed",
        name: "项目页性能复核",
        summary: "两种计时分开",
        kind: "已核对",
        subject: "连续搜索通过，能否代表冷开也通过？",
        outcome:
          "连续搜索 P95 从 " +
          diffTimes[0].continuous +
          " 降至 " +
          diffTimes[1].continuous +
          " ms。冷开流程从 " +
          diffTimes[0].cold +
          " 降至 " +
          diffTimes[1].cold +
          " ms，仍高于 200 ms，且包含脚本等待。",
        scope: "复核旧版 108 个项目、独立 PM 表格布局的历史样本。没有实测当前部署。",
        method: "每组 30 次，按升序取第 29 个值",
        detail: () =>
          raw("各组原始耗时 · ms", diffTimes, true) +
          readLine("docs/qa-evidence/p1-daily/performance/"),
      },
      {
        id: "format",
        name: "文档格式与链接",
        summary: prior.links.files + " 份文档",
        kind: "通过",
        subject: "改动的文档和 Skill 能回到同一份标准吗？",
        outcome: "14 个文件格式通过，检查 796 个内部引用，84 个新增链接无缺失。",
        scope: "仅本轮修改文件。全手册检查单列。",
        method: "npm run format:check:files · Markdown 内部引用核对",
        detail: () => raw("本轮范围", prior.links, true),
      },
      {
        id: "types",
        name: "项目类型检查",
        summary: "退出码 0",
        kind: "通过",
        subject: "工作区能通过类型检查吗？",
        outcome: "上轮根目录命令正常结束，退出码为 0。",
        scope: "只验证类型关系，不能代替交互或部署验证。",
        method: "npm run typecheck",
        detail: () => raw("执行步骤摘录", prior.typecheck, true),
      },
      {
        id: "lint",
        name: "代码规范",
        summary: faults + " 处错误",
        kind: "未通过",
        subject: "上轮全仓 lint 为什么没过？",
        outcome:
          faults +
          " 处错误分布在 " +
          typeFiles +
          " 个文件，都在 designs/workbench/，该轮没有修改这些文件。",
        scope: "同一工作树含并行改动。以下行号只对应上轮记录。",
        method: "npm run lint",
        detail: () =>
          raw("错误分布 · 文件与行列", prior.lint, true) + raw("汇总原文", prior.summary),
      },
      {
        id: "guide",
        name: "手册自动检查",
        summary: "3 个动态锚点",
        kind: "未通过",
        subject: "三个入口确实打不开吗？",
        outcome:
          "自动检查无法识别 #team、#answer、#start。Chrome 逐个打开后都正确定位。契约与五份参考表通过，手册命令仍退出 1。",
        scope: "保留自动检查异常和浏览器实测两个结论。",
        method: "npm run pm:docs:check",
        detail: () =>
          raw("命令摘录", prior.docs, true) + raw("Chrome 命中内容", prior.ui.scenes, true),
      },
    ];
  }
  function lastView() {
    const record = checks.find((r) => r.id === state.selection);
    const failed = checks.filter((r) => r.kind === "未通过").length;
    const summary = title(
      "统一验收标准 v1 · 验证记录",
      "2026 年 12 月 30 日 · 上海时间 · 上轮本地检查",
      `<div class="da-roll">${checks.length} 组检查 <b class="da-fail">${failed} 组未通过</b></div>`,
    );
    const menu =
      compact(
        "selection",
        record.id,
        checks.map((r) => [r.id, r.name + " · " + r.kind]),
        "上轮检查项目",
      ) +
      smallTitle("检查结果", tag("上轮快照")) +
      `<div class="da-list da-check-list">${checks.map((r) => menuEntry("selection", r.id, r.name, esc(r.summary), state.selection === r.id, status(r.kind))).join("")}</div>`;
    const detail =
      labelBar("上轮验证 / " + record.name, record.subject, record.kind) +
      `<p class="da-verdict">${esc(record.outcome)}</p>` +
      dataLine("验证方法", esc(record.method)) +
      dataLine("覆盖边界", esc(record.scope)) +
      record.detail() +
      sourceLink("previous.json", "查看上轮脱敏记录") +
      `<p class="da-notice">Paseo ${esc(prior.baseline)} · ${esc(prior.scope)}</p>`;
    return frame(summary, menu, detail, "上轮验证项");
  }

  // Drafts stay within this instance, never in the link or conversation state.
  const drafts = { task: "", work: "", submitted: false };
  const hints = [
    ["用户目标", "谁在什么情况下需要什么结果？", "目标|用户目标|需求|交付目标|objective|goal"],
    [
      "体验步骤",
      "从哪里开始，输入什么，执行哪一步？",
      "体验|体验步骤|验证方法|复现步骤|操作|步骤|检查方法|steps",
    ],
    [
      "正确结果",
      "给出可以独立判断的数量、状态或期望值。",
      "验收|验收标准|预期|判据|正确结果|expected|acceptance criteria",
    ],
    [
      "失败反例",
      "给出失败输入、错误输出或不能发生的变化。",
      "反例|失败反例|失败用例|退回原因|异常|不应|counterexample",
    ],
    [
      "原始证据",
      "附上当前构建、输出原件或可核对的回执位置。",
      "证据|原始证据|原始输出|输出原件|回执|原件|evidence",
    ],
    ["修复复验", "记录同一个场景在修复后的实测结果和版本。", "复验|复测|回归|修复复验|retest"],
    [
      "版本历史",
      "注明首版、修复版和对应变更。",
      "版本|变更|版本历史|版本变化|历史|修订|revision|version",
    ],
    [
      "资源成本",
      "列明实际耗时、用量或费用，缺失的部分写未知。",
      "耗时|成本|资源|资源与成本|资源成本|费用|用量|tokens?|cost",
    ],
  ];
  function extractNotes(text, sourceLabel) {
    const records = hints.map(() => []);
    const push = (index, value) => {
      const trimmed = value.trim();
      if (
        !trimmed ||
        /^(?:无|暂无|未知|待补|待验证|待复验|未测|无记录|未执行|无证据|未提供|缺失|未计量|tbd|todo|n\/a|unknown|-+)$/i.test(
          trimmed,
        ) ||
        /^<[^>]+>$/.test(trimmed)
      )
        return;
      records[index].push({
        label: sourceLabel,
        line: trimmed.slice(0, 160) + (trimmed.length > 160 ? "…" : ""),
      });
    };
    const headings = hints.map((row) => new RegExp("^(" + row[2] + ")$", "i"));
    let active = -1,
      code = false;
    for (let line of text.split(/\r?\n/)) {
      if (/^\s*(```|~~~)/.test(line)) {
        code = !code;
        continue;
      }
      if (code || /^\s*>/.test(line)) continue;
      const checkbox = /^\s*[-*]\s+\[[ xX]\]/.test(line);
      line = line
        .trim()
        .replace(/^[-*]\s+(?:\[[ xX]\]\s*)?/, "")
        .replaceAll("**", "")
        .trim();
      if (!line) continue;
      const tagMatch = line.match(/^#{1,6}\s*(.*?)[：:]?$/);
      if (tagMatch) {
        active = headings.findIndex((regex) => regex.test(tagMatch[1].trim()));
        continue;
      }
      const label = line.match(/^([^：:]{1,28})[：:]\s*(.*)/);
      if (label) {
        const index = headings.findIndex((regex) => regex.test(label[1].trim()));
        if (index >= 0) {
          active = -1;
          push(index, label[2]);
          continue;
        }
      }
      const parts = line.split("→");
      if (checkbox || active === 2) {
        if (parts.length > 1) push(1, parts.slice(0, -1).join("→"));
        push(2, parts.at(-1));
      } else if (active >= 0) push(active, line);
    }
    return records;
  }
  function localCheck() {
    const currentScope = state.scope === "task" ? "任务" : "工作台";
    const input = (field, name, prompt) =>
      `<label><b>${name}</b><textarea rows="6" data-note="${field}" spellcheck="false" maxlength="24000" autocomplete="off" placeholder="${esc(prompt)}">${esc(drafts[field])}</textarea></label>`;
    const start = title(
      "核对自己的材料",
      "仅在当前页识别标题与字段，不上传、不执行，也不保存到会话。",
      action("leave", "", "返回" + currentScope, "ArrowLeft"),
    );
    const editor = `<div class="da-inputs">
       ${input("task", "任务正文", "可粘贴含「目标」「验收标准」「验证方法」的 Markdown，或用“目标：…”分行填写。")}
       ${input("work", "工作台记录", "支持逐行填写版本、反例、证据、复验、耗时等。请先移除敏感信息。")}
       <div class="da-buttons">${btn("analyse", "", "检查八个维度", "da-primary")}
       ${btn("example", "", "载入周报示例", "da-action")}
       ${btn("clearDraft", "", "清空", "da-link")}</div>
       <span class="da-sub" role="status" id="da-edit-notice"></span></div>`;
    const filled = drafts.task.trim() || drafts.work.trim();
    let rows = hints.map((item) => ["待核对", item[1]]);
    let heading = "核对内容";
    if (drafts.submitted && filled) {
      const a = extractNotes(drafts.task, "任务"),
        b = extractNotes(drafts.work, "工作台");
      const evidence = a.map((v, i) => v.concat(b[i]));
      const n = evidence.filter((group) => group.length).length;
      heading = "找到 " + n + " 个维度的线索 · " + (8 - n) + " 项需补查";
      rows = evidence.map((group, i) => {
        if (!group.length) return ["未找到", hints[i][1]];
        const item = group[0];
        const rest = group.length > 1 ? "（共 " + group.length + " 条）" : "";
        return ["有线索", item.label + " · " + item.line + rest];
      });
    }
    const content = `<h3>${heading}</h3>
      <p class="da-notice">只看文字是否提及。未识别的内容需人工确认，出现“已通过”也不会自动签核。</p>
      ${grid(rows)}`;
    return (
      start +
      `<div class="da-frame da-paste"><div class="da-menu">${editor}</div>
      <article class="da-detail" aria-label="材料核对结果">${content}</article></div>`
    );
  }
  function handleNotes(el) {
    const key = el.dataset.act;
    if (key === "leave") {
      state.view = "result";
      commit();
      return;
    }
    if (key === "analyse" && !drafts.task.trim() && !drafts.work.trim()) {
      root.querySelector("#da-edit-notice").textContent = "先填写任务或工作台记录。";
      root.querySelector("[data-note=task]").focus();
      return;
    }
    if (key === "example") {
      if (drafts.task.trim() || drafts.work.trim()) {
        root.querySelector("#da-edit-notice").textContent = "已有输入。如需载入示例，请先清空。";
        return;
      }
      drafts.task = [
        "## 目标",
        "填报人导出的周报和页面行数一致。",
        "## 验收标准",
        "- [ ] R2 选择 2 月 29 日至 3 月 1 日并导出 → 两天各有一行。",
      ].join(String.fromCharCode(10));
      drafts.work = [
        "版本：首版 157132e1 → 修复 e17be359",
        "反例：首版漏掉 3 月 1 日。",
        "证据：first.csv 和 fixed.csv",
        "复验：第二次独立核查五项通过。",
      ].join(String.fromCharCode(10));
    }
    if (key === "clearDraft") {
      drafts.task = "";
      drafts.work = "";
    }
    drafts.submitted = key !== "clearDraft";
    draw();
    root.querySelector('[data-act="' + key + '"]')?.focus({ preventScroll: true });
    if (key !== "clearDraft" && root.clientWidth <= 700)
      rootView.querySelector(".da-detail").scrollIntoView({ block: "start", behavior: "instant" });
  }
  root.addEventListener("input", (e) => {
    const field = e.target.dataset.note;
    if (field !== "task" && field !== "work") return;
    drafts[field] = e.target.value;
    if (drafts.submitted) {
      drafts.submitted = false;
      root.querySelector("#da-edit-notice").textContent = "内容有变化，请重新检查。";
      rootView.querySelector(".da-detail").innerHTML = "<h3>等待重新检查</h3>";
    }
  });

  function navBar() {
    nav.innerHTML = Object.entries(scopeNames)
      .map(([key, text]) => {
        const moreInfo = key === "checks" ? '<i aria-label="含未通过项"></i>' : "";
        return btn(
          "scope",
          key,
          icon(scopeIcons[key]) + `<span>${text}</span>` + moreInfo,
          "da-tab",
          key === state.scope,
          text,
        );
      })
      .join("");
  }
  function restore(supplied) {
    const input = supplied?.privateContent?.acceptance;
    if (!input) return;
    if (state.view === "paste" && input.scope === state.scope && input.view === "result") return;
    const allowed = {
      scope: Object.keys(scopeNames),
      filter: Object.keys(counts),
      feature: Object.keys(byId),
      criterion: [0, 1, 2, 3],
      task: ["pilot", "trial"],
      work: ["pilot", "initial", "fixed"],
      period: ["both", "single", "all"],
      selection: checks.map((item) => item.id),
      view: ["result", "audit", "proof", "coverage"],
      useTask: [true, false],
      useRun: [true, false],
    };
    for (const [key, options] of Object.entries(allowed)) {
      state[key] = options.includes(input[key]) ? input[key] : defaults[key];
    }
    if (state.view === "coverage" && state.scope !== "project") state.view = "result";
    if (!counts[state.filter].includes(byId[state.feature]))
      state.feature = counts[state.filter][0].id;
  }
  function draw() {
    navBar();
    rootView.innerHTML =
      state.view === "paste"
        ? localCheck()
        : { project, task, work: workbench, checks: lastView }[state.scope]();
    notice.textContent = scopeNames[state.scope] + " · " + rootView.querySelector("h3").textContent;
  }
  function commit() {
    draw();
    window.openai
      ?.setWidgetState?.({
        modelContent: { scope: scopeNames[state.scope], record: notice.textContent },
        privateContent: {
          acceptance: { ...state, view: state.view === "paste" ? "result" : state.view },
        },
      })
      ?.catch(() => {});
  }
  function focusAfter(trigger, actionName) {
    const id = trigger.dataset.key;
    const selector = trigger.dataset.field ? "[data-field]" : "[data-act]";
    const found = Array.from(root.querySelectorAll(selector)).find(
      (b) =>
        (b.dataset.field || b.dataset.act) === actionName &&
        b.dataset.key === id &&
        b.getClientRects().length > 0,
    );
    const next = found || nav.querySelector('[aria-pressed="true"]');
    next?.focus({ preventScroll: true });
    if (root.clientWidth <= 700 && actionName === "jump") {
      rootView.querySelector(".da-detail").scrollIntoView({ block: "start", behavior: "instant" });
    } else if (["scope", "task", "work"].includes(actionName)) {
      if (root.getBoundingClientRect().top < 0)
        root.scrollIntoView({ block: "start", behavior: "instant" });
    }
  }
  function openTask(value, showReceipt) {
    const returning = state.scope === "work" && state.task === value;
    state.task = value;
    state.scope = "task";
    if (!returning) state.criterion = 1;
    state.view = showReceipt ? "proof" : "result";
  }
  function update(key, value, trigger) {
    switch (key) {
      case "scope":
        state.scope = value;
        state.view = "result";
        break;
      case "filter":
        returnStack.length = 0;
        state.filter = value;
        state.feature = counts[value][0].id;
        state.view = "result";
        break;
      case "page": {
        const items = counts[state.filter];
        const pg = Math.floor(items.indexOf(byId[state.feature]) / perPage);
        const n = Math.ceil(items.length / perPage);
        state.feature = items[((pg + n + Number(value)) % n) * perPage].id;
        state.view = "result";
        break;
      }
      case "back": {
        const back = returnStack.pop();
        if (!back) return;
        state.filter = back.filter;
        state.feature = back.id;
        state.view = "result";
        break;
      }
      case "jump":
        returnStack.push({ filter: state.filter, id: state.feature });
        if (returnStack.length > 8) returnStack.shift();
        if (!counts[state.filter].includes(byId[value])) state.filter = codeOf(byId[value]);
        state.feature = value;
        state.view = "result";
        break;
      case "time":
      case "task":
        openTask(value, key === "time");
        break;
      case "work":
        state.work = value;
        state.scope = "work";
        state.period = "both";
        state.useTask = true;
        state.useRun = true;
        state.view = "result";
        break;
      case "criterion":
        state.criterion = Number(value);
        break;
      case "useTask":
      case "useRun":
        state[key] = value;
        state.view = "audit";
        break;
      case "view":
      case "period":
      case "feature":
      case "selection":
        state[key] = value;
        break;
      default:
        return;
    }
    commit();
    focusAfter(trigger, key);
  }
  source.innerHTML = `<div>${dataLine("项目", "12/26 首测和 12/27 隔离复测均为 64 项。当前清单 " + list.length + " 项中，另有 " + fresh.filter((i) => i.branch).length + " 项分支和 " + fresh.filter((i) => !i.branch).length + " 项其他主线，未计入当时结果。")}
    ${dataLine("任务与工作台", "12/27 的 TASK-001 属于隔离项目。12/28 的 TASK-060 属于 PRJ-004 单项试点。两者使用相同样本，发布、运行和审核记录分别核对。")}
    ${dataLine("上轮验证", "12/30 统一验收标准的本地检查摘录。页面只读取随附快照，不连接 PM，不触发新运行。")}
    ${dataLine("影响范围", "基于用户流程给出的复查建议，并非后台依赖关系或实际损失统计。")}
    ${readLine("docs/qa-evidence/", "usage-mainline、r121、acceptance/previous.json")}</div>`;
  root.addEventListener("click", (event) => {
    const control = event.target.closest("button[data-act]");
    if (!control || !root.contains(control)) return;
    if (["analyse", "example", "clearDraft", "leave"].includes(control.dataset.act)) {
      handleNotes(control);
      return;
    }
    if (control.dataset.act === "source") {
      source.hidden = !source.hidden;
      control.setAttribute("aria-expanded", String(!source.hidden));
      return;
    }
    update(control.dataset.act, control.dataset.key, control);
  });
  root.addEventListener("change", (event) => {
    const control = event.target;
    if (control.dataset.field)
      update(
        control.dataset.field,
        control.type === "checkbox" ? control.checked : control.value,
        control,
      );
  });
  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && source.hidden && ["coverage", "paste"].includes(state.view)) {
      state.view = "result";
      commit();
      nav.querySelector('[aria-pressed="true"]').focus();
      return;
    }
    if (event.key === "Escape" && !source.hidden) {
      source.hidden = true;
      const trigger = root.querySelector('[data-act="source"]');
      trigger.setAttribute("aria-expanded", "false");
      trigger.focus();
    }
  });
  window.addEventListener("openai:set_globals", (event) => {
    if (event.detail?.globals?.widgetState) {
      restore(event.detail.globals.widgetState);
      draw();
    }
  });
  const initialViews = {
    "#task": "task",
    "#checks": "checks",
    "#workbench": "work",
    "#project": "project",
  };
  if (Object.hasOwn(initialViews, location.hash)) state.scope = initialViews[location.hash];
  if (localFiles) {
    window.addEventListener("hashchange", () => {
      if (!Object.hasOwn(initialViews, location.hash)) return;
      state.scope = initialViews[location.hash];
      state.view = "result";
      draw();
    });
  }
  restore(window.openai?.widgetState);
  draw();
})();
