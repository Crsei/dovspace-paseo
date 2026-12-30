import { html } from "./catalog.mjs";
import { csvText } from "./csv.mjs";
import {
  types,
  defaults,
  imageFor,
  preview,
  runDetector,
  samples,
  clearImageUrl,
} from "./r8-pixels.mjs";

const poles = { both: "明暗", dark: "仅暗斑", light: "仅亮斑" };
const source = (row) => (row.key.startsWith("sample-") ? "合成试片" : row.key);
const id = (i) => String(i + 1).padStart(2, "0");
function decision(row) {
  if (row.reference) return "基准图";
  if (!row.result) return "尺寸不符";
  if (row.boxes.length) return "人工缺陷";
  return row.good ? "人工良品" : "待复核";
}
const status = (row, filter) => {
  if (filter === "all") return true;
  if (row.reference || !row.result) return false;
  if (filter === "waiting") return !row.good && !row.boxes.length;
  if (filter === "defect") return row.boxes.length > 0;
  if (filter === "alert") return row.result.count > 0;
  if (filter === "conflict")
    return row.good ? row.result.count > 0 : row.boxes.length && !row.result.count;
  return false;
};
const active = (view) => view.items[view.index];
const current = (view, row) => row.boxes[view.active];
const candidate = (view, row) => row.result?.hits[view.hit];
const pending = (view) =>
  Object.keys(defaults).some((key) => view.settings[key] !== view.draft[key]);
const unavailable = (view) => view.items.some((row) => !imageFor(row.key));

export function inspectBatch(view) {
  const items = view.items.filter((row) => row.result);
  const checked = items.filter((row) => row.good || row.boxes.length);
  const count = (filter) => items.filter((row) => status(row, filter)).length;
  const fp = checked.filter((row) => row.good && row.result.count > 0).length;
  const fn = checked.filter((row) => row.boxes.length > 0 && row.result.count === 0).length;
  const defects = count("defect");
  return {
    total: items.length,
    excluded: view.items.filter((row) => !row.result && !row.reference).length,
    checked: checked.length,
    waiting: count("waiting"),
    flagged: count("alert"),
    defects,
    fp,
    fn,
    agree: checked.length - fp - fn,
    hit: defects - fn,
    clear: checked.length - defects - fp,
  };
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, Math.round(v)));
function move(view, next) {
  view.index = next;
  view.drawing = false;
  view.active = -1;
  view.hit = 0;
  view.zoom = false;
  view.message = "";
}
function pick(view, delta) {
  const list = view.items.flatMap((row, i) => (status(row, view.filter) ? [i] : []));
  if (list.length) move(view, list[(list.indexOf(view.index) + list.length + delta) % list.length]);
}
function add(view, row, rect, how) {
  if (row.boxes.length >= 100) {
    view.message = "单件最多保留 100 个核对框。请先删除无效框。";
    return;
  }
  const found = row.boxes.findIndex((box) => ["x", "y", "w", "h"].every((k) => box[k] === rect[k]));
  if (found !== -1) {
    view.kind = row.boxes[found].kind;
    view.drawing = false;
    view.active = found;
    return;
  }
  row.boxes.push({ x: rect.x, y: rect.y, w: rect.w, h: rect.h, kind: view.kind, how });
  row.good = false;
  view.active = row.boxes.length - 1;
  view.drawing = false;
}
function adjust(view, row, key, value) {
  const box = current(view, row);
  const n = Number(value);
  if (key === "box" && row.boxes[n]) {
    view.active = n;
    view.kind = row.boxes[n].kind;
    view.drawing = false;
  } else if (key === "kind" && types[n]) {
    view.kind = n;
    if (box) box.kind = n;
  } else if (key === "remove" && box) {
    row.boxes.splice(view.active, 1);
    view.active = -1;
  } else if (key === "good" && !row.boxes.length) row.good = !row.good;
  else if (key === "note") row.note = value.trim().slice(0, 180);
  else if (key === "draw") {
    view.drawing = !view.drawing;
    view.active = -1;
  } else if (key === "accept" && candidate(view, row))
    add(view, row, candidate(view, row), "采纳候选");
  else adjustGeometry(view, row, box, key, value);
  if (!status(row, view.filter)) view.filter = "all";
}
function adjustGeometry(view, row, box, key, value) {
  const n = Number(value);
  if (key === "new-rect") {
    const rect = value.split(",").map(Number);
    if (rect.length !== 4 || !rect.every(Number.isFinite)) return;
    const x = clamp(rect[0], 0, row.width - 1),
      y = clamp(rect[1], 0, row.height - 1);
    add(
      view,
      row,
      { x, y, w: clamp(rect[2], 1, row.width - x), h: clamp(rect[3], 1, row.height - y) },
      "手绘",
    );
  } else if (box && ["x", "y", "w", "h"].includes(key) && value && Number.isInteger(n)) {
    const limits = {
      x: [0, row.width - box.w],
      y: [0, row.height - box.h],
      w: [1, row.width - box.x],
      h: [1, row.height - box.y],
    };
    const [min, max] = limits[key];
    if (n < min || n > max) view.message = `请输入 ${min} 至 ${max} 之间的坐标或尺寸。`;
    else box[key] = n;
  } else if (box && key === "move") {
    const [x, y] = value.split(",").map(Number);
    if (!Number.isFinite(x + y)) return;
    box.x = clamp(x, 0, row.width - box.w);
    box.y = clamp(y, 0, row.height - box.h);
  }
}

export function batchAction(s, action, value) {
  if (action === "qa-mode") {
    s.pixel = value === "pixels";
    if (s.pixel) s.scan ??= samples();
    else clearImageUrl();
    return;
  }
  if (action === "qa-imported") {
    clearImageUrl();
    s.scan = JSON.parse(value);
    s.pixel = true;
    return;
  }
  if (!s.scan) return;
  const v = s.scan;
  const key = action.slice(3);
  v.message = "";
  if (["level", "area", "polarity", "reference", "defaults", "run"].includes(key))
    return configure(v, key, value);
  if (["index", "next", "prev", "filter"].includes(key)) return navigate(v, key, value);
  inspectSelection(v, key, value);
}
function navigate(v, key, value) {
  const n = Number(value),
    row = active(v);
  switch (key) {
    case "index":
      if (v.items[n]) move(v, n);
      return;
    case "next":
      pick(v, 1);
      return;
    case "prev":
      pick(v, -1);
      return;
    case "filter": {
      v.filter = value;
      if (!row || !status(row, value))
        move(
          v,
          v.items.findIndex((item) => status(item, value)),
        );
      return;
    }
  }
}
function configure(v, key, value) {
  const n = Number(value),
    row = active(v);
  switch (key) {
    case "level":
    case "area":
      if (value && Number.isInteger(n) && n >= 1 && n <= (key === "level" ? 255 : 1000000))
        v.draft[key] = n;
      else v.message = "灰度差须为 1 至 255，最小面积须为 1 至 100 万的整数。";
      return;
    case "polarity":
      if (Object.hasOwn(poles, value)) v.draft.polarity = value;
      return;
    case "reference":
      if (n === -1 || v.items[n]) v.draft.reference = n;
      return;
    case "defaults":
      v.draft = { ...defaults };
      return;
    case "run": {
      if (!runDetector(v.items, v.draft)) {
        v.message = "请先重新关联缺少的原图。";
        return;
      }
      v.settings = { ...v.draft };
      v.filter = "all";
      move(v, row?.result ? v.index : v.items.findIndex((item) => item.result));
      if (!active(v)) move(v, 0);
      v.message = "批次已重算，保留人工标注。";
      return;
    }
  }
}
function inspectSelection(v, key, value) {
  const n = Number(value),
    row = active(v);
  if (!row) return;
  if (key === "overlay") v.show = !v.show;
  else if (key === "zoom") v.zoom = !v.zoom;
  else if (key === "hit" && row.result?.hits[n]) {
    v.hit = n;
    v.active = -1;
    v.drawing = false;
    v.show = true;
  } else if (row.result && imageFor(row.key)) adjust(v, row, key, value);
}

function method(view) {
  const config = view.settings;
  return (
    (config.reference === -1 ? "17 × 17 邻域均值" : "与 " + id(config.reference) + " 号图对比") +
    ` · ${poles[config.polarity]} · 灰度差 ≥ ${config.level} · 面积 ≥ ${config.area} px`
  );
}
export function batchExport(v) {
  const head = [
    "序号",
    "文件",
    "原图 SHA-256 或来源",
    "原图宽",
    "原图高",
    "分析宽",
    "分析高",
    "检测设置",
    "候选区域",
    "人工判定",
    "确认框",
    "备注",
  ];
  const rows = v.items.map((row, i) => [
    id(i),
    row.name,
    source(row),
    row.width,
    row.height,
    row.cols,
    row.rows,
    method(v),
    row.result?.count ?? "",
    decision(row),
    row.boxes.length,
    row.note,
  ]);
  return {
    name: "inspection-batch.csv",
    label: "整批结果",
    text: csvText([head, ...rows]),
    help: "每张图一行。未核对、基准和尺寸不符的图单独标记。检测列取上次运行值，人工记录独立保留。",
  };
}
export function boxExport(v) {
  const head = [
    "序号",
    "文件",
    "原图 SHA-256 或来源",
    "来源",
    "标注",
    "X",
    "Y",
    "宽度",
    "高度",
    "分析面积",
    "峰值灰度差",
    "原图宽",
    "原图高",
    "检测设置",
  ];
  const rows = v.items.flatMap((row, i) => {
    const at = (box, how, kind) => [
      id(i),
      row.name,
      source(row),
      how,
      kind,
      box.x,
      box.y,
      box.w,
      box.h,
      box.pixels ?? "",
      box.peak ?? "",
      row.width,
      row.height,
      method(v),
    ];
    return [
      ...(row.result?.hits ?? []).map((box) => at(box, "算法候选", "")),
      ...row.boxes.map((box) => at(box, box.how, types[box.kind])),
    ];
  });
  return {
    name: "inspection-regions.csv",
    label: "框坐标",
    text: rows.length ? csvText([head, ...rows]) : "",
    help: rows.length
      ? "原图像素，左上角为 (0,0)。候选按面积取前 48 个，人工框全部列出。"
      : "当前没有候选区域或人工框。",
  };
}

const btn = (key, label, val = "", attrs = "") =>
  `<button data-act="qa-${key}" data-val="${val}" ${attrs}>${label}</button>`;
const pressed = (yes) => `aria-pressed="${!!yes}"`;
const options = (rows, value) =>
  rows
    .map(
      ([key, text]) =>
        `<option value="${key}" ${String(value) === String(key) ? "selected" : ""}>${html(text)}</option>`,
    )
    .join("");
const disabled = (flag) => (flag ? "disabled" : "");
function upload(reattach = false) {
  return `<label class="qa-upload">${reattach ? "重新关联原图" : "导入图片"}<input type="file" multiple accept="image/png,image/jpeg,image/webp" aria-label="${reattach ? "重新关联原图" : "导入图片"}" data-import="${reattach ? "relink" : "parts"}"></label>`;
}
export function toolbar(pixel) {
  return `<div class="qa-top"><div class="wb-segment" aria-label="质检方式">${btn("mode", "阈值复核", "preset", pressed(!pixel))}${btn("mode", "图像批检", "pixels", pressed(pixel))}</div>${upload()}</div>`;
}
function queue(v) {
  const entries = v.items.map((row, i) => ({ row, i })).filter(({ row }) => status(row, v.filter));
  const labels = {
    all: "全部",
    waiting: "待复核",
    alert: "有候选",
    defect: "人工缺陷",
    conflict: "判定分歧",
  };
  return `<div class="ed-group">
      <div class="qa-row"><h3>图像队列</h3><span class="sub">${entries.length} / ${v.items.length}</span></div>
      <select data-act="qa-filter" aria-label="筛选图像">${options(
        Object.entries(labels).map(([key, name]) => [
          key,
          name + " " + v.items.filter((row) => status(row, key)).length,
        ]),
        v.filter,
      )}</select>
      <div class="qa-queue">${entries
        .map(({ row, i }) => {
          const src = preview(row.key, true);
          return btn(
            "index",
            `${src ? `<img alt="" src="${src}">` : "<i></i>"}<span><b>${id(i)} · ${html(row.name)}</b><small>${decision(row)} ${row.result ? "/ " + row.result.count + " 处" : ""}</small></span>`,
            i,
            `class="ed-row" ${pressed(i === v.index)} title="${html(row.name)}"`,
          );
        })
        .join("")}</div>
    </div>
    <div class="ed-group">
      <h3>检测条件</h3>
      <label>对比方式<select aria-label="对比方式" data-act="qa-reference">${options([[-1, "局部灰度"], ...v.items.map((row, i) => [i, `金样 ${id(i)} · ${row.name}`])], v.draft.reference)}</select></label>
      <p class="sub">${v.draft.reference < 0 ? "比较周围 17 × 17 像素的均值。" : "仅用于同尺寸且已对齐的图片。金样不参与统计。"}</p>
      <label>方向<select aria-label="检测方向" data-act="qa-polarity">${options(Object.entries(poles), v.draft.polarity)}</select></label>
      <label>灰度差阈值<input type="number" aria-label="灰度差阈值" min="1" max="255" data-act="qa-level" value="${v.draft.level}"></label>
      <label>最小面积 / px<input type="number" aria-label="最小面积" min="1" max="1000000" data-act="qa-area" value="${v.draft.area}"></label>
      ${btn("run", "重算整批", "", 'class="primary" ' + disabled(unavailable(v)))}
      ${btn("defaults", "恢复默认参数")}
    </div>`;
}
function properties(v, row, stats) {
  const detail = () => {
    const selected = current(v, row);
    const data = selected ?? candidate(v, row);
    if (!row.result)
      return `<div class="ed-group"><h3>${decision(row)}</h3><p>${row.reference ? "基准图仅用于差分。" : "请更换同尺寸的金样，或者改用局部灰度。"}</p></div>`;
    const editable = !!imageFor(row.key);
    const guide = data
      ? `<p class="sub">候选 ${v.hit + 1}　${data.w} × ${data.h} px<br>峰值差 ${data.peak}　区域 ${data.pixels} px</p>`
      : '<p class="sub">可在图中标出漏检位置。</p>';
    return `<div class="ed-group">
      <div class="qa-row"><h3>人工复核</h3><span class="sub">${decision(row)}</span></div>
      <label>缺陷类型<select aria-label="缺陷类型" data-act="qa-kind" ${disabled(!editable)}>${options(
        types.map((k, i) => [i, k]),
        v.kind,
      )}</select></label>
      ${
        selected
          ? `<div class="qa-coords">${[
              ["x", "X"],
              ["y", "Y"],
              ["w", "宽"],
              ["h", "高"],
            ]
              .map(
                ([key, label]) =>
                  `<label>${label}<input type="number" aria-label="复核框${label}" data-act="qa-${key}" value="${selected[key]}" ${disabled(!editable)}></label>`,
              )
              .join("")}</div>${btn("remove", "删除此框", "", disabled(!editable))}`
          : guide
      }
      <div>${row.boxes.map((box, i) => btn("box", `${i + 1}　${types[box.kind]}<small>${box.w} × ${box.h}</small>`, i, `class="ed-row" ${pressed(i === v.active)}`)).join("")}</div>
      <label>复核备注<textarea aria-label="复核备注" data-act="qa-note" maxlength="180" rows="2" placeholder="记录部位、返工建议" ${disabled(!editable)}>${html(row.note)}</textarea></label>
    </div>`;
  };
  return `<div class="ed-group">
      <div class="qa-row"><h3>整批进度</h3><b class="num">${stats.checked} / ${stats.total}</b></div>
      <progress class="qa-progress" max="${Math.max(1, stats.total)}" value="${stats.checked}" aria-label="已复核图像"></progress>
      <div class="qa-row sub"><span>有候选 ${stats.flagged}</span><span>待复核 ${stats.waiting}</span></div>
      ${stats.excluded ? `<span class="warn">另有 ${stats.excluded} 张尺寸不符</span>` : ""}
      ${btn("filter", "只看判定分歧 " + (stats.fn + stats.fp), v.filter === "conflict" ? "all" : "conflict", pressed(v.filter === "conflict"))}
    </div>${row ? detail() : ""}`;
}

function stage(v, row) {
  if (!imageFor(row.key))
    return `<div class="qa-missing">原图仅在导入时读取。已保留检测结果和标注，请按摘要重新关联原图。${upload(true)}</div>`;
  const hit = candidate(v, row),
    picked = current(v, row);
  const width = row.width,
    height = row.height;
  const center = picked ?? hit;
  const focusScale = center ? Math.min(width / center.w, height / center.h) * 0.45 : 2.5;
  const zoom = v.zoom ? Math.round(Math.max(2, Math.min(12, focusScale)) * 10) / 10 : 1;
  const scale = (n, max) => Math.min(Math.max(0, n - max / (2 * zoom)), max - max / zoom);
  const vx = scale(center ? center.x + center.w / 2 : width / 2, width);
  const vy = scale(center ? center.y + center.h / 2 : height / 2, height);
  const viewbox = [vx, vy, width / zoom, height / zoom].join(" ");
  const rect = (box, i, mode) => {
    const focus = mode === "box" ? i === v.active : !picked && i === v.hit;
    return `<rect data-region="${mode}" data-ix="${i}" x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" stroke="${mode === "box" ? "#65ffbf" : "#ffaf48"}" stroke-width="${focus ? 3 : 1.6}" fill="${focus ? "#ffffff1c" : "transparent"}" vector-effect="non-scaling-stroke"/>`;
  };
  return `<div class="qa-image" data-draw="${v.drawing}">
    <svg viewBox="${viewbox}" role="group" tabindex="0" aria-label="原图与检测框，方向键微调选中框，Delete 删除">
      <image width="${width}" height="${height}" data-managed="qa-${html(row.key)}"/>
      ${v.show ? (row.result?.hits ?? []).map((box, i) => rect(box, i, "hit")).join("") : ""}
      ${row.boxes.map((box, i) => rect(box, i, "box")).join("")}
      <rect class="qa-preview" stroke="#88fff1" vector-effect="non-scaling-stroke" fill="#28e0ae30" stroke-width="2" width="0" height="0"/>
    </svg>
    <span class="qa-stamp">${width} × ${height}　${zoom}×</span>
    </div>`;
}

function canvas(v, row) {
  if (!row)
    return `<div class="qa-missing">队列中没有符合条件的图像。${btn("filter", "查看全部", "all")}</div>`;
  const pane = stage(v, row);
  const disabledFlag = disabled(!imageFor(row.key));
  const overlay = disabledFlag || disabled(!row.result?.count);
  return `<div class="qa-row qa-line">
     <b title="${html(row.name)}">${id(v.index)} / ${v.items.length}　${html(row.name)}</b><span class="sub">${decision(row)}</span>
     ${btn("prev", "上一张")}${btn("next", "下一张")}
    </div>
    ${pane}
    <div class="qa-row">
     ${
       row.result
         ? `
     <select data-act="qa-hit" aria-label="算法候选区域" ${disabled(!row.result.hits.length)}>
       ${
         row.result.hits.length
           ? options(
               row.result.hits.map((b, i) => [i, `候选 ${i + 1} · ${b.pixels} px`]),
               v.hit,
             )
           : "<option>无候选</option>"
       }
     </select>
     ${btn("accept", "确认缺陷", "", `class="primary" ${disabled(!!current(v, row) || !candidate(v, row))} ${disabledFlag}`)}
     ${btn("good", row.good ? "撤回良品" : "判为良品", "", pressed(row.good) + " " + disabled(row.boxes.length > 0) + " " + disabledFlag)}`
         : ""
     }
     </div>
     <div class="qa-row">
       ${row.result ? btn("draw", v.drawing ? "取消画框" : "手动画框", "", pressed(v.drawing) + " " + disabledFlag) : ""}
       ${btn("overlay", "显示候选", "", pressed(v.show) + " " + overlay)}${btn("zoom", v.zoom ? "还原" : "放大", "", pressed(v.zoom) + " " + disabledFlag)}
       <span class="sub">${v.drawing ? "在图内拖出矩形，或按 Enter 在中心添加。" : "橙色为候选，绿色为人工确认。"}</span>
     </div>
     ${row.result?.count > row.result?.hits.length ? '<p class="sub">候选较多，图中按面积显示前 48 个。</p>' : ""}`;
}
function notice(v, stats) {
  if (unavailable(v)) return "待关联原图";
  if (pending(v)) return "参数已修改，请重算整批";
  if (stats.excluded) return String(stats.excluded) + " 张尺寸不符";
  if (!stats.total) return "没有可对比的图像，请更换金样或使用局部灰度";
  return "";
}
export function batchView(v) {
  const row = active(v),
    stats = inspectBatch(v);
  const summary = `已复核 ${stats.checked}/${stats.total} 张，${stats.checked ? `人工缺陷 ${stats.defects} 张，漏检 ${stats.fn} 张，误拦 ${stats.fp} 张` : `共 ${stats.flagged} 张有候选，待人工确认`}`;
  const warning = notice(v, stats);
  const tone = stats.fp || stats.fn ? "bad" : "ok";
  const context = method(v);
  const data = v.items
    .map(
      (item, i) =>
        `<tr><td>${id(i)} · ${html(item.name)}<br><code class="sub">${html(source(item).slice(0, 12))}</code></td><td>${item.cols}×${item.rows}</td><td>${item.result?.count ?? "—"}</td><td>${decision(item)}</td></tr>`,
    )
    .join("");
  return {
    left: queue(v),
    right: properties(v, row, stats),
    html: `<section class="qa-work">
      ${toolbar(true)}
      <div class="qa-row sub">${v.items[0].key.startsWith("sample-") ? "合成试片 · " : ""}${context}${unavailable(v) && row && imageFor(row.key) ? upload(true) : ""}</div>
      <p role="status" class="warn" ${warning || v.message ? "" : "hidden"}>${html(v.message || warning)}</p>
      ${canvas(v, row)}
      <p class="sub">原图保留在本次打开的页面，重新进入可按摘要关联。新导入会替换当前批次，旧记录可撤销或提前保存为节点。</p>
    </section>`,
    evidence: `<p>${context}。灰度取邻域基准或已对齐的金样，按差值筛选像素，用八连通域计算候选框。分析长边至多 1024 px，透明区按白底处理。框的位置与宽高按解码后的原图像素记录，面积按工作网格计。</p><p>${summary}。${stats.checked ? `确认检出 ${stats.hit} 张，确认无异常 ${stats.clear} 张。` : ""}仅比较已复核的整图与是否出现候选，人工标注可能受候选提示影响，不能代替独立质量检验。</p><div class="scroll"><table><thead><tr><th>原件 / 摘要前缀</th><th>分析网格</th><th>候选</th><th>人工</th></tr></thead><tbody>${data}</tbody></table></div>`,
    verdict: warning ? `${warning}。${summary}` : summary,
    facts: [
      ["有候选", stats.flagged + " 张"],
      ["已复核", stats.checked + " / " + stats.total],
      ["判定一致", stats.checked ? stats.agree + " 张" : "待复核"],
      ["漏检 / 误拦", stats.checked ? stats.fn + " / " + stats.fp : "待复核"],
    ],
    tone: warning || stats.waiting || !stats.total ? "warn" : tone,
    handoff: `图像批检 · ${context}\n${summary}。${warning}\n${v.items.map((item, i) => `${id(i)} ${item.name} · ${decision(item)} · ${item.boxes.length} 框 ${item.note}`).join("\n")}\n未复核样本需人工确认。分歧按整图统计，需独立复验。`,
  };
}

const observed = new WeakMap();
export function bindBatch(body, s, send) {
  const svg = body.querySelector(".qa-image svg");
  if (!svg) return;
  const image = svg.querySelector("image");
  const src = preview(active(s.scan).key);
  if (image.getAttribute("href") !== src) image.setAttribute("href", src);
  if (innerWidth < 516 && document.activeElement?.matches("[data-act=qa-index]"))
    svg.scrollIntoView({ block: "nearest" });
  if (observed.has(svg)) {
    observed.get(svg).state = s;
    return;
  }
  const local = { state: s };
  observed.set(svg, local);
  svg.addEventListener("keydown", (event) => {
    const v = local.state.scan,
      row = active(v);
    if (!row?.result) return;
    const box = current(v, row);
    if (event.key === "Escape" && v.drawing) send("qa-draw");
    if (event.key === "Enter" && v.drawing)
      send("qa-new-rect", [row.width * 0.4, row.height * 0.4, row.width * 0.2, row.height * 0.2]);
    if (!box) return;
    if (event.key === "Delete") {
      send("qa-remove");
      return;
    }
    const shifts = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (!Object.hasOwn(shifts, event.key)) return;
    event.preventDefault();
    const [dx, dy] = shifts[event.key],
      step = event.shiftKey ? 10 : 1;
    send("qa-move", [box.x + dx * step, box.y + dy * step]);
  });
  svg.addEventListener("pointerdown", (event) => {
    const view = local.state.scan,
      row = active(view);
    if (!event.isPrimary || event.button !== 0 || !row?.result) return;
    const matrix = svg.getScreenCTM().inverse();
    const toPixel = (evt) => new DOMPoint(evt.clientX, evt.clientY).matrixTransform(matrix);
    const first = toPixel(event);
    if (first.x < 0 || first.y < 0 || first.x > row.width || first.y > row.height) return;
    svg.focus({ preventScroll: true });
    let start;
    if (!view.drawing) {
      const area = event.target.closest("[data-region]");
      if (!area) return;
      const region = area.dataset.region;
      if (region === "hit") {
        send("qa-hit", area.dataset.ix);
        return;
      }
      send("qa-box", area.dataset.ix);
      start = current(view, row);
      if (!start) return;
    }
    const box = svg.querySelector(".qa-preview");
    svg.setPointerCapture(event.pointerId);
    const drag = (evt) => {
      const point = toPixel(evt);
      let rect;
      if (start) {
        rect = [
          Math.min(row.width - start.w, Math.max(0, start.x + point.x - first.x)),
          Math.min(row.height - start.h, Math.max(0, start.y + point.y - first.y)),
          start.w,
          start.h,
        ];
      } else {
        const x = Math.max(0, Math.min(row.width, point.x)),
          y = Math.max(0, Math.min(row.height, point.y));
        rect = [
          Math.min(first.x, x),
          Math.min(first.y, y),
          Math.abs(x - first.x),
          Math.abs(y - first.y),
        ];
      }
      ["x", "y", "width", "height"].forEach((key, i) => box.setAttribute(key, rect[i]));
      return rect;
    };
    const end = (evt) => {
      if (evt.pointerId !== event.pointerId) return;
      const rect = drag(evt);
      if (start) send("qa-move", rect.slice(0, 2));
      else if (rect[2] >= 1 && rect[3] >= 1) send("qa-new-rect", rect);
    };
    svg.addEventListener("pointermove", drag);
    svg.addEventListener("pointerup", end);
    svg.addEventListener(
      "lostpointercapture",
      () => {
        svg.removeEventListener("pointermove", drag);
        svg.removeEventListener("pointerup", end);
        box.setAttribute("width", "0");
        box.setAttribute("height", "0");
      },
      { once: true },
    );
  });
}

export const batchStyles = `
.qa-top,.qa-row{display:flex;align-items:center;flex-wrap:wrap;gap:6px;min-width:0}
.qa-top{justify-content:space-between;margin-bottom:10px}
.qa-work .qa-top{margin:0}
.qa-top .wb-segment button,.qa-work button{padding-inline:9px}
.qa-upload{display:inline-flex;align-items:center;justify-content:center;position:relative;cursor:pointer;color:var(--ink);font-size:13px;font-weight:550;min-height:34px;padding:4px 11px;border-radius:6px;border:1px solid var(--line);background:var(--paper);overflow:hidden}
.qa-upload:hover{background:var(--soft)}
.qa-upload:focus-within{outline:2px solid var(--accent);outline-offset:1px}
.qa-upload input[type=file]{position:absolute;opacity:0;inset:0;width:100%;height:100%;cursor:pointer;padding:0;min-height:0}
.qa-upload input[type=file]::file-selector-button{cursor:pointer}
.qa-work{display:grid;gap:10px;grid-template-columns:minmax(0,1fr);font-size:13px}
.qa-work .qa-row>select{max-width:100%}
.qa-row h3,.qa-row>b{margin-right:auto}
.qa-line{min-width:0}
.qa-line b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:75%}
.qa-queue{display:grid;gap:3px;grid-template-columns:minmax(0,1fr)}
.qa-queue .ed-row{display:grid;grid-template-columns:34px minmax(0,1fr);gap:6px;padding:7px 5px;min-width:0;line-height:1.35}
.qa-queue :is(img,i){object-fit:cover;width:34px;height:34px;border-radius:4px;background:var(--soft)}
.qa-queue span,.qa-queue b,.qa-queue small{display:block;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.qa-queue b{font-size:12px;font-weight:550}
.qa-queue small{margin-top:3px;font-size:11px}
.qa-queue .ed-row[aria-pressed=true]{box-shadow:inset 2px 0 var(--accent)}
.wb-grid[data-editor="8"] .ed-group label:has([data-act^=qa-]){display:grid;gap:3px;grid-template-columns:minmax(0,1fr);color:var(--muted)}
.qa-coords{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}
.qa-progress{appearance:none;width:100%;height:5px;background:var(--line);color:var(--good);border:0;border-radius:8px;overflow:hidden}
.qa-progress::-webkit-progress-bar{background:var(--line)}
.qa-progress::-webkit-progress-value{background:var(--good)}
.qa-image,.qa-missing{position:relative;overflow:hidden;min-height:clamp(260px,100dvh - 345px,700px);border-radius:6px;background:#14191c}
.qa-missing{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;background:var(--soft)}
.qa-image svg{position:absolute;width:100%;height:100%;inset:0;display:block;touch-action:pan-y;user-select:none}
.qa-image svg:focus-visible{outline-offset:-4px;outline:2px solid #fff}
.qa-image [data-region]{cursor:pointer}
.qa-image [data-region=box]{cursor:move;touch-action:none}
.qa-image[data-draw=true] svg,.qa-image[data-draw=true] [data-region]{cursor:crosshair;touch-action:none}
.qa-stamp{position:absolute;bottom:9px;left:9px;background:#0f171bcb;color:#fff;font:12px var(--mono);pointer-events:none;border-radius:4px;padding:4px 6px}
@container work (max-width:510px){
  .qa-image,.qa-missing{min-height:clamp(210px,74cqw,365px)}
  .qa-work button,.qa-top .wb-segment button{padding-inline:6px}
  .qa-work .qa-row>select{max-width:44%;font-size:12px}
  .qa-work .qa-row{gap:5px}
}
`;
