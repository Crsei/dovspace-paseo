import { fields, ids, html, field } from "./catalog.mjs";
import { icon, tool, offlinePreview } from "./shell.mjs";
import { settings } from "./station.mjs";

const team = [2, 3, 6];
const decisions = {
  A: ["原夹爪", "工件加宽到 44 mm", "先核对 G1 在最不利组合下的余量。", 2],
  B: ["加宽夹爪", "换用 G2，增加 20 g", "夹爪改为 G2，检查电机和相机灯同时触发时的电压。", 3],
  C: ["错开触发", "曝光后移 8 ms", "检查新负载下的拐角误差，同时核对节拍。", 6],
  D: ["调整轨迹", "改用 T1 轨迹", "复核新轨迹。只用这套配置的同步记录判断能否进入联调。", 3],
};
let group = false;
let query = "";
let active = 6;
let config = "A";
let extras = false;

const actionGroups = ["定位问题", "比较方案", "核对依据", "回放与批注"];
const keywords = [
  "",
  "CI 源码 软件 发布 缺件 测试 报告 包 esbuild TypeScript TS JS ZIP",
  "公差 结构 夹爪 DXF 零件 清单 Blender 3D 装配 拆解",
  "电路 波形 时序 示波器 CSV 分析",
  "耗时 延迟 瓶颈 优化 基准 测试 P95",
  "证明 反例 研究 LaTeX TeX 公式 引用 批注",
  "机械臂 机器人 SCARA 轨迹 Blender 3D",
  "交易 回测 投资 收益 日线 OHLC 回撤 成交",
  "制造 工业 机器视觉 缺陷 批量 比对 画框 图片 检测",
  "运输 排程 路线 订单 排线",
  "视频 剪辑 帧 字幕 动画 动效 SRT VTT Premiere",
];
function matches(items) {
  const key = query.trim().toLowerCase();
  if (!key) return ids;
  if (/^r?\d+$/.test(key)) return ids.filter((id) => id === Number(key.replace("r", "")));
  return ids.filter((id) => {
    const { title, question, instruction } = items[id];
    const text = [...fields[id].slice(0, 3), title, question, instruction, keywords[id]]
      .join(" ")
      .toLowerCase();
    return key.split(/\s+/).every((word) => text.includes(word));
  });
}
function entry(id, item, preview) {
  const [name, verb] = fields[id];
  const label = group ? verb : name;
  const tag = preview ? "div" : "button";
  return `<${tag} class="wb-entry" data-id="${id}" ${preview ? "" : `data-route="case" aria-label="R${id} ${name} · ${verb}" title="${html(item.question)}"`}${active === id ? ' aria-current="page"' : ""}>
    ${icon(id)}<span class="wb-label">${label}<span>${group ? name : verb}</span></span><small>R${id}</small></${tag}>`;
}
function list(items, preview = false) {
  const results = preview ? ids : matches(items);
  if (!results.length)
    return `<div class="wb-empty">没有匹配的案例<button data-route="clear">显示全部案例</button></div>`;
  const buttons = (set) => set.map((id) => entry(id, items[id], preview)).join("");
  return group
    ? actionGroups
        .map((label) => {
          const rows = results.filter((id) => fields[id][2] === label);
          return rows.length ? `<h3 class="wb-group">${label}</h3>${buttons(rows)}` : "";
        })
        .join("")
    : buttons(results);
}
function library(items, preview = false) {
  return `<aside class="wb-library" id="library" aria-label="案例目录">
    <header class="wb-brand">${icon("stack")}<b>切换案例</b>${preview ? "" : tool("close-nav", "收起目录")}</header>
    ${
      preview
        ? '<p class="wb-group">十个交互案例</p>'
        : `<div class="wb-find">
      ${icon("search")}<input type="search" aria-label="搜索案例" aria-keyshortcuts="/" placeholder="搜索案例" autocomplete="off" maxlength="64">
      <button data-route="clear" aria-label="清空搜索" hidden>${icon("close")}</button><kbd>/</kbd>
    </div>
    <div class="wb-tabs" role="group" aria-label="浏览方式"><button data-route="industry" aria-pressed="true">按行业</button><button data-route="action" aria-pressed="false">按动作</button></div>
    <span class="wb-count" role="status"></span>`
    }
    <nav class="wb-cards" aria-label="交互案例">${list(items, preview)}</nav>
    <div class="wb-joint-link"><h3 class="wb-group">联合评审</h3>
      ${preview ? "分拣工位换型" : `<button class="wb-entry" data-route="joint">${icon("link")}分拣工位换型</button>`}
    </div>
  </aside>`;
}
function refresh(root, items) {
  root.querySelector(".wb-cards").innerHTML = list(items);
  root.querySelector(".wb-count").textContent = query ? `找到 ${matches(items).length} 个案例` : "";
  root.querySelector(".wb-find kbd").hidden = !!query;
  root.querySelector(".wb-find button").hidden = !query;
}
function clear(root, items) {
  const input = root.querySelector("input[type=search]");
  query = input.value = "";
  refresh(root, items);
  input.focus();
}
let drawer = false;
function syncLibrary(root) {
  const open = drawer;
  const rail = root.querySelector(".wb-switcher");
  if (rail) rail.inert = open;
  const node = root.querySelector(".wb-library");
  root.classList.toggle("choosing", open);
  node.hidden = !open;
  root.querySelector(".wb-desk").inert = drawer;
  const trigger = root.querySelector("[data-shell=menu]");
  trigger?.setAttribute("aria-expanded", String(open));
  trigger?.setAttribute("aria-controls", "library");
  trigger?.setAttribute("title", open ? "收起案例目录" : "打开案例目录");
  root.querySelectorAll(".wb-entry,.wb-switcher button").forEach((el) => {
    if (Number(el.dataset.id || 0) === active) el.setAttribute("aria-current", "page");
    else el.removeAttribute("aria-current");
  });
}
function toggle(root, search = false) {
  drawer = search || !drawer;
  syncLibrary(root);
  const target = drawer
    ? (root.querySelector(search ? ".wb-find input" : ".wb-entry[aria-current]") ??
      root.querySelector(".wb-find input"))
    : root.querySelector("[data-shell=menu]");
  target.focus({ preventScroll: true });
  if (drawer) target.scrollIntoView({ block: "nearest" });
  if (search) target.select();
}
function shortcuts() {
  const short = [
    "联查",
    "构建",
    "机械",
    "波形",
    "性能",
    "论文",
    "轨迹",
    "回测",
    "质检",
    "配送",
    "动效",
  ];
  const options = [...ids, 0].map((id) => {
    const label = id ? field(id) + " · " + fields[id][1] : "分拣工位联合评审";
    return `<button data-route="shortcut" data-id="${id}" title="${label}" aria-label="${label}">${icon(id || "link")}<span>${short[id]}</span></button>`;
  });
  return `<nav class="wb-switcher" aria-label="快速切换">${options.join("")}</nav>`;
}
function setup(root, items, halt) {
  root.insertAdjacentHTML("afterbegin", shortcuts());
  root.insertAdjacentHTML("afterbegin", library(items) + '<div class="wb-shade"></div>');
  root.addEventListener("click", (e) => {
    if (drawer && e.target.matches(".wb-shade")) toggle(root);
  });
  root.querySelector(".wb-library").addEventListener("keydown", (e) => {
    if (!drawer || e.key !== "Tab") return;
    const entries = [...root.querySelectorAll(".wb-library :is(button,input)")].filter(
      (el) => el.clientWidth,
    );
    if ((e.shiftKey && e.target === entries[0]) || (!e.shiftKey && e.target === entries.at(-1))) {
      e.preventDefault();
      entries.at(e.shiftKey ? -1 : 0).focus();
    }
  });
  root.addEventListener("input", (e) => {
    if (e.target !== root.querySelector(".wb-find input")) return;
    query = e.target.value;
    refresh(root, items);
  });
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || root.querySelector("dialog[open]"))
      return;
    const input = root.querySelector(".wb-find input");
    if (e.key === "Escape" && e.target === input && query) {
      e.preventDefault();
      clear(root, items);
    } else if (e.key === "Escape" && drawer) {
      e.preventDefault();
      toggle(root);
    } else if (e.key === "Enter" && e.target === input && matches(items).length === 1) {
      e.preventDefault();
      root.querySelector(".wb-cards .wb-entry").click();
    } else if (e.key === "/" && !e.target.matches("input,textarea,select,[contenteditable]")) {
      e.preventDefault();
      halt();
      toggle(root, true);
    }
  });
}
function review(items) {
  const step = decisions[config];
  const parts = team
    .map((id) => {
      const item = items[id];
      const state = item.init(extras && id === 3 ? 3 : 0);
      item.act(state, "config", config);
      if (id === 2) item.act(state, "mode", "worst");
      const result = item.view(state);
      const status = { bad: "未达标", warn: "待补测", ok: "达标", info: "待核对" }[result.tone];
      return `<button class="wb-review-row" data-route="inspect" data-id="${id}">
      <span class="wb-id">${icon(id)}${field(id)}</span>
      <span class="wb-state" data-tone="${result.tone}">${icon(result.tone)}${status}</span>
      <span class="wb-fact">${html(result.verdict)}</span>${icon("next")}
    </button>`;
    })
    .join("");
  return `<header class="wb-top"><div class="wb-id">${tool("menu", "案例", true)}${icon("link")}<h1>分拣工位换型</h1></div><nav>${tool("sun", "切换明暗")}</nav></header>
    <div class="wb-joint">
      <h2>44 mm 工件可以进入联调了吗？</h2>
      <div class="wb-chain" role="group" aria-label="工况对照">${Object.entries(decisions)
        .map(
          ([letter, info]) =>
            `<button data-route="config" data-config="${letter}" aria-pressed="${letter === config}"><span>${letter}</span>${info[0]}</button>`,
        )
        .join("")}</div>
      <div class="wb-review">
        <div class="wb-bar"><b>${config} · ${step[1]}</b><span class="sub">${settings(config)}</span></div>
        ${parts}
        <p>${extras ? "已载入 D 的独立补采样例。电压符合题设，仍需与轨迹同次联测。" : step[2]}</p>
        <div class="row"><button class="wb-act primary" data-route="inspect" data-id="${step[3]}">核对${field(step[3])} ${icon("next")}</button>
          ${config === "D" ? `<button aria-pressed="${extras}" data-route="sample">${extras ? "回到原始记录" : "看看补采样例"}</button>` : `<button data-route="config" data-config="${String.fromCharCode(config.charCodeAt(0) + 1)}">下一工况</button>`}</div>
      </div>
      <p class="sub">各专业共用预设工况。单独试算不会替换原始记录。</p>
    </div>`;
}
function hasSample(state) {
  return state?.config === "D" && (state.supplement ?? state.jointSample ?? false);
}
function openReview(route, requested, state, go) {
  config = requested ?? (route === "joint" ? "A" : (state?.config ?? config));
  extras = route === "sample" ? !extras : route === "review" && hasSample(state);
  let focus = requested ? `[data-config="${config}"]` : "h1";
  if (route === "sample") focus = "[data-route=sample]";
  go(0, { focus });
}
function navigate(target, go, root, state, items) {
  const { route, id, config: requested } = target.dataset;
  if (route === "shortcut") {
    if (id === "0") openReview("joint", "A", state, go);
    else if (
      Number(id) !== active ||
      root.querySelector(".wb-cols:not([hidden]) [data-route=review]")
    )
      go(Number(id));
    return;
  }
  if (route === "clear") return clear(root, items);
  if (route === "action" || route === "industry") {
    group = route === "action";
    for (const tab of root.querySelectorAll(".wb-tabs button"))
      tab.setAttribute("aria-pressed", String(tab === target));
    refresh(root, items);
  } else if (route === "case" || route === "next") go(Number(id));
  else if (route === "forward" || route === "inspect") {
    const extra = route === "forward" ? hasSample(state) : extras;
    go(Number(id), {
      config: route === "forward" ? state.config : config,
      index: extra && id === "3" ? 3 : 0,
      review: true,
      extra,
    });
  } else {
    openReview(route, requested, state, go);
  }
}
export default {
  initial: 6,
  setup,
  toggle,
  navigate,
  review,
  activate(root, id) {
    active = id;
    drawer = false;
    syncLibrary(root);
  },
  preview(items) {
    return `<div class="wb-desk">${offlinePreview(6, items[6], true)}</div>`;
  },
  footer(id) {
    const teamLinks = team.includes(id)
      ? `<nav class="wb-cols" aria-label="分拣工位联合评审"><span data-setting></span>${team.map((n) => `<button data-route="forward" data-id="${n}" ${n === id ? 'aria-pressed="true" disabled' : ""}>${field(n)}</button>`).join("")}
      <button data-route="review">核对整机工况 ${icon("next")}</button></nav>`
      : "";
    return `<footer class="wb-footer">${teamLinks}<button data-route="next" data-id="${(id % 10) + 1}">下一例 · ${field((id % 10) + 1)}${icon("next")}</button></footer>`;
  },
  sync(root, id, state) {
    if (!team.includes(id)) return;
    root.querySelector(".wb-cols").hidden = !state.config;
    if (state.config)
      root.querySelector("[data-setting]").textContent =
        `工况 ${state.config} · ${settings(state.config)}`;
  },
};
