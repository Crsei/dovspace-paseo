import { html } from "./catalog.mjs";
import { parseCsv } from "./csv.mjs";
import { icon } from "./shell.mjs";

const normalize = (s) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[_\s-]/g, "");
export function table(source, headings) {
  const [header, ...raw] = parseCsv(source);
  if (!header || !raw.length) throw Error("请输入表头和至少一条数据。");
  const columns = header.map(normalize);
  const index = Object.fromEntries(
    Object.entries(headings).map(([name, aliases]) => {
      const keys = new Set([name, ...aliases].map(normalize));
      const matches = columns.flatMap((key, i) => (keys.has(key) ? [i] : []));
      if (matches.length > 1) throw Error(`存在多个 ${name} 列，请只保留一列。`);
      return [name, matches[0]];
    }),
  );
  const rows = [];
  for (const [i, values] of raw.entries()) {
    if (values.length === 1 && !values[0].trim()) continue;
    if (values.length !== header.length) throw Error(`第 ${i + 2} 行字段数与表头不符。`);
    const item = { line: i + 2 };
    for (const [name, col] of Object.entries(index))
      if (col !== undefined) item[name] = values[col].trim();
    rows.push(item);
  }
  if (!rows.length) throw Error("没有可读取的数据行。");
  return {
    rows,
    has: (name) => index[name] !== undefined,
    require(...keys) {
      const missing = keys.filter((key) => index[key] === undefined);
      if (missing.length) throw Error("缺少列 " + missing.join("、") + "。请核对示例表头。");
    },
  };
}

export const validNumber = (v, min, max, integer = true) => {
  const str = String(v).trim(),
    n = Number(str);
  return (
    /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(str) &&
    Number.isFinite(n) &&
    n >= min &&
    n <= max &&
    (!integer || Number.isSafeInteger(n))
  );
};
export function readNumber(row, key, min, max, integer = true) {
  if (!validNumber(row[key], min, max, integer))
    throw Error(`第 ${row.line} 行 ${key} 需填 ${min} 至 ${max}${integer ? " 的整数" : ""}。`);
  return Number(row[key]);
}
export function readLabel(row, key, max = 80) {
  const text = row[key];
  if (!text || text.length > max || /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(text))
    throw Error(`第 ${row.line} 行 ${key} 需填 1 至 ${max} 个可显示字符。`);
  return text;
}
export async function readUpload(files, decode, action, message) {
  if (files.length !== 1) throw Error("请导入单个 CSV 文件。");
  if (files[0].size > 8 * 1024 * 1024) throw Error("单个 CSV 请控制在 8 MiB 以内。");
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(await files[0].arrayBuffer());
  } catch {
    throw Error("无法读取文件，请另存为 UTF-8 CSV。");
  }
  decode(text);
  return { action, value: text, message };
}

export function fileButton(key, caption = "导入 CSV") {
  return `<label class="op-file">${icon("file")}${caption}<input type="file" accept=".csv,text/csv" aria-label="${caption}" data-import="${key}"></label>`;
}

export function dataTools(s, key, example, guide) {
  return `<div class="op-data">
    <div class="op-row">
      ${fileButton(key)}
      <button data-act="op-paste" aria-expanded="${s.pasteOpen}">${s.pasteOpen ? "收起" : "粘贴数据"}</button>
      <span class="sub">${html(s.source)}</span>
    </div>
    ${
      s.pasteOpen
        ? `<div class="op-paste stack">
      <p class="sub">${guide}</p>
      <textarea spellcheck="false" aria-label="粘贴 CSV" rows="6" data-act="op-text" placeholder="${html(example.split(/\r?\n/).slice(0, 3).join("\n"))}">${html(s.paste)}</textarea>
      <div class="op-row"><button data-act="op-apply" class="primary">应用数据</button><button data-act="op-example">填入示例</button><button data-act="op-cancel">取消</button></div>
    </div>`
        : ""
    }
    ${s.issue ? `<p class="op-problem bad" role="alert">${html(s.issue)}</p>` : ""}
  </div>`;
}
export const dataState = (source) => ({
  source,
  own: false,
  paste: "",
  pasteOpen: false,
  issue: "",
});
export function importAction(s, k, v, example, apply) {
  s.issue = "";
  if (k === "op-paste") s.pasteOpen = !s.pasteOpen;
  else if (k === "op-example") s.paste = example;
  else if (k === "op-cancel") {
    s.pasteOpen = false;
    s.paste = "";
  } else if (k === "op-text") s.paste = v;
  else if (k === "op-apply" || k === "op-import") {
    try {
      apply(k === "op-import" ? v : s.paste);
      s.pasteOpen = false;
      s.paste = "";
      s.own = true;
    } catch (e) {
      s.issue = e.message;
    }
  } else return false;
  return true;
}

export function numeric(group, label, value, min, max, step = 1) {
  return `<label class="op-field">${label}<input type="number" aria-label="${html(label)}" data-act="${group}" value="${value}" min="${min}" max="${max}" step="${step}"></label>`;
}
export function selectField(k, label, current, options) {
  return `<label class="op-field">${label}<select aria-label="${html(label)}" data-act="${k}">${options.map(([key, caption]) => `<option value="${html(key)}" ${key === current ? "selected" : ""}>${html(caption)}</option>`).join("")}</select></label>`;
}

export function stats(rows) {
  return `<dl class="op-stats">${rows.map(([label, text, kind = ""]) => `<div><dt>${label}</dt><dd class="${kind}">${html(text)}</dd></div>`).join("")}</dl>`;
}

export function opsStyles(id) {
  return `
   & .op-row, & .op-file { display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0 }
   & .op-row > * { min-width:0 }
   & .op-row > .sub:last-child { margin-left:auto }
   & .op-file { display:inline-flex; position:relative; border:1px solid var(--line); border-radius:6px; background:var(--paper); padding:5px 9px; min-height:32px; font-size:13px;line-height:1.5; font-weight:500; overflow:hidden }
   & .op-file svg { width:14px;height:14px }
   & .op-file input[type=file]{ position:absolute;inset:0;opacity:0;width:100%;height:100%;min-height:0;cursor:pointer; padding:0; border:0 }
   & .op-file:hover{ background:var(--soft) }
   & .op-file:focus-within{outline:2px solid var(--accent);outline-offset:2px}
   & .op-paste {padding:10px;margin-top:8px;background:var(--soft);border-radius:8px}
   & .op-paste textarea { font:12px/1.55 var(--mono);cursor:text }
   & .op-problem { padding-block:6px;font-size:13px; }
   & .op-field { display:grid; gap:4px; color:var(--muted); font-size:12px;min-width:0; }
   & .op-field :is(input,select) {width:100%;min-width:0;color:var(--ink)}
   & .op-stats{margin:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:10px;padding-block:10px;border-block:1px solid var(--line)}
   & .op-stats dt {font-size:12px;color:var(--muted)}
   & .op-stats dd {font-weight:640; font-size:16px;line-height:1.45;font-variant-numeric:tabular-nums;margin:2px 0 0}
   & .op-stats div {min-width:0}
   & .op-grip{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;min-width:0}
   & .op-grip button {display:inline-flex;align-items:center;gap:5px}
   & .op-grip svg {width:14px;height:14px}
   & .op-grid {display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(min(100%,86px),1fr));min-width:0}
   & .op-scroll {min-width:0;max-height:290px;overflow:auto;scrollbar-width:thin}
   & .op-scroll thead th{position:sticky;top:0;background:var(--paper);z-index:1}
   & .op-scroll table :is(td,th){padding:7px 5px;line-height:1.45}
   & .op-scroll tr[data-active=true] td {background:var(--soft)}
   & .op-scroll td button {border:none;background:none;padding:2px;color:var(--blue);font-size:inherit}
   @container work (max-width:540px){
    & .op-stats{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
    & .op-stats dd { font-size:15px }
    & .op-data .op-row > .sub:last-child { margin-left:0 }
    & .op-scroll table {font-size:12px}
    & .op-scroll table :is(th,td){padding-block:5px}
   }
  `.replaceAll("&", `[data-editor="${id}"]`);
}
