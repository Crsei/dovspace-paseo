import imageHashes from "./r8-images.json" with { type: "json" };

import {
  toolbar,
  batchView,
  batchAction,
  bindBatch,
  batchStyles,
  batchExport,
  boxExport,
} from "./r8-batch.mjs";
import { readBatch, clearImageUrl } from "./r8-pixels.mjs";

const cases = ["批次 P16 · 12 件", "P16 · 12 号缺真值", "P17 · 05 号同名替换"];
const cells = { tp: "检出", fn: "漏检", fp: "误拦", tn: "放行", na: "待核对" };
const scores = [96, 88, 74, 63, 52, 67, 54, 49, 41, 23, 18, 7];
const truth = ["边缘裂纹", "接触面划痕", "外圈裂纹", "孔壁崩边", "局部点蚀"];
const defects = [
  "M17 43l8 2 3 5 7 -2 4 4",
  "M90 22l-25 18M86 21L73 31",
  "M75 104l-5 -6 2 -6 -4 -5",
  "M41 33l5 -4 3 4 -3 5 -5 -5Z",
  "M80 85l3 -1.5 2 2 -2 2.5 -3 -1Z",
];
const marks = [
  [27, 47],
  [78, 30],
  [72, 97],
  [45, 33],
  [82, 86],
];
const unit = (n) => (n === null ? "未配对" : (n / 100).toFixed(2));
function inspect(s) {
  return scores.map((score, i) => {
    const id = String(i + 1).padStart(2, "0");
    const stale = s.caseIndex === 2 && i === 4;
    const missing = (s.caseIndex === 1 && i === 11) || stale;
    const flag = score >= s.threshold;
    let key = "na";
    if (!missing && i < truth.length) key = flag ? "tp" : "fn";
    if (!missing && i >= truth.length) key = flag ? "fp" : "tn";
    return {
      id,
      i,
      score: stale ? null : score,
      key,
      stale,
      tagged: !!s.tags?.[id],
      batch: stale ? "P17" : "P16",
      label: missing ? "未核验" : (truth[i] ?? "良品"),
      changed: !missing && flag !== score >= 60,
    };
  });
}
function matches(x, filter) {
  if (filter === "all") return true;
  if (filter === "tagged") return x.tagged;
  if (filter === "changes") return x.changed;
  return filter === x.key;
}

function sampleImage(x, large = false, zoom, overlay) {
  const [mx, my] = marks[x.i] ?? [76, 80];
  const id = `part${large ? "big" : "sm"}${x.id}`;
  const angle = x.i * 31;
  const tick = Array.from(
    { length: 24 },
    (_, j) => `<path d="M60 16v${j % 3 ? 2 : 4}" transform="rotate(${j * 15} 60 60)"/>`,
  ).join("");
  const focus = zoom ? `${zoom[0] - 23} ${zoom[1] - 23} 46 46` : "0 0 120 120";
  const fault = x.i < truth.length && !x.stale;
  const stain = fault
    ? `<path d="${defects[x.i]}" fill="${x.i > 2 ? "#573020" : "none"}" stroke="#622e24" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>`
    : "";
  return `<svg aria-hidden="true" class="plot" viewBox="${focus}">
    <defs>
      <linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1" gradientTransform="rotate(${angle} .5 .5)">
        <stop stop-color="#607783"/><stop offset=".26" stop-color="#c6d8e0"/><stop offset=".44" stop-color="#f5fcff"/><stop offset=".64" stop-color="#95aeba"/><stop offset=".82" stop-color="#c3d0d5"/><stop offset="1" stop-color="#758a94"/>
      </linearGradient>
      <pattern id="${id}grid" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M10 0H0V10" fill="none" stroke="#37505e" stroke-width=".55"/></pattern>
    </defs>
    <path d="M0 0H120V120H0Z" fill="#122833"/>
    <path d="M0 0H120V120H0Z" fill="url(#${id}grid)"/>
    <circle cx="60" cy="62.4" r="45" fill="#060e17"/>
    <circle cx="60" cy="60" r="45" fill="url(#${id})" stroke="#e4edf0" stroke-width=".8"/>
    <g stroke="#526672" stroke-width=".7">${tick}</g>
    <g fill="none" stroke="#455d68" stroke-width=".6">
      <circle cx="60" cy="60" r="40"/><circle cx="60" cy="60" r="24"/><circle cx="60" cy="60" r="22"/>
      <circle cx="60" cy="60" r="30" stroke-opacity=".34"/><circle cx="60" cy="60" r="33" stroke-opacity=".3"/>
    </g>
    <circle cx="60" cy="60" r="17" stroke="#c7d7de" stroke-width="2" fill="#142a35"/>
    <g fill="#203640" stroke="#edf6fa" stroke-width="1">
      ${Array.from({ length: 6 }, (_, j) => `<circle cx="60" cy="28" r="4.8" transform="rotate(${j * 60 + 30} 60 60)"/>`).join("")}
    </g>
    <path d="M55 33h10v3H55Z" fill="#637781" transform="rotate(${angle} 60 60)"/>
    ${stain}
    ${large && fault && overlay ? `<path class="r8-mark" d="M-4 -10h-6v6m0 8v6h6m8 0h6v-6m0 -8v-6h-6" transform="translate(${mx} ${my})" fill="none" stroke="#ffe266" stroke-width="1.5"/>` : ""}
    <path d="M6 15V6H15 M105 6H114V15 M114 105V114H105 M15 114H6V105" fill="none" stroke="#a7ccd6" stroke-width="1"/>
  </svg>`;
}
// Immutable source images exclude the live zoom and defect annotations.
export function specimenImages() {
  const reference = inspect({ caseIndex: 0, threshold: 60 });
  const replaced = inspect({ caseIndex: 2, threshold: 60 }).find((x) => x.stale);
  return Object.fromEntries(
    [...reference, replaced].map((x) => [x.batch + "/" + x.id, sampleImage(x)]),
  );
}
const labels = ["待复查", "裂纹", "划痕", "崩边", "点蚀", "无缺陷", "需补图"];
function origin(s) {
  return s.caseIndex === 2 && s.selected === "05" ? [60, 60] : (marks[+s.selected - 1] ?? [60, 60]);
}
function coordinates(s) {
  const [x, y] = origin(s);
  return s.tags[s.selected] ?? { x, y, kind: 0 };
}
function selection(x, s) {
  if (!x) return '<div class="r8-empty">暂无符合条件的试件，选择「全部」返回。</div>';
  const missing = x.stale ? "同名换图" : "缺真值";
  const label = x.key === "na" ? missing : x.label;
  const zoomHint = s.zoom ? "2.6× · 拖动平移" : "1×";
  const zoomAction = s.zoom ? "方向键移动，点击还原" : "点击放大";
  const comparison = x.stale
    ? "新图无匹配分数"
    : unit(x.score) + (x.score >= s.threshold ? " ≥ " : " &lt; ") + unit(s.threshold);
  const tag = s.tags[x.id];
  const tagSvg = tag
    ? `<g class="r8-pin" transform="translate(${tag.x} ${tag.y}) scale(${s.zoom ? 0.6 : 1})"><circle r="4" stroke="#12334d" stroke-width="1.6" fill="#5ee6e6" fill-opacity=".24"/><path d="M-7 0H7M0 -7V7" stroke="#bffff9" stroke-width="1"/></g>`
    : "";
  return `<div class="r8-inspect">
    <div class="r8-bar">
      <b>${x.batch} / ${x.id}　${label}</b>
      <button data-act="overlay" aria-pressed="${s.overlay}" ${!x.stale && marks[x.i] ? "" : "disabled"}>缺陷框</button>
      <button data-act="zoom">${s.zoom ? "全图" : "放大"}</button>
      <button data-act="annotate" aria-pressed="${s.marking}">定位标注</button>
    </div>
    <div class="r8-screen" data-marking="${s.marking}">
      <button class="r8-photo" aria-label="${s.marking ? "点选标注位置，方向键微调" : zoomAction}试件图像" aria-pressed="${!!s.zoom}">${sampleImage(x, true, s.zoom, s.overlay).replace("</svg>", tagSvg + "</svg>")}</button>
      <span>${s.marking ? "点击或拖动十字标记，方向键微调" : zoomHint}</span>
    </div>
    <div class="r8-bar">
      <span>分数 ${comparison}　<b class="${["fn", "fp"].includes(x.key) ? "bad" : ""}">${cells[x.key]}</b></span>
      <button data-act="flag" aria-pressed="${!!tag}">${tag ? "取消复查" : "标记复查"}</button>
    </div>
  </div>`;
}

const mounted = new WeakMap();
// Keep handlers bound to the current model after undo or a draft restore.
function lens(root, s, send) {
  const photo = root.querySelector(".r8-photo");
  if (!photo) return;
  const initial = mounted.get(photo);
  if (initial) {
    initial.state = s;
    return;
  }
  const model = { state: s };
  mounted.set(photo, model);
  let dragged = false;
  const point = (event) =>
    new DOMPoint(event.clientX, event.clientY).matrixTransform(
      photo.firstElementChild.getScreenCTM().inverse(),
    );
  const place = (event) => {
    const pt = point(event);
    if (pt.x >= 0 && pt.x <= 120 && pt.y >= 0 && pt.y <= 120) send("place", [pt.x, pt.y]);
  };
  photo.addEventListener("click", (event) => {
    if (dragged && event.detail) return;
    if (model.state.marking) {
      if (event.detail) place(event);
      else {
        const { x, y } = coordinates(model.state);
        send("place", [x, y]);
      }
      return;
    }
    if (model.state.zoom || !event.detail) return send("zoom");
    const pt = point(event);
    send("pan", [pt.x, pt.y]);
  });
  photo.addEventListener("keydown", (event) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
      event.key
    ];
    const { zoom, marking } = model.state;
    if (d && (marking || zoom)) {
      event.preventDefault();
      if (marking) {
        const { x, y } = coordinates(model.state);
        send("place", [x + d[0], y + d[1]]);
      } else send("pan", [zoom[0] + 4 * d[0], zoom[1] + 4 * d[1]]);
    }
  });
  photo.addEventListener("pointerdown", (event) => {
    dragged = false;
    const { zoom, marking } = model.state;
    if ((!zoom && !marking) || !event.isPrimary || event.button !== 0) return;
    photo.setPointerCapture(event.pointerId);
    const [x, y] = zoom ?? [0, 0],
      scale = photo.firstElementChild.getScreenCTM().a;
    const drag = (next) => {
      if (next.pointerId !== event.pointerId) return;
      const dx = event.clientX - next.clientX,
        dy = event.clientY - next.clientY;
      if (Math.hypot(dx, dy) > 3) dragged = true;
      if (dragged) {
        if (marking) place(next);
        else send("pan", [x + dx / scale, y + dy / scale]);
      }
    };
    photo.addEventListener("pointermove", drag);
    photo.addEventListener(
      "lostpointercapture",
      () => photo.removeEventListener("pointermove", drag),
      { once: true },
    );
  });
}
function adjustPhoto(s, key, value) {
  if (!s.selected) return;
  if (key === "overlay") s.overlay = !s.overlay;
  if (key === "annotate") s.marking = !s.marking;
  if (key === "zoom") {
    const { x, y } = coordinates(s);
    s.zoom = s.zoom ? null : [x, y].map((v) => Math.max(23, Math.min(97, v)));
    s.marking = false;
  }
  if (key === "pan") {
    const pt = value.split(",").map(Number);
    if (pt.length === 2 && pt.every(Number.isFinite))
      s.zoom = pt.map((n) => Math.max(23, Math.min(97, n)));
  }
  editTag(s, key, value);
}
function editTag(s, key, value) {
  if (key === "flag" && s.tags[s.selected]) {
    delete s.tags[s.selected];
    s.marking = false;
    return;
  }
  const tag = coordinates(s);
  if (key === "place") {
    const pt = value.split(",").map(Number);
    if (pt.length !== 2 || !pt.every(Number.isFinite)) return;
    [tag.x, tag.y] = pt.map((n) => Math.round(Math.max(0, Math.min(120, n))));
  } else if (key === "x" || key === "y") {
    if (!value || !Number.isInteger(+value) || +value < 0 || +value > 120) return;
    tag[key] = +value;
  } else if (key === "kind" && labels[+value]) tag.kind = +value;
  else if (key !== "flag") return;
  s.tags[s.selected] = tag;
}
function matrix(counts, s) {
  function cell(key) {
    return `<button data-act="filter" data-val="${key}" data-kind="${key}" aria-pressed="${s.filter === key}"><span>${cells[key]}</span><b class="num">${counts[key]}</b></button>`;
  }
  return `<div class="r8-matrix">
   <small>真值</small><small>送复检</small><small>放行</small>
   <span>缺陷</span>${cell("tp")}${cell("fn")}
   <span>良品</span>${cell("fp")}${cell("tn")}
 </div>`;
}

function threshold(s, key, value) {
  if (key === "level" && value && +value >= 0 && +value <= 1)
    s.threshold = Math.round(+value * 100);

  if (key === "threshold" && Number.isInteger(+value) && +value >= 0 && +value <= 100)
    s.threshold = +value;
}

export default {
  title: "缺陷复检台",
  question: "少漏一件缺陷品，复检台要多拦几件良品？",
  source: "合成试件 / 本地批检",
  instruction:
    "点「图像批检」试跑五张样片，或导入自己的图片并复核缺陷框。在「阈值复核」中对比 0.60 和 0.50 两档判定。",
  material:
    "点击「图像批检」试跑 5 张合成试片，或导入 1 至 40 张静态 PNG、JPEG 或 WebP（每张不超过 48 MiB、4800 万像素）。按灰度差和相邻区域检测后，点「确认缺陷」或自行画框。重开页面保留结果与标注，需重新选择原图以按摘要关联。阈值复核中的 P16 分数来自教学样例，独立检验应使用另一批材料。",
  cases,
  init(caseIndex = 0) {
    return {
      caseIndex,
      threshold: 60,
      filter: "all",
      selected: caseIndex === 1 ? "12" : "05",
      zoom: null,
      overlay: true,
      tags: {},
      marking: false,
    };
  },
  setup(body, s, send) {
    if (s.pixel) bindBatch(body, s, send);
    else lens(body, s, send);
  },
  leave: clearImageUrl,
  readFiles: readBatch,
  materialName: (s) =>
    s.pixel
      ? (s.scan.items[0].key.startsWith("sample-") ? "合成试片" : "本地批检") +
        " · " +
        s.scan.items.length +
        " 张"
      : cases[s.caseIndex],
  outputs(s) {
    return s.pixel ? [boxExport(s.scan)] : [];
  },
  dirty: (s) => Object.keys(s.tags).length > 0 || !!s.scan,
  export(s) {
    if (s.pixel) return batchExport(s.scan);
    const rows = inspect(s).map((x) => {
      const ref = x.batch + "/" + x.id;
      const tag = s.tags[x.id];
      const route = { na: "隔离", tp: "送复检", fp: "送复检", fn: "放行", tn: "放行" }[x.key];
      return [
        ref,
        imageHashes[ref],
        x.label,
        unit(x.score),
        unit(s.threshold),
        cells[x.key],
        x.changed ? "变化" : "",
        tag ? "复查" : "",
        tag ? labels[tag.kind] : "",
        tag?.x ?? "",
        tag?.y ?? "",
        route,
      ].join(",");
    });
    return {
      name: `inspection-${s.threshold}.csv`,
      text: [
        "试件,图像 SHA-256,真值 L3,教学分数,阈值,判定,相对 0.60,人工标记,复查标签,标记 X,标记 Y,模拟去向",
        ...rows,
      ].join("\n"),
      help: "在表格中按模拟去向筛选复检队列。人工标记仅供回查，不改判定。缺真值或换图的试件单独隔离。",
    };
  },
  act(s, key, value) {
    if (key.startsWith("qa-")) return batchAction(s, key, value);
    if (["pan", "zoom", "overlay", "flag", "place", "annotate", "kind", "x", "y"].includes(key)) {
      adjustPhoto(s, key, value);
      if (s.filter !== "tagged" || key !== "flag") return;
    }
    const previous = s.selected;
    threshold(s, key, value);
    if (key === "filter" && ["all", "changes", "tagged", ...Object.keys(cells)].includes(value))
      s.filter = s.filter === value && Object.hasOwn(cells, value) ? "all" : value;
    if (key === "part" && scores.some((_, i) => +value === i + 1)) s.selected = value;
    const visible = inspect(s).filter((x) => matches(x, s.filter));
    if (!visible.some((x) => x.id === s.selected)) s.selected = visible[0]?.id ?? "";
    if (s.selected !== previous) {
      s.zoom = null;
      s.marking = false;
    }
  },
  view(s) {
    if (s.pixel) return batchView(s.scan);
    const rows = inspect(s),
      filterRows = rows.filter((x) => matches(x, s.filter));
    const selected = filterRows.find((x) => x.id === s.selected);
    const counts = Object.fromEntries(
      Object.keys(cells).map((k) => [k, rows.filter((x) => x.key === k).length]),
    );
    const changed = rows.filter((x) => x.changed);
    const queue = rows.filter((x) => x.key === "tp" || x.key === "fp");
    const goal = counts.fn === 0 && counts.fp <= 2;
    const summary = `漏检 ${counts.fn} · 误拦 ${counts.fp} · 复检 ${queue.length} 件`;
    const issue = ["", "12 号未标注，不能判断全批", "05 号跨批次，拒绝复用真值和分数"][s.caseIndex];
    const grade = goal ? "ok" : "bad";
    const next = goal
      ? "请在未参与阈值选择的新批次复验，不据此上线。"
      : "请回查漏检与误拦件，调整后更换未使用的批次再验证。";
    const decision =
      issue || (goal ? "符合本批条件，需独立批次复核" : "不满足零漏检和至多两件误拦的要求");
    const current = coordinates(s);
    const flagged = Object.keys(s.tags);
    const objectLabel = (x) => {
      if (x.tagged) return "已标记";
      return x.changed ? "判定变化" : x.label;
    };
    const left = `<div class="ed-group">
      <div class="r8-bar"><h3>试件队列</h3><span class="sub">${filterRows.length} / 12</span></div>
      <select data-act="filter" aria-label="筛选试件">${Object.entries({
        all: "全部 12",
        changes: "判定变化 " + changed.length,
        tagged: "人工复查 " + flagged.length,
        ...Object.fromEntries(
          Object.entries(cells).map(([k, name]) => [k, name + " " + counts[k]]),
        ),
      })
        .map(
          ([id, name]) =>
            `<option value="${id}" ${s.filter === id ? "selected" : ""}>${name}</option>`,
        )
        .join("")}</select>
      <div class="r8-list">${filterRows.map((x) => `<button class="ed-row" data-act="part" data-val="${x.id}" data-kind="${x.key}" aria-pressed="${s.selected === x.id}" aria-label="${x.batch} 试件 ${x.id}，分数 ${unit(x.score)}，${cells[x.key]}${x.tagged ? "，已标记复查" : ""}">${sampleImage(x)}<span>${x.id} · ${unit(x.score)}<small>${objectLabel(x)}</small></span><span>${cells[x.key]}</span></button>`).join("")}</div></div>`;
    const right = `${
      !selected
        ? ""
        : `<div class="ed-group r8-review">
      <div class="r8-bar"><h3>人工标注 · ${selected.id}</h3><span class="sub">${selected.tagged ? "已标记" : "待标记"}</span></div>
      <select data-act="kind" aria-label="复查标签">${labels.map((label, index) => `<option value="${index}" ${index === current.kind ? "selected" : ""}>${label}</option>`).join("")}</select>
      <div class="ed-line">${["x", "y"].map((key) => `<label>${key.toUpperCase()} <input aria-label="标记 ${key.toUpperCase()}" type="number" min="0" max="120" data-act="${key}" value="${current[key]}"></label>`).join("")}</div>
      <p class="sub">120 × 120 · 修改即标记</p>
    </div>`
    }
    <div class="ed-group r8-tune">
      <div class="r8-bar"><h3>复检阈值</h3><input type="number" aria-label="阈值数值" data-act="level" min="0" max="1" step=".01" value="${unit(s.threshold)}"></div>
      <input type="range" aria-label="复检阈值" id="r8-criterion" data-act="threshold" min="0" max="100" step="1" value="${s.threshold}" aria-valuetext="${unit(s.threshold)}">
      <div class="wb-segment">${[60, 50].map((x) => `<button data-act="threshold" data-val="${x}" aria-pressed="${s.threshold === x}">${x === 60 ? "基准" : "候选"} ${unit(x)}</button>`).join("")}</div>
    </div>
    <div class="ed-group">
      <div class="r8-bar"><h3>判定分布</h3><span class="sub">已标注 ${12 - counts.na} / 12</span></div>
      ${matrix(counts, s)}
      <p class="sub">目标　零漏检，误拦不超过 2 件</p>
    </div>`;
    const names = (xs) => xs.map((x) => x.id).join("、") || "无";
    const evidence = `<p>批次 P16，标注版 L3。分数由教学样本预设，未运行视觉模型。复检数量只包含可核验样本。样件下方为原始 SVG 缩略图的 SHA-256 前 12 位。</p>
     ${s.caseIndex === 2 ? `<p class="warn">P16/05 原图 ${imageHashes["P16/05"].slice(0, 12)} 已被同名 P17/05 替换。新图没有匹配分数和真值。</p>` : ""}
     <table><thead><tr><th>样件</th><th>真值</th><th>分数</th><th>判定</th></tr></thead><tbody>${rows.map((x) => `<tr><td>${x.batch}/${x.id}<br><code class="sub">${imageHashes[x.batch + "/" + x.id].slice(0, 12)}</code></td><td>${x.label}</td><td>${unit(x.score)}</td><td>${cells[x.key]}</td></tr>`).join("")}</tbody></table>
     <p>比较 0.60 的基准，判定改变 ${changed.length} 件。${issue}</p>`;
    return {
      html: toolbar(false) + selection(selected, s),
      left,
      right,
      evidence,
      verdict: `${summary}。${decision}`,
      facts: [
        ["判定阈值", unit(s.threshold)],
        ["漏检 / 误拦", issue ? "不完整" : `${counts.fn} / ${counts.fp}`],
        ["已知复检数", queue.length + " 件"],
      ],
      tone: issue ? "warn" : grade,
      handoff: `P16 · 质检复核 / L3 / 分数 ≥ ${unit(s.threshold)} 送复检\n${summary}，已核对 ${12 - counts.na}/12。${decision}。\n相对 0.60 变化　${changed.map((x) => `${x.id}（${unit(x.score)}）${x.label} → ${cells[x.key]}`).join("、") || "无"}\n复检队列　${names(queue)}\n人工标记复查　${flagged.map((id) => `${id} · ${labels[s.tags[id].kind]} (${s.tags[id].x}, ${s.tags[id].y})`).join("、") || "无"}\n漏检　${names(rows.filter((x) => x.key === "fn"))}\n${issue ? "请检查原图批次与真值记录后重算。" : next}`,
    };
  },
};

export const styles = () =>
  batchStyles +
  `
 .r8-inspect{display:grid;grid-template-rows:auto 1fr auto;gap:10px;font-size:13px}
 .r8-bar{display:flex;align-items:center;flex-wrap:wrap;gap:6px;font-size:13px}
 .r8-bar>:first-child{margin-right:auto}
 .r8-tune input[type=number]{width:78px}
 .r8-tune input[type=range],.r8-tune .wb-segment{width:100%}
 .r8-tune .wb-segment button{flex:1;padding-inline:2px}
 .r8-review label{flex:1;min-width:0;display:flex;align-items:center;gap:5px;font-size:12px}
 .r8-review input{width:100%}
 .r8-empty{display:grid;place-content:center;min-height:260px;background:var(--soft)}
 .r8-screen{display:grid;place-items:center;position:relative;background:#122833;min-height:clamp(254px,100dvh - 230px,min(95cqw,820px));border-radius:6px}
 .r8-screen span{position:absolute;bottom:6px;left:8px;background:#122833da;color:#fff;padding:2px 5px;pointer-events:none;font-size:12px}
 .r8 button.r8-photo,.r8 button.r8-photo:not(:disabled):hover{position:absolute;width:100%;height:100%;padding:0;border:0;cursor:zoom-in;background:transparent;color:#fff}
 .r8-photo svg{height:100%;border-radius:6px}
 .r8 button.r8-photo[aria-pressed=true]{cursor:grab;touch-action:none}
 .r8 [data-marking=true] button.r8-photo,.r8 [data-marking=true] button.r8-photo:hover{cursor:crosshair;touch-action:none}
 .r8-mark,.r8-pin{filter:drop-shadow(0 0 .35px #000)}
 .r8-matrix{display:grid;grid-template-columns:auto 1fr 1fr;gap:5px;align-items:center;text-align:center;font-size:12px}
 .r8-matrix small{font-size:12px;color:var(--muted)}
 .r8-matrix button{display:grid;justify-items:center;padding:4px;border:1px solid transparent;background:var(--soft);font-size:12px}
 .r8-matrix b{font-size:17px;line-height:1.25}
 .r8-matrix [aria-pressed=true]{border-color:var(--ink)}
 .r8-list{display:grid;grid-template-columns:minmax(0,1fr);gap:1px}
 .r8-list button.ed-row{display:grid;grid-template-columns:32px minmax(0,1fr) auto;align-items:center;padding:5px 3px;gap:6px;line-height:1.45;font-size:12px}
 .r8-list svg{border-radius:4px;width:32px;height:32px}
 .r8-list small{display:block;font-size:12px;color:var(--muted);overflow:hidden;text-overflow:ellipsis}
 .r8-list :is([data-kind=fn],[data-kind=fp]) span:last-child,.r8-matrix :is([data-kind=fn],[data-kind=fp]){color:var(--bad)}
 @container work (max-width:456px){.r8-screen{min-height:min(95cqw,355px)}.r8-bar button{padding-inline:7px}.r8-bar>b{width:100%}}
`;
