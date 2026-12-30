import { html } from "./catalog.mjs";
import { geometryChanged } from "./r2-r6-editor.mjs";
import {
  step,
  profile,
  readTrajectory,
  rawMotion,
  solve,
  inspectMotion,
  effectiveSpeed,
  startScan,
  nextSpeed,
  trajectoryCsv,
  metricCsv,
  sweepCsv,
  peakText,
} from "./r6-solver.mjs";

export const sample =
  "ms,x_mm,y_mm,z_mm\n0,70,110,40\n200,70,110,90\n500,125,110,90\n700,145,94,90\n900,145,67,90\n1100,145,67,40\n";
const inputFields = {
  speed: ["当前速度 · %", 25, 200, 0.001],
  tau: ["时间常数 · ms", 0, 100, 0.1],
  errorLimit: ["偏差 · mm", 0.001, 1000, 0.001],
  cycleLimit: ["节拍 · ms", 10, 120000, 5],
  speedLimit: ["速度 · mm/s", 0.01, 100000, 0.01],
  accelLimit: ["加速度 · mm/s²", 1, 10000000, 1],
  count: ["模拟次数", 2, 31, 1],
  slow: ["起始 · %", 25, 200, 1],
  fast: ["结束 · %", 25, 200, 1],
};

export function initialStudy(local = false) {
  return {
    csv: local ? sample : "",
    text: "",
    open: "",
    model: local,
    params: profile(),
    error: "",
    scan: null,
    issue: 0,
  };
}
export function studyChanged(s) {
  const lab = s.lab;
  return !!(
    (lab.csv && lab.csv !== sample) ||
    lab.text ||
    lab.scan ||
    (s.caseIndex === 0 && lab.model) ||
    JSON.stringify(lab.params) !== JSON.stringify(profile())
  );
}
export function pending(s) {
  const { scan, params } = s.lab;
  return !!scan && !scan.stopped && scan.rows.length < params.count;
}
const datasetCache = new WeakMap(),
  resultCache = new WeakMap(),
  measureCache = new WeakMap();

function dataset(s, runs) {
  const key = s.lab.csv || s.config;
  const old = datasetCache.get(s);
  if (old?.key === key) return old.data;
  const data = s.lab.csv
    ? readTrajectory(s.lab.csv)
    : {
        targets: runs[s.config].map((row) => ({ time: row.time, tcp: row.reference.tcp })),
        feedback: [],
      };
  datasetCache.set(s, { key, data });
  return data;
}
function inspect(rows, params) {
  const key = [params.cycleLimit, params.errorLimit, params.speedLimit, params.accelLimit].join(
    ",",
  );
  const hit = measureCache.get(rows);
  if (hit && hit.key === key) return hit.report;
  const report = inspectMotion(rows, params);
  measureCache.set(rows, { key, report });
  return report;
}
export function runSource(s, runs) {
  const data = dataset(s, runs);
  const { params, model } = s.lab;
  const key = [model, params.speed, params.tau].join(",");
  const old = resultCache.get(s);
  if (old?.data === data && old.key === key) return old.rows;
  const rows = model ? solve(data, params) : rawMotion(data);
  resultCache.set(s, { data, key, rows });
  return rows;
}
export const isStudy = (s) => s.caseIndex === 4 || s.lab.model;

export function studyMotion(s, runs, editedRows) {
  const model = s.lab.model,
    local = s.caseIndex === 4;
  const raw = runSource(s, runs);
  const trial = geometryChanged(s, ["base", "j1", "j2", "tool"]);
  const rows = trial ? editedRows(s, raw, []) : raw;
  const params = s.lab.params;
  const analytics = inspect(rows, params);
  const { peak, duration } = analytics;
  const t = Math.max(0, Math.min(rows.length - 1, Math.round(s.time / step)));
  const row = rows[t];
  const from = Math.max(0, peak.time - 50),
    to = Math.min(duration, peak.time + 50);
  const identity = local ? "本地 BASE 轨迹" : s.config + " · 预设参考路径";
  const source = model ? "跟随推演" : "导入反馈";
  const origin = trial ? "试调" : source;
  const result = analytics.passed ? "四项满足本次设置" : analytics.reason + "超限";
  const verdict = `${origin} · 峰值 ${+peak.error.toFixed(5)} mm · ${duration} ms · ${result}。`;
  const data = dataset(s, runs);
  let baseline;
  if (model) {
    if (!local) baseline = runs[s.config];
    else if (data.feedback.length) baseline = rawMotionOnce(data);
  }
  return {
    keys: [],
    trial,
    rows,
    row,
    rec: row,
    peak,
    category: origin,
    config: local ? "本地" : s.config,
    from,
    to,
    segment: `${from}–${to} ms`,
    old: false,
    absent: false,
    gap: false,
    frameLost: false,
    usable: true,
    local,
    model,
    effective: effectiveSpeed(data, duration),
    study: true,
    identity,
    source,
    limit: params.errorLimit,
    duration,
    analytics,
    baseline: baseline && inspect(baseline, params),
    verdict,
    tone: analytics.passed ? "ok" : "bad",
  };
}
const imported = new WeakMap();
function rawMotionOnce(data) {
  if (!imported.has(data)) imported.set(data, rawMotion(data));
  return imported.get(data);
}
export function inspectRun(m, s) {
  if (!m.usable || m.old) return m;
  const p = s.lab.params;
  const standard = profile();
  const a = inspect(m.rows, p);
  m.analytics = a;
  m.customLimits = ["cycleLimit", "errorLimit", "speedLimit", "accelLimit"].some(
    (key) => p[key] !== standard[key],
  );
  // Keep the station's documented result intact for the original thresholds.
  // User-defined comparisons refer to the same rows under a different brief.
  if (m.customLimits) {
    const status = a.passed ? "四项满足本次设置" : a.reason + "超限";
    m.verdict = `${m.config} · ${m.trial ? "试调" : "合成记录"} · 峰值 ${+a.peak.error.toFixed(5)} mm · ${a.duration} ms · ${status}。`;
    m.tone = a.passed ? "ok" : "bad";
    m.limit = p.errorLimit;
  }
  return m;
}
export async function readFiles(files, key) {
  const file = files[0];
  if (key !== "trajectory" || files.length !== 1 || file.size > 524288)
    throw Error("请选择一个 512 KiB 以内的轨迹文件。");
  const value = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
  const path = readTrajectory(value);
  return {
    action: "lab-load",
    value,
    message: `载入 ${path.targets.length} 个${path.feedback.length ? "成对样本" : "路径点"}。`,
  };
}
function load(s, text, motion) {
  try {
    const path = readTrajectory(text);
    const params = s.lab.params;
    s.lab = { ...initialStudy(), params, csv: text, model: !path.feedback.length };
    s.caseIndex = 4;
    s.config = null;
    s.edits = {};
    s.hidden = {};
    s.fold = {};
    s.part = "j2";
    s.keyMode = false;
    s.time = 0;
    s.time = motion(s).peak.time;
  } catch (e) {
    s.lab.error = e.message;
  }
}
export function resetStudy(s) {
  s.lab.scan = null;
  s.lab.issue = 0;
  s.lab.open = "";
  s.lab.model = false;
  s.lab.error = "";
}
function setParam(s, key, value, motion) {
  const lab = s.lab;
  const property = key.slice(4),
    limits = inputFields[property];
  if (!limits) return;
  const [label, min, max] = limits;
  const n = Number(value);
  if (
    !value ||
    !Number.isFinite(n) ||
    n < min ||
    n > max ||
    (property === "count" && !Number.isInteger(n))
  ) {
    lab.error = `${label} 范围 ${min}–${max}。已保留原值。`;
    return;
  }
  lab.error = "";
  if (lab.params[property] === n) return;
  lab.params[property] = n;
  lab.issue = 0;
  if (property !== "speed") lab.scan = null;
  if (lab.model) {
    const m = motion(s);
    s.time = m.peak.time;
  }
}
function startTrial(s, motion, specific) {
  const lab = s.lab;
  if (specific) lab.params.speed = specific.speed;
  lab.model = true;
  s.keyMode = false;
  lab.issue = 0;
  lab.error = "";
  s.time = specific?.at ?? motion(s).peak.time;
}
function studyPanel(s, key, value) {
  const lab = s.lab;
  if (key === "lab-panel") {
    lab.open = lab.open === value ? "" : value;
    lab.error = "";
    if (lab.open === "source" && !lab.text) lab.text = lab.csv;
  } else if (key === "lab-text") lab.text = value;
  else if (key === "lab-example") {
    lab.text = sample;
    lab.error = "";
  } else return false;
  return true;
}
function scanStudy(s, key, value, motion, runs) {
  const lab = s.lab;
  if (key === "lab-scan") {
    if (lab.params.slow >= lab.params.fast) {
      lab.error = "结束速度需大于起始速度。";
      return true;
    }
    if (modified(s)) return true;
    lab.error = "";
    lab.scan = startScan();
    lab.open = "results";
    s.playing = true;
  } else if (key === "lab-stop" && lab.scan) {
    lab.scan.stopped = true;
  } else if ((key === "lab-row" || key === "lab-best") && lab.scan && !modified(s)) {
    const row = key === "lab-best" ? lab.scan.best : lab.scan.rows[+value];
    if (row) startTrial(s, motion, row);
  } else if (key === "lab-track" && !modified(s)) startTrial(s, motion);
  else if (key === "lab-original" && (!lab.csv || dataset(s, runs).feedback.length)) {
    lab.model = false;
    s.time = motion(s).peak.time;
  } else return false;
  return true;
}
function jump(s, key, value, m) {
  if (key === "lab-metric") {
    s.time = value === "error" ? m.peak.time : m.analytics[value].at;
  } else if (key === "lab-fail") {
    const failures = m.analytics.failures;
    const i = +value;
    if (failures[i]) {
      s.lab.issue = i;
      s.time = failures[i].at;
    }
  } else return false;
  return true;
}
export function actStudy(s, key, value, runs, motion) {
  const lab = s.lab;
  if (pending(s) && key === "tick") {
    nextSpeed(lab.scan, dataset(s, runs), lab.params);
    s.playing = pending(s);
    return true;
  }
  if (pending(s) && (key === "play" || key === "lab-pause")) {
    s.playing = !s.playing;
    return true;
  }
  if (!key.startsWith("lab-")) return false;
  s.playing = false;
  if (studyPanel(s, key, value)) return true;
  if (key === "lab-load" || key === "lab-read") {
    load(s, key === "lab-load" ? value : lab.text, motion);
  } else if (Object.hasOwn(inputFields, key.slice(4))) setParam(s, key, value, motion);
  else if (!scanStudy(s, key, value, motion, runs)) jump(s, key, value, motion(s));
  return true;
}
export function runOutputs(s, m) {
  if (!m.analytics) return [];
  const { params, scan } = s.lab;
  const title = m.category ?? (m.trial ? "试调" : "合成反馈");
  const output = [
    {
      name: "scara-motion.csv",
      label: "成对轨迹 CSV",
      help:
        title + "及目标，BASE 坐标，单位 mm，采样周期 5 ms。重新导入前请核对 10 秒与坐标范围限制。",
      text: trajectoryCsv(m.rows),
    },
    {
      name: "scara-measurements.csv",
      label: "逐点约束 CSV",
      help: "按目标 TCP 差分计算速度与加速度，缺前序记录处留空。关节角为当前回放姿态。",
      text: metricCsv(m.rows, m.analytics, params),
    },
  ];
  if (scan?.rows.length)
    output.push({
      name: "scara-scan.csv",
      label: "速度扫描 CSV",
      help: "仅汇总已完成的倍率，使用未编辑的参考路径和逐轴一阶跟随模型。",
      text: sweepCsv(scan, params),
    });
  return output;
}
export function studyReport(s, m) {
  const a = m.analytics;
  if (!a) return "";
  const { params, scan } = s.lab;
  const model = m.model
    ? `目标倍率 ${params.speed}%，按采样周期取整后为 ${m.effective}%，时间常数 ${params.tau} ms。`
    : "";
  const review = scan
    ? `速度扫描 ${scan.passed}/${scan.rows.length} 通过，计划 ${params.count} 次。`
    : "";
  const limits = `限值 · 误差 ${params.errorLimit} mm，周期 ${params.cycleLimit} ms，速度 ${params.speedLimit} mm/s，加速度 ${params.accelLimit} mm/s²。`;
  const failures = a.failures.slice(0, 4).map(peakText).join("，");
  return `${model}目标峰速 ${+a.speed.value.toFixed(2)} mm/s，峰值加速度 ${+a.accel.value.toFixed(2)} mm/s²。偏差 RMS ${+a.rms.toFixed(5)} mm。
${limits}${failures ? "超限片段 · " + failures + "。" : "未发现超限片段。"}${review}`;
}

export function localLabel(m) {
  if (m.local) return `<b class="rt-archive">本地 · ${m.model ? "目标推演" : "导入反馈"}</b>`;
  return null;
}
export function studyNotes(s, m) {
  if (!m.analytics) return "";
  const source = m.model
    ? "按每个关节的线性指令在 5 ms 内对一阶滞后模型求解。时间常数为零时跟踪理想目标。"
    : "原记录保持原采样时钟。";
  return `<p>${html(studyReport(s, m))}</p><p>${source} 速度、加速度取目标 TCP 三轴相邻点差分向量的长度。逐点偏差为同时刻的三维距离。扫描对参考路径线性插值，时长取整到 5 ms，最短 10 ms。采样间的瞬态峰值可能漏检。</p>
 <p>未建模惯量、摩擦、末端负载、碰撞或关节硬限位。结果仅供离线路径复核，不用于驱动设备。</p>`;
}

const fileControl = `<label class="rt-import">导入轨迹<input type="file" data-import="trajectory" accept=".csv,text/csv" aria-label="导入轨迹 CSV"></label>`;
const tab = (open, name, title) =>
  `<button data-act="lab-panel" data-val="${name}" aria-pressed="${open === name}">${title}</button>`;
function formControl(s, key) {
  const [label, min, max, inc] = inputFields[key];
  return `<label>${label}<input type="number" aria-label="${label}" value="${s.lab.params[key]}" data-act="lab-${key}" step="${inc}" min="${min}" max="${max}"></label>`;
}
const modified = (s) => geometryChanged(s, ["base", "j1", "j2", "tool"]);
function configure(s, m, runs) {
  const fields = (keys) => keys.map((k) => formControl(s, k)).join("");
  const measured = !m.local || dataset(s, runs).feedback.length;
  const disabled = modified(s);
  return `<div class="rt-planner">
   <div class="rt-bloc">
    <h3>一阶跟随模型</h3>
    <div class="rt-inputs">${fields(["speed", "tau"])}</div>
    <div class="row">
      <button data-act="lab-track" class="primary" ${disabled ? "disabled" : ""}>试算当前速度</button>
      ${measured ? `<button data-act="lab-original" ${m.model ? "" : "disabled"}>回到原记录</button>` : ""}
    </div>
   </div>
   <div class="rt-bloc"><h3>约束上限</h3>
    <div class="rt-inputs">${fields(["cycleLimit", "errorLimit", "speedLimit", "accelLimit"])}</div>
   </div>
   <div class="rt-range">
    <h3>速度扫描</h3>
    <div class="rt-inputs">${fields(["slow", "fast", "count"])}</div>
    <div class="row"><button data-act="lab-scan" class="primary" ${disabled ? "disabled" : ""}>开始扫描</button>
      <span class="sub">${disabled ? "请先还原几何变换。" : "从参考路径重新计算。扫描期间不应用关键帧。"}</span>
    </div>
   </div>
 </div>`;
}
function sourcePanel(s) {
  return `<div class="rt-form">
  <div class="row"><h3>本地路径与反馈 · BASE</h3><button data-act="lab-example">填入路径样例</button></div>
  <p class="sub">按毫秒与 XYZ 毫米坐标填写。路径点之间线性插值。若追加 measured_x_mm、measured_y_mm、measured_z_mm 三列，反馈需每 5 ms 一行。</p>
  <textarea data-act="lab-text" rows="6" aria-label="轨迹 CSV" placeholder="ms,x_mm,y_mm,z_mm" spellcheck="false">${html(s.lab.text)}</textarea>
  <div class="row"><button data-act="lab-read" class="primary">载入轨迹</button><span class="sub">替换当前数据，并还原场景变换。可撤销。</span></div>
 </div>`;
}
function scanPanel(s) {
  const { scan, params } = s.lab;
  const active = pending(s);
  const edited = modified(s);
  const completed = scan.rows.length;
  const ratio = completed ? +((100 * scan.passed) / completed).toFixed(1) + "%" : "—";
  const status = scan.stopped ? "已停止" : "已完成";
  const busyLabel = s.playing ? "计算中" : "已暂停";
  const label = active ? busyLabel : status;
  const best = scan.best;
  return `<div class="rt-form">
   <div class="row"><h3>${label} · ${completed} / ${params.count} 次</h3><b>${ratio} 通过</b>
     ${active ? `<button data-act="lab-pause">${s.playing ? "暂停计算" : "继续计算"}</button><button data-act="lab-stop">停止</button>` : ""}
   </div>
   ${active ? `<progress max="${params.count}" value="${completed}" aria-label="速度扫描进度"></progress>` : ""}
   ${edited ? '<p class="sub">扫描使用原模型。请先还原几何变换再回放。</p>' : ""}
   ${!active && !edited && best ? `<div class="row"><button class="primary" data-act="lab-best">预览最快通过方案</button><span>${best.speed}% · ${best.duration} ms</span></div>` : ""}
   <div class="scroll rt-summary"><table><thead><tr><th>目标倍率</th><th>节拍 ms</th><th>偏差 mm</th><th>超限项</th></tr></thead>
    <tbody>${scan.rows
      .map(
        (row, i) => `<tr data-current="${s.lab.model && row.speed === params.speed}">
     <td><button data-act="lab-row" data-val="${i}" ${edited || active ? "disabled" : ""} aria-label="回放 ${row.speed}% 方案">${row.speed}%</button></td>
     <td>${row.duration}</td><td>${+row.error.toFixed(5)}</td>
     <td class="${row.reason ? "bad" : "good"}">${row.reason || "通过"}</td>
    </tr>`,
      )
      .join("")}</tbody>
   </table></div>
   <p class="sub">点倍率定位首段超限峰值。节拍取整到 5 ms，相邻倍率可能得到相同节拍。通过比例按测试倍率统计。</p>
 </div>`;
}
export function toolbar(s, m, runs) {
  if (!m.analytics) return "";
  const { open, error, scan } = s.lab;
  const rounded = m.model && m.effective !== s.lab.params.speed ? `（折合 ${m.effective}%）` : "";
  let panel = "";
  if (open === "profile") panel = configure(s, m, runs);
  if (open === "source") panel = sourcePanel(s);
  if (open === "results" && scan) panel = scanPanel(s);
  return `<div class="rt-tools">
   <div class="row">${tab(open, "profile", "调速试算")}${scan ? tab(open, "results", "扫描结果") : ""}${fileControl}${tab(open, "source", "编辑 CSV")}</div>
    ${m.study ? `<div class="row rt-snapshot"><b>${m.category}${m.model ? " · " + s.lab.params.speed + "%" + rounded : ""}</b><span>${m.baseline ? "原峰值 " + +m.baseline.peak.error.toFixed(4) + " → " : "峰值 "}${+m.peak.error.toFixed(5)} mm · ${m.duration} ms</span></div>` : ""}
    ${panel ? `<div class="rt-box">${panel}${error ? `<p role="alert" class="bad">${html(error)}</p>` : ""}</div>` : ""}
 </div>`;
}
export function diagnostic(s, m) {
  const a = m.analytics;
  if (!a) return "";
  const failures = a.failures;
  const i = Math.min(s.lab.issue, Math.max(0, failures.length - 1));
  const active = failures[i];
  const n = failures.length;
  const metric = (key, label, value) =>
    `<button data-act="lab-metric" data-val="${key}"><span>${label}</span><b>${value}</b></button>`;
  return `<div class="rt-metrics">
  ${metric("error", "偏差峰值", +a.peak.error.toFixed(4) + " mm")}
  ${metric("speed", "目标峰速", +a.speed.value.toFixed(1) + " mm/s")}
  ${metric("accel", "目标峰值加速度", +a.accel.value.toFixed(1) + " mm/s²")}
 </div>
 ${
   active
     ? `<div class="row rt-issues">
   <button data-act="lab-fail" data-val="${i}" class="rt-highlight">${i + 1}/${n}　${peakText(active)}</button>
   ${n > 1 ? `<button data-act="lab-fail" data-val="${(i + 1) % n}">下段超限</button>` : ""}
   <span class="sub">${active.from}–${active.to} ms</span>
 </div>`
     : `<p class="rt-pass">四项满足当前设置 · 偏差 RMS ${+a.rms.toFixed(4)} mm</p>`
 }`;
}

export const labStyles = `
 & .rt-tools{display:grid;gap:8px;margin-bottom:8px;font-size:13px;grid-template-columns:minmax(0,1fr)}
 & .rt-tools .row{gap:5px}
 & .rt-tools button,& .rt-issues button{padding-inline:8px;font-size:12px}
 & .rt-tools .row>[data-act=lab-panel][data-val=profile]{background:var(--ink);color:var(--paper);border-color:var(--ink)}
 & .rt-import{display:inline-grid;align-items:center;position:relative;min-height:32px;padding:4px 8px;border:1px solid var(--line);border-radius:6px;cursor:pointer;font-size:12px}
 & .rt-import:hover{background:var(--soft)}
 & .rt-import:focus-within{outline:2px solid var(--accent)}
 & .rt-import input{position:absolute;inset:0;cursor:pointer;width:100%;height:100%;opacity:0}
 & .rt-box{border:1px solid var(--line);border-radius:8px;padding:12px}
 & .rt-planner{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
 & .rt-bloc,& .rt-range,& .rt-form{display:grid;gap:8px;grid-template-columns:minmax(0,1fr);align-content:start}
 & .rt-range{border-top:1px solid var(--line);grid-column:1/-1;padding-top:8px}
 & .rt-form textarea{font:13px/1.6 var(--mono)}
 & .rt-inputs{display:grid;gap:8px;grid-template-columns:repeat(2,minmax(0,1fr))}
 & .rt-range .rt-inputs{grid-template-columns:repeat(3,minmax(0,1fr))}
 & .rt-inputs label{font-size:12px;color:var(--muted)}
 & .rt-inputs input{display:block;width:100%;margin-top:4px;color:var(--ink)}
 & .rt-summary{max-height:226px}
 & .rt-summary tr[data-current=true]{background:var(--tint)}
 & .rt-summary :is(td,th){text-align:right;font-size:12px;white-space:nowrap;padding:4px}
 & .rt-summary tr>:first-child{text-align:left}
 & .rt-summary button{padding-inline:6px}
 & .rt-form progress{width:100%;height:6px;border:0;accent-color:var(--blue)}
 & .rt-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-top:10px}
 & .rt-metrics button{display:grid;gap:4px;align-content:start;padding:8px 10px;font-size:12px;text-align:left;font-weight:400}
 & .rt-metrics span{color:var(--muted)}
 & .rt-metrics b{font-size:13px}
 & .rt-issues{margin-top:8px}
 & .rt-issues .rt-highlight{color:var(--bad)}
 & .rt-pass{color:var(--good);font-size:12px;margin-top:8px}
 & .rt-box [role=alert]{margin-top:8px}
 & .rt-snapshot span{font-size:12px;color:var(--muted)}
 @container work (max-width:620px){& .rt-planner{grid-template-columns:minmax(0,1fr)}}
 @container work (max-width:470px){
   & .rt-metrics button{padding:5px}
   & .rt-metrics b{font-size:12px}
   & .rt-tools button,& .rt-import{padding-inline:5px}
   & .rt-inputs input{padding-inline:4px}
   & .rt-box{padding:8px}
 }
 @media(pointer:coarse),(max-width:540px){& .rt-import{min-height:44px}}
`;
