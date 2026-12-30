import { html } from "./catalog.mjs";
import {
  bounds,
  comparisonCsv,
  design,
  dimension,
  mm,
  partsCsv,
  readParts,
  selectModel,
  settingsFor,
} from "./r2-fit.mjs";

const example = partsCsv([
  { ...design, part: "箱体-A", width: 4310 },
  { ...design, part: "箱体-B" },
  { ...design, part: "箱体-C", width: 4460 },
  { ...design, part: "极限宽度", width: 4420 },
]);
export function initialLot() {
  return {
    spec: settingsFor(),
    lot: [design],
    index: 0,
    tolerance: design.tolerance,
    required: design.required,
    openFit: "",
    fitText: "",
    fitError: "",
    fitPage: 0,
    fitFilter: "",
    fitOnly: false,
  };
}
export function workpiece(s) {
  return {
    part: s.lot[s.index].part,
    width: s.width,
    offset: s.offset,
    tolerance: s.tolerance,
    required: s.required,
  };
}
export function lotChanged(s) {
  return (
    s.lot.length > 1 ||
    s.fitText !== "" ||
    s.lot[0].part !== design.part ||
    s.width !== design.width ||
    (s.offset !== null && s.offset !== design.offset) ||
    s.tolerance !== design.tolerance ||
    s.required !== design.required ||
    JSON.stringify(s.spec) !== JSON.stringify(settingsFor())
  );
}
function allParts(s) {
  return s.lot.map((row, i) => (i === s.index ? workpiece(s) : row));
}
function results(s) {
  return allParts(s).map((p) => selectModel(p, s.spec));
}
function selectionLabel(m) {
  return m.selection ?? (m.part.offset === null ? "缺偏心" : "不匹配");
}
export function summary(s) {
  const rows = results(s);
  const n = rows.filter((r) => r.selection !== null).length;
  return { n, total: rows.length, rows };
}
export function lotOutputs(s) {
  const { n, total, rows } = summary(s);
  const report =
    total +
    " 件中 " +
    n +
    " 件满足开口要求。用两套名义开口减去各自下偏差，匹配时优先较轻型号。仅核算平行面尺寸，不含图层试调。";
  return [
    {
      name: "gripper-selection.csv",
      label: "批量选型 CSV",
      text: comparisonCsv(rows, s.spec),
      help: report,
    },
    {
      name: "gripper-parts.csv",
      label: "工件清单 CSV",
      text: partsCsv(rows.map((r) => r.part)),
      help: "工件号、宽度、宽度上偏差、最大偏心与所需单侧间隙（mm）。可以重新导入。",
    },
  ];
}

const pageSize = 7;
function matches(s, rows) {
  const search = s.fitFilter.toLowerCase().trim();
  const indices = [];
  for (const [i, r] of rows.entries()) {
    if (s.fitOnly && r.selection) continue;
    if (search && !r.part.part.toLowerCase().includes(search)) continue;
    indices.push(i);
  }
  return indices;
}
function pageNumber(total, page) {
  const pages = Math.ceil(total / pageSize);
  return Math.max(0, Math.min(pages - 1, Math.floor(Number(page)) || 0));
}
function selectPart(s, index) {
  if (!s.lot[index]) return;
  s.lot[s.index] = workpiece(s);
  s.index = index;
  const { width, offset, tolerance, required } = s.lot[index];
  Object.assign(s, {
    width,
    offset,
    tolerance,
    required,
    mode: "worst",
    explode: false,
  });
  const at = matches(s, results(s)).indexOf(index);
  if (at >= 0) s.fitPage = Math.floor(at / pageSize);
}
function applyParts(s, rows) {
  s.lot = rows;
  s.index = 0;
  const { width, offset, tolerance, required } = rows[0];
  Object.assign(s, {
    width,
    offset,
    tolerance,
    required,
    mode: "worst",
    explode: false,
    fitText: "",
    fitPage: 0,
    fitFilter: "",
    fitOnly: false,
    openFit: "lot",
    fitError: "",
  });
}
export async function readFiles(files, key, s) {
  if (key !== "parts" || s.caseIndex !== 0) throw Error("请先选择完整尺寸链。");
  const file = files[0];
  if (files.length !== 1 || file.size > 512 * 1024) throw Error("请选择一个 512 KiB 以内的 CSV。");
  const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
  const rows = readParts(text);
  return {
    action: "read-parts",
    value: text,
    message: `已载入 ${rows.length} 件，当前显示首件的最不利组合。`,
  };
}
function browse(s, key, value) {
  if (key === "lot-row") selectPart(s, +value);
  else if (key === "lot-filter" || key === "lot-only") {
    if (key === "lot-filter") s.fitFilter = value.slice(0, 64);
    else s.fitOnly = !s.fitOnly;
    s.fitPage = 0;
  } else if (key === "lot-page" || key === "lot-jump") {
    const index = key === "lot-jump" ? +value - 1 : +value;
    s.fitPage = pageNumber(matches(s, results(s)).length, index);
  } else return false;
  return true;
}

export function editLot(s, key, value) {
  if (key.startsWith("lot-")) return browse(s, key, value);
  if (key === "fit-panel") {
    s.openFit = s.openFit === value ? "" : value;
    s.fitError = "";
  } else if (key === "parts-example") {
    s.fitText = example;
    s.fitError = "";
    s.openFit = "import";
  } else if (key === "parts-text") {
    s.fitText = value;
  } else if (key === "parts-submit" || key === "read-parts") {
    try {
      applyParts(s, readParts(key === "parts-submit" ? s.fitText : value));
    } catch (error) {
      s.fitError = error.message;
    }
  } else if (key === "fit-pick") {
    const { selection } = selectModel(workpiece(s), s.spec);
    if (selection) s.config = selection === "G1" ? "A" : "B";
    s.mode = "worst";
    s.explode = false;
  } else if (key.startsWith("dim-")) {
    const [, field, model] = key.split("-");
    try {
      const n = dimension(field, value);
      if (model) s.spec[model][field] = n;
      else s[field] = n;
      s.fitError = "";
    } catch (error) {
      s.fitError = error.message + " 已保留上次有效值。";
    }
  } else if (key === "spec-reset") {
    s.spec = settingsFor();
    s.fitError = "";
  } else return false;
  return true;
}

function input(s, field, model = "") {
  const [title, min, max] = bounds[field];
  const n = model ? s.spec[model][field] : s[field];
  const key = "dim-" + field + (model ? "-" + model : "");
  const label = model ? model + " " + (field === "opening" ? "开口" : "下偏差幅值") : title;
  return `<label>${label}<input aria-label="${label} (mm)" type="number" data-act="${key}" min="${min / 100}" max="${max / 100}" step="0.01" value="${n === null ? "" : n / 100}"/></label>`;
}
function specEditor(s) {
  return `<div class="gr-fields">
  <div class="ed-line"><b>工件 ${html(workpiece(s).part)}</b><span class="sub">mm</span></div>
  <div class="gr-inputs">${["width", "tolerance", "offset", "required"].map((k) => input(s, k)).join("")}</div>
  <div class="ed-line"><b>开口与公差</b><button data-act="spec-reset">重置开口</button></div>
  <div class="gr-inputs">${["G1", "G2"].map((m) => input(s, "opening", m) + input(s, "minus", m)).join("")}</div>
  <p class="sub">工件取宽度上限，开口取下限，偏心朝右。公差和下偏差幅值均填非负数。</p></div>`;
}
function lotTable(s) {
  const { n, total, rows } = summary(s);
  const filtered = matches(s, rows);
  const count = filtered.length;
  const page = pageNumber(count, s.fitPage);
  const pages = Math.ceil(count / pageSize);
  const start = page * pageSize;
  return `<div class="gr-fields">
   <div class="ed-line"><b>${n} / ${total} 件满足尺寸</b><span class="sub">最差单侧间隙 · mm</span></div>
   ${
     total > 1
       ? `<div class="gr-filter">
    <input type="search" aria-label="筛选工件号" placeholder="按工件号筛选" maxlength="64" data-entry="live" data-act="lot-filter" value="${html(s.fitFilter)}">
    <button data-act="lot-only" aria-pressed="${s.fitOnly}">只看不匹配 · ${total - n}</button>
   </div>`
       : ""
   }
   <div class="scroll"><table class="gr-table"><thead><tr><th>工件</th><th>宽度</th><th>下限</th><th>G1</th><th>G2</th><th>候选</th></tr></thead>
    <tbody>${filtered
      .slice(start, start + pageSize)
      .map((ix) => {
        const r = rows[ix];
        return `<tr data-selected="${s.index === ix}"><td><button data-act="lot-row" data-val="${ix}" aria-pressed="${s.index === ix}">${html(r.part.part)}</button></td>
       <td>${mm(r.part.width)}</td><td>${mm(r.part.required)}</td>
       ${["G1", "G2"].map((m) => `<td class="${r[m].clearance < r.part.required ? "bad" : "good"}">${r[m].clearance === null ? "—" : mm(r[m].clearance)}</td>`).join("")}
       <td>${selectionLabel(r)}</td></tr>`;
      })
      .join("")}</tbody>
   </table></div>
   ${count ? "" : '<p class="sub">没有符合条件的工件。</p>'}
   ${
     pages > 1
       ? `<div class="ed-line gr-pages"><button data-act="lot-page" data-val="${page - 1}" ${start ? "" : "disabled"}>上一页</button>
    <label><input data-act="lot-jump" aria-label="跳至页码" type="number" step="1" min="1" max="${pages}" value="${page + 1}"> / ${pages}</label>
    <button data-act="lot-page" data-val="${page + 1}" ${page + 1 >= pages ? "disabled" : ""}>下一页</button></div>`
       : ""
   }
   ${count !== total ? `<span class="sub">筛选出 ${count} 件，导出包含所有 ${total} 件。</span>` : ""}
   <div class="row"><button data-act="parts-example">试用样例</button><span class="sub">点工件号查看装配。两档均合格时优先较轻方案。</span></div>
  </div>`;
}

function importer(s) {
  return `<div class="gr-fields">
    <div class="ed-line"><b>工件清单</b><button data-act="parts-example">填入样例</button></div>
    <p class="sub">按工件号、宽度、工件公差、最大偏心和最小余量填写。单位 mm。导入会替换当前清单，可撤销。开口设置与图层编辑保留。</p>
    <label>直接导入 CSV<input type="file" accept=".csv,text/csv" data-import="parts" aria-label="导入工件 CSV"></label>
    <label>或粘贴 CSV<textarea rows="4" spellcheck="false" data-act="parts-text" placeholder="part,width_mm,tol_mm,offset_mm,min_gap_mm">${html(s.fitText)}</textarea></label>
    <div class="row"><button class="primary" data-act="parts-submit">计算清单</button><button data-act="fit-panel" data-val="lot">返回清单</button></div>
  </div>`;
}
export function lotTools(s) {
  if (s.caseIndex !== 0) return "";
  const panel = { spec: specEditor, lot: lotTable, import: importer }[s.openFit];
  const current = workpiece(s);
  return `<div class="gr-work">
  <div class="row gr-tools">
    <b>${html(current.part)}<span class="sub">　${mm(s.width)} ± ${mm(s.tolerance)} mm</span></b>
    <div class="row">${[
      ["spec", "尺寸设置"],
      ["lot", "选型表 · " + s.lot.length],
      ["import", "导入工件"],
    ]
      .map(
        ([value, title]) =>
          `<button data-act="fit-panel" data-val="${value}" aria-pressed="${value === s.openFit}">${title}</button>`,
      )
      .join("")}</div>
  </div>
  ${panel ? `<div class="gr-panel">${panel(s)}${s.fitError ? `<p class="bad" role="alert">${html(s.fitError)}</p>` : ""}</div>` : ""}
 </div>`;
}

export const lotStyle = `
 & .gr-tools,& .gr-fields .ed-line{justify-content:space-between;gap:6px;flex-wrap:wrap}
 & .gr-work{margin-bottom:10px}
 & .gr-tools b{font-size:13px;max-width:100%;overflow-wrap:anywhere}
 & .gr-tools .row{gap:5px}
 & .gr-tools button,& .gr-fields button{font-size:12px;padding-inline:8px}
 & .gr-panel{border:1px solid var(--line);padding:12px;margin-top:8px;border-radius:8px}
 & .gr-fields{display:grid;grid-template-columns:minmax(0,1fr);gap:10px;font-size:13px}
 & .gr-fields input{width:100%;display:block;margin-top:4px}
 & .gr-filter{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px}
 & .gr-filter input{min-width:0;margin-top:0;border-radius:5px;background:var(--paper);border:1px solid var(--line);padding:5px 8px;color:var(--ink);font:inherit}
 & .gr-pages input{display:inline-block;width:60px;margin-top:0}
 & .gr-pages label{font-size:12px}
 & .gr-fields textarea{font:12px/1.6 var(--mono);margin-top:4px}
 & .gr-panel [role=alert]{margin-top:10px}
 & .gr-inputs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
 & .gr-inputs label{font-size:12px;color:var(--muted)}
 & .gr-table :is(td,th){text-align:right;white-space:nowrap;padding:4px 5px;font-size:12px}
 & .gr-table :is(td,th):first-child{text-align:left}
 & .gr-table tr[data-selected=true]{background:var(--soft)}
 & .gr-table button{max-width:158px;white-space:normal;overflow-wrap:anywhere}
 @container work (max-width:600px){& .gr-inputs{grid-template-columns:repeat(2,minmax(0,1fr))}}
 @container work (max-width:460px){
  & .gr-fields .gr-filter input{font-size:12px}
  & .gr-pages button{padding-inline:6px}
  & .gr-tools b{display:none}
  & .gr-tools button{padding-inline:6px}
  & .gr-fields td:nth-child(2),& .gr-fields th:nth-child(2){display:none}
  & .gr-table :is(td,th){padding-inline:3px}
  & .gr-table button{max-width:96px;padding:4px}
 }
`;
