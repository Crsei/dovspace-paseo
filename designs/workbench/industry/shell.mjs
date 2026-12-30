import { fields, field, html } from "./catalog.mjs";

const symbols = {
  undo: "M8 4 3 9l5 5M3 9h11a6 6 0 010 12h-4",
  redo: "m16 4 5 5-5 5m5-5H10a6 6 0 000 12h4",
  save: "M3 4q0-1 1-1h12l5 5v12q0 1-1 1H4q-1 0-1-1zM8 3v6h8V3M7 21v-7h10v7",
  menu: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  search: "M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5",
  pin: "m8 3 13 0-6 6v5l3 3H6l3-3V9L3 3h5M12 17v5",
  moon: "M20.7 14A9 9 0 0 1 10 3.3a9 9 0 1 0 10.7 10.7Z",
  stack: "M2 7l10-5 10 5-10 5L2 7Zm0 5 10 5 10-5M2 17l10 5 10-5",
  file: "M5 2h9l5 5v15H5ZM14 2v6h5M9 12h6m-6 4h4",
  copy: "M8 8H21V21H8zM16 5V3H3v13h2",
  sun: "M12 3V1m0 22v-2M1 12h2m18 0h2M4 4l2 2M18 18l2 2M4 20l2-2M18 6l2-2M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0",
  reset: "M3 11A9 9 0 1 1 5 18M3 5v6h6",
  close: "m5 5 14 14M5 19 19 5",
  evidence: "M9 3H4v18h9m2-18v5h5l-5-5H9m-1 8h3M8 15h2M13 16a4 4 0 1 0 8 0 4 4 0 1 0-8 0m7 3 3 3",
  handoff: "M13 3H5v18h14v-7M9 15l4-1 9-9-3-3-9 9-1 4Z",
  use: "M4 7h16l-4-4m4 14H4l4 4",
  layers: "M5 3H19Q21 3 21 5V19Q21 21 19 21H5Q3 21 3 19V5Q3 3 5 3ZM9 3V21",
  export: "M12 3v12m-5-5 5 5 5-5M3 15v4q0 2 2 2h14q2 0 2-2v-4",
  panel: "M5 3H19Q21 3 21 5V19Q21 21 19 21H5Q3 21 3 19V5Q3 3 5 3ZM15 3V21",
  link: "M6 3h5v5H6zM13 16h5v5h-5zM6 6H3v14h6M13 5h8v12h-3",
  play: "M5 3v18l15-9Z",
  pause: "M7 4h3v16H7zM15 4h3v16h-3z",
  prevFrame: "M4 5v14M20 5v14L9 12Z",
  nextFrame: "M20 5v14M4 5v14l11-7Z",
  next: "M4 12h15m-6-6 6 6-6 6",
  ok: "M3 12l6 6L21 6",
  info: "M12 17v-6m0-4v-.1M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0",
  warn: "M12 3L1 21h22L12 3m0 6v5m0 3v.2",
  bad: "M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M12 7v6m0 4v.1",
};
export const icon = (name) =>
  `<svg class="wb-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${fields[name]?.[3] ?? symbols[name === "close-nav" ? "close" : name]}"/></svg>`;
export const tool = (type, label, visible = false) =>
  `<button class="wb-act${visible ? "" : " wb-quiet"}" data-shell="${type}" aria-label="${label}" title="${label}">${icon(type)}${type === "sun" ? icon("moon") : ""}${visible ? `<span>${label}</span>` : ""}</button>`;

const toneLabel = { ok: "本次结果", bad: "发现问题", info: "核对结果", warn: "需要核对" };
export const verdict = ({ tone, verdict: message }) =>
  `<div class="wb-verdict" id="verdict" data-tone="${tone}" role="status" aria-atomic="true"><strong>${icon(tone)}${toneLabel[tone]}</strong><span>${html(message)}</span></div>`;
export function readings(facts, held) {
  const rows = facts.map(([name, value]) => {
    const before = held?.find(([label]) => label === name)?.[1] ?? "—";
    const changed = held && value !== before;
    return `<tr><th scope="row">${html(name)}</th>${held ? `<td>${html(before)}</td>` : ""}<td ${changed ? 'data-changed="true" aria-label="' + html(value) + '，与固定值不同"' : ""}>${html(value)}</td></tr>`;
  });
  return `<table aria-label="关键读数"><thead><tr><th scope="col">关键读数</th>${held ? '<th scope="col">固定值</th>' : ""}<th scope="col">当前值</th></tr></thead><tbody>${rows.join("")}</tbody></table>`;
}

// The document and the PM cover share the same static layout. Only the live
// instance gets navigation, local exports and edit controls.
function header(id, item, index, multiple, preview) {
  const label = "导出";
  const title = item.title;
  const section = multiple && !preview ? tool("menu", "案例", true) : "";
  const controls = preview
    ? ""
    : `<nav aria-label="编辑工具">${tool("undo", "撤销")}${tool("redo", "重做")}${tool("save", "保存进度")}${tool("reset", "重置")}${tool("sun", "切换明暗")}${tool("layers", "展开或收起对象栏")}${tool("panel", "展开或收起属性栏")}</nav>`;
  const select = preview
    ? ""
    : `<label class="wb-material"><select data-case aria-label="切换材料情形">${item.cases.map((name, i) => `<option value="${i}"${i === index ? " selected" : ""}>${html(name)}</option>`).join("")}</select></label>`;
  return { label, title, section, controls, select };
}
export function workbench(id, item, index, multiple, preview) {
  const { label, title, section, controls, select } = header(id, item, index, multiple, preview);
  const intro = `<div class="wb-intro"><h2>${html(item.question)}</h2><p>${html(item.instruction)}</p></div>`;
  return `<header class="wb-top">
    <div class="wb-id">${section}${icon(id)}<h1>${field(id)}</h1><span class="wb-title">${html(title)}</span></div>
    ${preview ? '<span class="wb-print">静态预览 · 打开成果即可操作</span>' : select + controls + tool("export", label, true)}
  </header>
  <div class="wb-grid" data-editor="${id}">
    <aside class="wb-layers" aria-label="对象与工具" tabindex="-1" ${preview ? "inert" : ""}>${preview?.left ?? ""}</aside>
    <div class="case-body wb-current r${id}" tabindex="-1" ${preview ? "inert" : ""}>${preview?.html ?? ""}</div>
    <aside class="wb-aside" aria-label="属性与操作" tabindex="-1" ${preview ? "inert" : ""}>
      <div class="wb-properties">${preview?.right ?? ""}</div>
      <div class="wb-result" data-tone="${preview?.tone ?? "info"}">
       ${preview ? verdict(preview) : `<div id="verdict"></div><button class="wb-lock" data-shell="pin" aria-pressed="false">${icon("pin")}<span>固定对照</span></button>`}
      </div>
      <div class="wb-readings">${preview ? readings(preview.facts) : ""}</div>
      ${preview ? "" : `<div class="wb-actions">${tool("evidence", "查依据", true)}${tool("handoff", "交接单", true)}</div>`}
      ${preview ? "" : `<details class="wb-help"><summary>操作说明</summary>${intro}</details>`}
      <div class="wb-origin"><span>${icon("file")}${html(item.source)}</span>${preview ? "" : tool("use", "如何换数据", true)}</div>
    </aside>
  </div>
  ${preview ? "" : `<nav class="wb-jump" aria-label="工作区定位"><button data-shell="jump" data-to=".wb-layers">${icon("stack")}对象</button><button data-shell="jump" data-to=".wb-current">${icon(id)}工作面</button><button data-shell="jump" data-to=".wb-aside">${icon("panel")}属性</button></nav>`}`;
}
export function offlinePreview(id, item, multiple = false) {
  const ix = item.initial ?? 0;
  return workbench(id, item, ix, multiple, item.view(item.init(ix)));
}
export function dialogBody(panel, item, state, result, draft) {
  if (panel === "reset" || panel === "switch") {
    const reset = panel === "reset";
    return `<p>${reset ? "重置会清空本例的手写内容、固定读数和试算。其他案例不受影响。" : "切换材料会清空本次输入和标记。请先复制或导出需要保留的内容。"}</p><div class="wb-confirm"><button data-shell="close">保留草稿</button><button data-shell="confirm-reset">${reset ? "清空并重置" : "放弃修改并切换"}</button></div>`;
  }
  if (panel === "evidence")
    return `<p class="sub">${html(item.source)}　/　${html(item.cases[state.caseIndex])}</p><div class="case-body r${state.id}">${result.evidence}</div>`;
  const ask = `请按任务修订与我提供的材料，围绕「${item.question}」制作可核对的工作台展示。${item.material} 标明材料版本、所用单位、检查结果和缺口，保留一条反例，先给我看草稿。`;
  const handoff = panel === "handoff";
  return `${handoff ? '<p class="sub">草稿保留在当前案例中。复制后可粘贴回原任务。</p>' : `<h3>材料与字段</h3><div class="wb-text">${html(item.material)}</div><p class="sub">将委托语交给 Agent 准备新文件。本页不会上传材料或替换项目数据。</p>`}
    <textarea id="${handoff ? "handoff" : "brief"}" rows="8" aria-label="${handoff ? "可编辑交接单" : "Agent 委托语"}">${html(handoff ? draft : ask)}</textarea>
    <div class="row"><button data-shell="copy" class="primary wb-act">${icon("copy")}复制${handoff ? "交接单" : "委托语"}</button>${handoff ? '<button data-shell="regenerate">恢复当前结果</button>' : ""}</div>
    <p class="wb-feedback" role="status"></p>`;
}
