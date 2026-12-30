import { base, clamp, options, scenarios, settings, station } from "./station.mjs";

import { html } from "./catalog.mjs";
import { mm as fmt, fit, selectModel, assemble, sectionDxf } from "./r2-fit.mjs";
import {
  workpiece,
  editLot,
  initialLot,
  lotChanged,
  lotTools,
  lotOutputs,
  lotStyle,
  readFiles,
  summary,
} from "./r2-lot.mjs";
import { blender } from "./r2-r6-blender.mjs";
import {
  arranged,
  customized,
  editPart,
  editor,
  editorCSS,
  geometryChanged,
  panels,
} from "./r2-r6-editor.mjs";
import { gripper } from "./r2-r6-scene.mjs";
import { camera, changeView, controls, show, thumbnail, viewport } from "./r2-r6-view.mjs";

const parts = { left: "01 左指", right: "02 右指", rail: "03 支架", piece: "04 工件" };

const rev = (jaw) => (jaw === "G1" ? "01" : "02");

// Keep the size chain in hundredths of a millimetre, including half-steps.
function dimensions(s) {
  const { jaw, mass } = scenarios[s.config];
  const wrong = s.caseIndex === 2 && jaw === "G2";
  const missing = s.offset === null;
  const worst = s.mode === "worst";
  const { opening, minus } = s.spec[jaw];
  const { clearance, worstOpening, widest, openingNeeded } = fit(s, s.spec[jaw]);
  const inner = worst ? worstOpening : opening;
  const width = worst ? widest : s.width;
  const surplus = (inner - width) / 2;
  const shift = worst ? s.offset : 0;
  const right = missing ? null : surplus - shift;
  const left = missing ? null : surplus + shift;

  const leftView = s.part === "left";
  const face = leftView ? "左" : "右";
  const gap = leftView ? left : right;
  const side = leftView ? "L" : "R";
  const item = {
    rail: "BR-08",
    piece: html(workpiece(s).part),
    left: jaw + "-L",
    right: jaw + "-R",
  }[s.part];
  const study = lotChanged(s);
  const values = {
    jaw,
    code: html(workpiece(s).part),
    minus,
    openingNeeded,
    required: s.required,
    mass,
    item,
    inner,
    width,
    opening,
    left,
    right,
    clearance,
    side,
    face,
    gap,
    wrong,
    missing,
    worst,
    study,
  };
  if (wrong) return { ...values, tone: "warn", verdict: "G2 指爪与 G1 图纸不符，停止选型。" };
  if (missing) return { ...values, tone: "warn", verdict: "缺少偏心上限，公差链不完整。" };
  const tone = clearance >= s.required ? "ok" : "bad";
  let result = "余量不足";
  if (clearance >= s.required) result = "余量达标";
  if (clearance < 0) result = "发生干涉";
  return {
    ...values,
    tone,
    verdict: `${jaw}${study ? " 试算" : ""}${worst ? " " : " 名义 " + fmt(surplus) + " mm，"}最不利余量 ${fmt(clearance)} mm · ${result}`,
  };
}

function cross(d) {
  const { gap, face, side } = d;
  const part = Array.from(d.code);
  const code = part.length > 12 ? part.slice(0, 11).join("") + "…" : d.code;
  const color = gap < d.required ? "var(--bad)" : "var(--good)";
  const length = clamp(gap * 1.08, -90, 104);
  const edge = 146 - length / 2;
  const wall = 146 + length / 2;
  const mid = (edge + wall) / 2;
  return `<svg viewBox="0 0 292 164" role="img" aria-label="${face}指放大剖面，间隙 ${fmt(gap)} 毫米">
    <defs><pattern id="gr-hatch" patternUnits="userSpaceOnUse" width="8" height="8"><path d="M0 8L8 0" stroke="var(--muted)" opacity=".4"/></pattern></defs>
    <g transform="${side === "L" ? "translate(292 0)scale(-1 1)" : ""}">
      <rect x="20" y="68" height="66" width="${edge - 20}" fill="url(#gr-hatch)" stroke="var(--muted)"/>
      <path d="M${wall} 68H222V55H272V134H${wall}Z" fill="var(--st-hint)" stroke="var(--accent)"/>
      <path d="M${wall} 73H${wall + 7}V129H${wall}" fill="var(--accent)"/>
      <rect fill="${color}" opacity=".23" x="${Math.min(edge, wall)}" width="${Math.abs(length)}" y="65" height="72"/>
      <path d="M${edge} 33V137M${wall} 33V137" stroke="${color}"/>
      <path d="M50 41H242M${edge - 9} 37l9 4 -9 4M${wall + 9} 37l-9 4 9 4" fill="none" stroke="${color}" stroke-width="1.3"/>
    </g>
    <text x="${mid}" y="25" text-anchor="middle" fill="${color}" font-size="19" font-weight="700">${fmt(gap)} mm</text>
    <text x="20" y="154">${side === "L" ? d.item : code}</text>
    <text x="272" y="154" text-anchor="end">${side === "L" ? code : d.jaw + "-R"}</text>
  </svg>`;
}

function missingMaterial({ wrong, missing }) {
  if (wrong) return "请补 G2 指爪的 FG-G2 修订 02 和对应物料清单。";
  if (missing) return "请补最大横向偏心及测量条件。";
  return "";
}

function measuredClearance(d) {
  if (d.wrong) return "错版";
  if (d.missing) return "缺偏心";
  return fmt(d.clearance) + " mm";
}
function measured(pair) {
  return pair.gap === null ? pair.reason : fmt(Math.round(pair.gap * 100000) / 1000) + " mm";
}

function mounted(s, d) {
  // Exploding the assembly is a display operation. Always measure its
  // mounted pose, even if a layer or a component is hidden.
  return assemble(arranged(gripper(d), s));
}

function geometryStatus(pair, required) {
  const { left, right } = pair;
  const values = "左 " + measured(left) + " · 右 " + measured(right);
  if (left.gap === null || right.gap === null) return { tone: "warn", label: "指面未对齐", values };
  const low = Math.min(left.gap, right.gap);
  if (low < 0) return { tone: "bad", label: "外包络干涉", values };
  if (low < required / 100) return { tone: "bad", label: "单侧余量不足", values };
  return { tone: "ok", label: "当前姿态余量足够", values };
}

function overlay(pair, required, hidden) {
  return (ctx, project, ratio, dark) => {
    const w = ctx.canvas.width,
      h = ctx.canvas.height;
    if (w < 250 * ratio || h < 230 * ratio) return;
    const entries = [
      ["左", pair.left, hidden.left],
      ["右", pair.right, hidden.right],
    ]
      .filter(([, p, hide]) => p.from && !hide)
      .map(([label, p]) => ({ label, p, screen: project(...p.from) }))
      .sort((a, b) => a.screen[0] - b.screen[0]);
    ctx.save();
    ctx.font = `500 ${12 * ratio}px sans-serif`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    for (const [
      index,
      {
        label,
        p,
        screen: [x, y],
      },
    ] of entries.entries()) {
      if (x < 0 || x > w || y < 0 || y > h) continue;
      const side = (entries.length === 1 ? x < w / 2 : index === 0) ? -1 : 1;
      const caption = label + " " + measured(p);
      const half = ctx.measureText(caption).width / 2 + 8 * ratio;
      const tx = side < 0 ? half + 10 * ratio : w - half - 10 * ratio;
      const ty = h - (w >= 410 * ratio ? 69 : 58) * ratio;
      const palette = dark ? ["#a3c8ff", "#ffac95"] : ["#194f94", "#a02d17"];
      const color = palette[Number(p.gap < required / 100)];
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = ratio * 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(tx - side * half, ty);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, 3.2 * ratio, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = dark ? "#111" : "#fff";
      ctx.stroke();
      ctx.fillStyle = dark ? "#131619ed" : "#ffffffed";
      ctx.beginPath();
      ctx.roundRect(tx - half, ty - 12 * ratio, half * 2, 24 * ratio, 4 * ratio);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.fillText(caption, tx, ty);
    }
    ctx.restore();
  };
}

function sidebars(s, d, issue, dwg, trial, compared, underlying, pair) {
  const face = pair && (d.side === "L" ? pair.left : pair.right);
  const slider = (id, label, n, min, max, step) =>
    `<label><span class="ed-line">${label}<output>${fmt(n)} mm</output></span><input type="range" min="${min}" max="${max}" step="${step}" data-act="${id}" value="${n}" aria-label="${label}" aria-valuetext="${fmt(n)} 毫米"/></label>`;
  const { left, right } = issue
    ? { left: "", right: "" }
    : panels(s, arranged(gripper(d, s.explode), s));
  return {
    left: issue
      ? `<div class="ed-group"><h3>装配材料</h3><span>${dwg}</span></div>`
      : left +
        `<div class="ed-group me-spec">
       <h3>工件参数</h3>
       ${slider("width", "工件宽", s.width, 3000, 5400, 1)}
       ${slider("offset", "最大偏心", s.offset, 0, 500, 1)}
       <div class="ed-line"><button data-act="nominal">还原尺寸</button><button data-act="clear" title="模拟缺少最大偏心数据">清空</button></div>
     </div>`,
    right: issue
      ? `<div class="ed-group"><h3>缺少材料</h3>${issue}</div>`
      : right +
        `<div class="ed-group me-spec">
        <div class="ed-line"><h3>${d.face}侧剖面</h3><span class="sub">${trial ? "当前装配" : "装配位"}</span></div>
        ${face.gap === null ? "" : cross({ ...d, gap: Math.round(face.gap * 100000) / 1000 })}
        <div class="ed-line"><span>左 ${measured(pair.left)}</span><span>右 ${measured(pair.right)}</span></div>
        <p class="sub">单侧要求 ≥ ${fmt(d.required)} mm</p>
        <details><summary>公差链</summary>${compared}<p class="sub">${underlying}</p></details>
      </div>`,
  };
}
function choicePanel(s, d, trial, check) {
  if (!check || s.caseIndex === 2) return { selection: "", fitRow: "" };
  const jaw = d.jaw;
  const piece = workpiece(s);
  const current = selectModel(piece, s.spec);
  const lot = summary(s);
  const choice = current.selection;
  const mass = choice === "G1" ? 185 : 205;
  const gap = choice ? `尺寸候选 ${choice} · ${mass} g` : "两档均不足";
  const selection = `${piece.part} · ${gap}。G1 ${fmt(current.G1.clearance)} mm，G2 ${fmt(current.G2.clearance)} mm。${lot.n}/${lot.total} 件满足尺寸。`;
  const fitRow = `<div class="gr-fit">
     <div class="ed-line"><strong>${html(piece.part)}</strong><span class="sub">${s.mode === "nom" ? "居中" : "最大偏心"} · ${check.values}</span></div>
     <div class="gr-choices">
     ${["G1", "G2"].map((m) => `<button data-act="fit-jaw" data-val="${m === "G1" ? "A" : "B"}" aria-pressed="${jaw === m}" title="${m} 最不利单侧余量"><span>${m} 最差</span><b class="${current[m].clearance < s.required ? "bad" : "good"}">${fmt(current[m].clearance)} mm</b></button>`).join("")}
     </div>
     <div class="ed-line"><span>${trial ? "原位 · " : ""}${gap}</span>${choice && jaw !== choice ? `<button class="primary" data-act="fit-pick">查看 ${choice}</button>` : `<span class="sub">需开口 ≥ ${fmt(d.openingNeeded)} mm</span>`}</div>
     ${trial ? `<p class="sub">${check.label}。试调按装配位矩形包络复核，两档对照仍按平行面尺寸。</p>` : ""}
  </div>`;
  return { selection, fitRow };
}

function assessment(d, trial, check) {
  if (!trial || !check) return { verdict: d.verdict, tone: d.tone };
  return {
    verdict: `试调 · ${check.label}。${check.values}。${d.jaw} 原位最差 ${fmt(d.clearance)} mm。`,
    tone: check.tone === "ok" ? "warn" : check.tone,
  };
}

function view(s) {
  const d = dimensions(s);
  const { jaw, mass, wrong, missing, opening, study } = d;
  const drawing = wrong ? "G1" : jaw;
  const dwg = `FG-${drawing} / 修订 ${rev(drawing)}`;
  const offset = missing ? "未提供" : fmt(s.offset) + " mm";
  const issue = missingMaterial(d);
  const itemInfo = {
    rail: "安装孔距 40.0 mm · 2 × M4",
    piece: "D2 · 毛坯宽度",
    left: "D1 · 左测量面",
    right: "D1 · 右测量面",
  }[s.part];
  const manual = study ? " · 本地试算" : "";
  const underlying = `开口 ${fmt(opening)} − ${fmt(d.minus)} mm，工件 ${fmt(s.width)} ± ${fmt(s.tolerance)} mm，最大偏心 ${offset}`;
  const compared =
    wrong || missing
      ? ""
      : `<div class="gr-formula">最不利单侧余量　(${fmt(opening - d.minus)} − ${fmt(s.width + s.tolerance)}) / 2 − ${fmt(s.offset)} = <b>${fmt(d.clearance)} mm</b></div>`;
  const trial = geometryChanged(s);
  const pair = issue ? null : mounted(s, d);
  const check = pair ? geometryStatus(pair, d.required) : null;
  const { fitRow, selection } = choicePanel(s, d, trial, check);
  const { tone, verdict } = assessment(d, trial, check);
  const handoff = `夹爪评审 · 工况 ${s.config} · ${settings(s.config)}${manual}
图纸 ${dwg} · 选中 ${parts[s.part]} ${d.item}
${wrong ? "目标物料与图纸不匹配，未合并尺寸。" : underlying}
${verdict}　要求 ≥ ${fmt(d.required)} mm。
${selection}
${issue || (s.caseIndex === 2 ? "缺少 G2 对应图纸。仅能复核 G1。" : "切换 G1 → G2 会使夹爪质量从 185 g 增至 205 g。请复核 BR-08 孔距 40 mm 与 2 × M4 接口、夹持力、结构强度及新负载轨迹。")}
教学工况仅用于尺寸链核对。`;
  return {
    ...sidebars(s, d, issue, dwg, trial, compared, underlying, pair),
    tone,
    verdict,
    facts: [
      ["夹爪型号", jaw],
      ["夹爪质量", mass + " g"],
      [trial ? "图纸余量" : "最不利余量", measuredClearance(d)],
    ],
    handoff,
    html: `${station(s.config, { A: "A · G1", B: "B · G2", C: "C · G2", D: "D · G2" })}
      ${lotTools(s)}
      ${
        wrong || missing
          ? `<div class="stn-note">${d.verdict}　${issue}　${missing ? '<button data-act="restore">填入 0.2 mm</button>' : dwg}</div>`
          : `<div class="me-layout">
      ${viewport(s, `${d.item} · ${s.explode ? "分解示意" : `图纸开口 ${fmt(d.inner)} mm${manual}`}`, `<button data-act="explode" data-val="" aria-pressed="${s.explode}">分解</button><div class="wb-segment gr-modes">${options("mode", s.mode, { nom: "名义<span>尺寸</span>", worst: "最不利<span>组合</span>" })}</div>`)}
      <div class="me-under ed-line sub"><span>${dwg}</span><span>${itemInfo}</span></div>
    </div>${fitRow}`
      }`,
    evidence: `<p>${dwg} · 目标物料清单 BOM-${jaw} · ${mass} g</p>
      <p>${issue || underlying}</p>${compared}
      <div class="scroll"><table><thead><tr><th>部件</th><th>零件号</th><th>位置与尺寸</th></tr></thead><tbody>
      <tr><td>左指</td><td>${jaw}-L</td><td>D1 左面</td></tr><tr><td>右指</td><td>${jaw}-R</td><td>D1 右面</td></tr>
      <tr><td>支架</td><td>BR-08</td><td>2 × M4 / 孔距 40 mm</td></tr>
      <tr><td>工件</td><td>${d.code}</td><td>D2 · ${fmt(s.width)} ± ${fmt(s.tolerance)} mm</td></tr></tbody></table></div>
      <p>${wrong ? "图纸与物料不匹配，以上仅列出目标物料。" : `D1 两指平行面间距 ${fmt(opening)} − ${fmt(d.minus)} mm。D3 为工件向右偏心上限 ${offset}。名义状态取居中，最不利组合取最小开口与最大工件宽度，右侧间隙最小。`}</p>
      ${pair ? `<p>${html(selection)} 当前装配 · ${check.values} · ${check.label}。按接触垫和工件的矩形外包络投影到指面法向，仅在高度及侧向重叠处测量。隐藏和分解不改变装配读数。</p>` : ""}
      <p>夹持力、结构强度及动态干涉均待独立验证。</p>`,
  };
}

export default {
  title: "夹爪选型",
  question: "工件加宽后，哪套夹爪能留足单侧余量？",
  source: "教学尺寸 · 本地复算",
  instruction: "切到最不利组合，查看两档余量。导入工件清单批量选型。",
  material:
    "用「导入工件」载入 1 至 2,000 件 CSV。表头 part,width_mm,tol_mm,offset_mm,min_gap_mm。按本工位夹爪尺寸范围，工件宽 30–54、开口 30–56、公差 0–2、偏心和余量 0–5 mm，最多两位小数。选型表按平行面尺寸核算；视口按装配位核对接触垫包络。",
  cases: ["完整尺寸链", "缺少偏心", "错版图纸"],
  init(index = 0) {
    return {
      ...initialLot(),
      caseIndex: index,
      config: index ? "B" : "A",
      mode: index ? "worst" : "nom",
      offset: index === 1 ? null : 20,
      width: 4400,
      ...editor("right"),
      camera: camera(),
      explode: false,
    };
  },
  view,
  dirty: (s) => customized(s) || lotChanged(s),
  readFiles,
  outputs(s) {
    const d = dimensions(s);
    if (d.wrong || d.missing) return [];
    return [
      ...(s.caseIndex === 0 ? lotOutputs(s) : []),
      {
        name: "gripper-contact.dxf",
        label: "夹持面 DXF",
        text: sectionDxf(mounted(s, d)),
        help: "当前装配位在 XY 平面的矩形外包络，单位 mm。GAP 层为间隙，INTERFERENCE 层为干涉深度。分解、图层显隐和倒角不影响测量。",
      },
    ];
  },
  thumbnail(width, height) {
    return thumbnail(gripper(dimensions(this.init())), width, height);
  },
  export(s) {
    const d = dimensions(s);
    const issue = missingMaterial(d);
    if (issue) return { name: "", text: "", help: issue };
    const adjusted = customized(s) || s.explode;
    const model = gripper(d, s.explode);
    return blender(
      `Gripper-${d.jaw}-${s.mode}`,
      adjusted ? arranged(model, s) : model,
      `工况 ${s.config} · ${d.jaw} ${s.explode ? "分解示意" : "装配位"}，${adjusted ? "图纸" : ""}开口 ${fmt(d.inner)} mm，工件 ${fmt(d.width)} mm，${d.worst ? "最不利组合" : "名义尺寸"}${adjusted ? "，含场景编辑" : ""}`,
    );
  },
  setup(root, s, send) {
    const d = dimensions(s);
    if (!d.wrong && !d.missing)
      show(
        root,
        s,
        send,
        arranged(gripper(d, s.explode), s),
        s.part,
        s.explode || s.hidden.rail || s.hidden.piece
          ? null
          : overlay(mounted(s, d), s.required, s.hidden),
      );
  },
  act(s, key, value) {
    if (editLot(s, key, value)) return;
    if (editPart(s, key, value, () => arranged(gripper(dimensions(s), s.explode), s))) return;
    if (key === "view") changeView(s, value);
    if (key === "explode") s.explode = !s.explode;
    if (["config", "fit-jaw"].includes(key) && Object.hasOwn(scenarios, value)) s.config = value;
    if (key === "fit-jaw") {
      s.mode = "worst";
      s.explode = false;
    }
    if (key === "mode" && ["nom", "worst"].includes(value)) s.mode = value;
    if (key === "nominal") {
      s.offset = 20;
      s.width = 4400;
      s.tolerance = 20;
      s.required = 50;
    }
    if (key === "width") s.width = clamp(value, 3000, 5400);
    if (key === "offset") s.offset = clamp(value, 0, 500);
    if (key === "clear") s.offset = null;
    if (key === "restore") s.offset = 20;
  },
};

export const styles = (single = true) =>
  (single ? editorCSS : "") +
  `.me-spec>svg{display:block;width:100%;max-width:320px;margin:auto;fill:var(--ink);font:14px var(--mono);--st-hint:var(--tint)}
  .gr-formula{font-size:13px;line-height:1.65;margin-bottom:6px}
  .gr-formula b{white-space:nowrap}
  .me-spec output{font-weight:600}
  .me-spec button{padding-inline:5px}` +
  base(
    controls +
      lotStyle +
      `
  & .me-axis{top:8px;bottom:auto}
  & .gr-fit{border:1px solid var(--line);border-radius:8px;margin-top:10px;padding:10px 12px;display:grid;gap:8px;font-size:13px}
  & .gr-fit .ed-line{justify-content:space-between;flex-wrap:wrap}
  & .gr-fit strong{overflow-wrap:anywhere}
  & .gr-fit button{font-size:12px}
  & .gr-choices{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
  & .gr-choices button{display:flex;align-items:center;justify-content:space-between;gap:3px;flex-wrap:wrap;padding-inline:8px}
  & .gr-choices b{font:600 14px var(--mono)}
  & .me-under{justify-content:space-between;flex-wrap:wrap}
  @container work (min-width:575px){
    & .me-view{min-height:clamp(260px,calc(100dvh - 397px),820px)}
  }
  @container work (max-width:530px){
    & .gr-modes button span{display:none}
    & .gr-modes button{padding-inline:5px}
    & .me-bar>button,& .me-bar>select{padding-inline:4px}
    & .me-bar,& .me-bar>span{gap:2px}
  }
  @container work (max-width:418px){
    & .gr-modes button span{display:inline}
    & .gr-modes{order:2;flex-basis:100%}
    & .gr-modes button{flex:auto}
  }
  @media(max-height:550px) and (min-width:576px){
    & .me-view{min-height:clamp(190px,calc(100dvh - 212px),332px)}
  }`,
    ".r2",
  );
