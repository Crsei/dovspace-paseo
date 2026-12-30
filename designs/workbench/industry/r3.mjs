import { base, clamp, scenarios, settings, station } from "./station.mjs";
import { html } from "./catalog.mjs";

import {
  decimals,
  envelope,
  readScope,
  scopeHeader as csvHeader,
  scopeCsv as asCSV,
} from "./r3-signal.mjs";
import {
  position,
  section,
  eventAction,
  eventBands,
  eventPanel,
  eventsStyle,
  outputs,
  analyze,
  coverage,
  details as eventDetails,
  report as eventReport,
} from "./r3-events.mjs";

const limit = 3000;
const start = 400;
const end = 448;
const names = { motor: "驱动", lamp: "相机灯", shutter: "曝光", rail: "TP3" };
const channels = {
  motor: ["M1", "EN_DRV", "驱动使能"],
  lamp: ["L1", "LED_EN", "照明门控"],
  shutter: ["J1", "CAM_EXP", "相机曝光"],
  rail: ["U3", "VDD_3V3", "控制板电压"],
};

// Synthetic 1 ms captures. Use integer mV both for threshold checks and plotting.
function capture(label, samples) {
  const flash = label === "B" ? 416 : 424;
  const duration = label === "D" ? 1080 : 1000;
  const scope = Array.from({ length: duration + 1 }, (_, t) => ({
    t,
    motor: t >= 416 && t < 440,
    lamp: t >= flash && t < flash + 12,
    shutter: t >= flash + 2 && t < flash + 10,
    rail: samples[t - 414] ?? 3300,
  }));
  const low = scope.reduce((a, b) => (b.rail < a.rail ? b : a));
  const first = scope.find((row) => row.rail < limit);
  return { scope, low, first, label, duration, flash };
}
const traces = {
  B: capture(
    "B",
    [
      3302, 3299, 3256, 3160, 3030, 2980, 2940, 2960, 2990, 3040, 3095, 3135, 3190, 3240, 3270,
      3320, 3330, 3292, 3275, 3300, 3310, 3305, 3295, 3298, 3302, 3300, 3317, 3304, 3297,
    ],
  ),
  C: capture(
    "C",
    [
      3302, 3299, 3271, 3220, 3190, 3175, 3160, 3170, 3196, 3230, 3232, 3201, 3177, 3150, 3140,
      3153, 3198, 3230, 3266, 3303, 3320, 3300, 3318, 3302, 3280, 3298, 3317, 3304, 3297,
    ],
  ),
  D: capture(
    "D",
    [
      3302, 3299, 3270, 3211, 3170, 3158, 3144, 3152, 3160, 3188, 3216, 3186, 3135, 3102, 3080,
      3121, 3179, 3240, 3260, 3297, 3312, 3299, 3308, 3304, 3280, 3298, 3317, 3304, 3297,
    ],
  ),
};
const volts = (v) => {
  if (!Number.isInteger(v)) return decimals(v / 1000) + " V";
  return (v / 1000).toFixed(v % 10 ? 3 : 2) + " V";
};
function read(row, key) {
  if (key === "rail") return volts(row.rail);
  if (row[key] === undefined) return "未采集";
  return row[key] ? "高" : "低";
}
const boardId = (label, index) => (label === "C" && index === 2 ? "PCB-04" : "PCB-03");
const spanOf = (trace) => trace.points ?? trace.scope.slice(start, end + 1);
const imported = new WeakMap();
function customTrace(s) {
  if (!s.raw || s.editing) return null;
  let entry = imported.get(s);
  if (!entry || entry.raw !== s.raw) {
    entry = { raw: s.raw, trace: readScope(s.raw) };
    imported.set(s, entry);
  }
  const trace = entry.trace;
  return { ...trace, first: trace.points.find((p) => p.rail < s.trigger) };
}
const activeTrace = (s) => (s.caseIndex === 4 ? customTrace(s) : record(s).trace);
const fileButton = `<label class="sc-import">导入波形<input type="file" data-import="scope" accept=".csv,text/csv" aria-label="导入波形 CSV"></label>`;

function windowOf(s, trace) {
  const points = spanOf(trace);
  const first = points[0].t,
    last = points.at(-1).t;
  const offset = s.zoom === null ? 0 : position(points, s.zoom);
  const rows = s.zoom === null ? points : points.slice(offset, offset + 17);
  return {
    first,
    last,
    left: rows[0].t,
    right: rows.at(-1).t,
    rows,
    row: points[position(points, s.t)],
  };
}
function measurement(s, trace) {
  if (s.mark === null) return "";
  const { row } = windowOf(s, trace);
  const points = spanOf(trace);
  const marked = points[position(points, s.mark)];
  const delta = decimals(row.rail - marked.rail);
  return `Δt ${decimals(Math.abs(s.t - s.mark))} ms · ΔV ${delta > 0 ? "+" : ""}${delta} mV`;
}

function plotData(s, trace, pair) {
  const { left, right, rows, row } = windowOf(s, trace);
  const points = spanOf(trace);
  const analogOnly = trace.digital === false;
  const dt = trace.dt ?? 1;
  const voltages = rows.map((r) => r.rail);
  if (pair && s.compare) voltages.push(...pair.scope.slice(left, right + 1).map((p) => p.rail));
  const floor = Math.min(...(trace.points ? [] : [2900]), s.trigger - 20, ...voltages);
  const ceiling = Math.max(...(trace.points ? [] : [3350]), s.trigger + 20, ...voltages);
  const x = (t) => ((t - left) / (right - left)) * 1000;
  const y = (v) => 9 + (124 * (ceiling - v)) / (ceiling - floor);
  const rail = (line, overlay = false) =>
    `<polyline points="${envelope(line)
      .map((r) => x(r.t).toFixed(2) + "," + y(r.rail).toFixed(2))
      .join(
        " ",
      )}" stroke="${overlay ? "var(--muted)" : "var(--blue)"}" stroke-width="${overlay ? 1.5 : 2}" fill="none" vector-effect="non-scaling-stroke" ${overlay ? 'stroke-dasharray="5 4" data-overlay' : ""}/>`;
  const mark = s.mark !== null;
  const pos = x(row.t) / 10;
  const digital = ["motor", "lamp", "shutter"]
    .map((key, index) => {
      if (analogOnly || s.off.includes(key)) return "";
      const level = (r) => 181 + 48 * index - (r[key] ? 21 : 0);
      let line = `M0 ${level(rows[0])}`;
      for (let i = 1; i < rows.length; i++)
        if (rows[i][key] !== rows[i - 1][key]) line += `H${x(rows[i].t)}V${level(rows[i])}`;
      const ink = s.focus === key ? "var(--blue)" : "var(--muted)";
      return `<path d="${line}H1000" stroke="${ink}" stroke-width="1.75" vector-effect="non-scaling-stroke" fill="none"/><path d="M0 ${195 + index * 48}H1000" stroke="var(--line)"/>`;
    })
    .join("");
  const probes = (analogOnly ? ["rail"] : ["rail", "motor", "lamp", "shutter"])
    .map(
      (key) =>
        `<button data-act="probe" data-val="${key}" aria-pressed="${s.focus === key}" data-off="${s.off.includes(key)}" title="${channels[key].join(" · ")}"><span>${names[key]}</span><b>${read(row, key)}</b></button>`,
    )
    .join("");
  const threshold = y(s.trigger);
  const selected = channels[s.focus];
  const measured = measurement(s, trace);
  return {
    x,
    y,
    row,
    rows,
    left,
    right,
    points,
    dt,
    analogOnly,
    mark,
    pos,
    measured,
    selected,
    threshold,
    digital,
    probes,
    rail,
  };
}

function jumpControls(s, trace, row, points) {
  return `<div class="sc-jump row"><button data-act="first" ${trace.first ? "" : "disabled"}>首次越限</button><button data-act="low">最低点</button>
     <button data-act="steady">起点</button>
     <button data-act="zoom" aria-pressed="${s.zoom !== null}" ${points.length <= 17 ? "disabled" : ""}>${s.zoom === null ? "放大区间" : "完整区间"}</button>
     <b class="sc-read ${row.rail < (s.caseIndex === 4 ? s.trigger : limit) ? "bad" : ""}">${row.t} ms · ${volts(row.rail)}</b></div>
`;
}

function timeScale(duration) {
  if (duration < 0.001) return [1e6, "ns"];
  if (duration < 1) return [1e3, "µs"];
  if (duration >= 1e4) return [0.001, "s"];
  return [1, "ms"];
}
// Keep tick labels short even on the nanosecond scale. Use the left edge
// as the origin if an absolute timestamp would hide the sample spacing.
function axisOf(left, right) {
  const duration = decimals(right - left);
  const [scale, unit] = timeScale(duration);
  const absolute = Math.max(Math.abs(left), Math.abs(right)) * scale;
  const relative = absolute >= 1e4 || absolute > duration * scale * 10;
  const origin = relative ? 0 : left;
  const ticks = Array.from({ length: 5 }, (_, i) => {
    const number = (origin + (duration * i) / 4) * scale;
    return `<span>${+number.toPrecision(5)}</span>`;
  }).join("");
  return { ticks, title: (relative ? "Δt" : "时间") + " / " + unit, relative };
}

function instrument(s, trace, pair) {
  const {
    x,
    y,
    rows,
    row,
    left,
    right,
    points,
    dt,
    analogOnly,
    mark,
    pos,
    measured,
    selected,
    threshold,
    digital,
    probes,
    rail,
  } = plotData(s, trace, pair);
  const axis = axisOf(left, right);
  return `${jumpControls(s, trace, row, points)}
   <div class="sc-instrument" data-analog="${analogOnly}">
     <div class="sc-head row"><b>TP3 / V</b>${pair ? `<label><input data-act="compare" type="checkbox" ${s.compare ? "checked" : ""}> 叠加 ${pair.label} · 虚线</label>` : ""}<span class="sub">${axis.relative ? "起点 " + left + " ms · " : ""}${dt} ms / 点</span></div>
     <div class="sc-channels">
      <div class="sc-probes">${probes}</div>
      <div class="sc-stage" data-start="${left}" data-span="${right - left}">
        <svg class="sc-wave" viewBox="0 0 1000 ${analogOnly ? 147 : 291}" preserveAspectRatio="none" role="img" aria-label="TP3 电压、驱动、相机灯与曝光的同步波形">
          <path d="M0 147H1000" stroke="var(--line)"/>${eventBands(s, trace, x, left, right, points)}
          ${
            s.off.includes("rail")
              ? ""
              : `<g data-signal="rail">
          <path d="M0 ${threshold}H1000" stroke="${s.trigger === limit ? "var(--bad)" : "var(--blue)"}" stroke-dasharray="5 5" vector-effect="non-scaling-stroke"/>
          ${pair && s.compare ? rail(pair.scope.slice(left, right + 1), true) : ""}
          ${rail(rows)}</g>`
          }${digital}
        </svg>
        ${s.off.includes("rail") ? "" : `<span class="sc-limit" style="top:${threshold / (analogOnly ? 1.47 : 2.91)}%">${volts(s.trigger).split(" ")[0]}</span>`}
        ${mark && s.mark >= left && s.mark <= right ? `<i style="left:${x(s.mark) / 10}%"></i>` : ""}
        <i class="sc-cross" style="left:${pos}%">${s.off.includes("rail") ? "" : `<b style="top:${y(row.rail) / (analogOnly ? 1.47 : 2.91)}%"></b>`}</i>
        <div class="sc-axis">${axis.ticks}</div>
      </div>
      <span class="sub">${axis.title}</span>
      <input type="range" data-act="time" min="${left}" max="${right}" step="${dt}" value="${s.t}" aria-label="采样游标" aria-valuetext="${s.t} 毫秒">
     </div>
     <div class="sc-toolbar row"><button data-act="mark" aria-pressed="${mark}">${mark ? "移除标记" : "标记此刻"}</button>
       <span>${selected[0]} · ${selected[1]} · ${selected[2]} ${read(row, s.focus)}</span>${mark ? `<b>${s.mark} ms · ${measured}</b>` : ""}
     </div>
   </div>`;
}

function localView(s) {
  const trace = customTrace(s);
  if (!trace) {
    const controls = `<div class="stack">
    <div class="sc-files">${fileButton}<button data-act="example">填入样例</button></div>
    <label for="csv">粘贴等间隔波形 · 时间与电压两列，也可追加三路 0 / 1 电平。</label>
    <textarea spellcheck="false" maxlength="1048576" id="csv" rows="7" data-act="paste" aria-label="波形 CSV" placeholder="${csvHeader}">${html(s.paste)}</textarea>
    <div class="row"><button class="primary" data-act="load">读取波形</button>${s.raw ? '<button data-act="discard">返回上次波形</button>' : ""}</div>
    ${s.error ? `<p role="alert" class="bad">${html(s.error)}</p>` : ""}
    <p class="sub">支持 ms、us 或 s 和 TP3_mV 或 TP3_V。数据留在浏览器里，不会更改工位原始记录。</p>
   </div>`;
    return {
      html: controls,
      verdict: s.raw
        ? "正在编辑，原始波形仍可恢复。"
        : "可读取示波器 CSV，检索压降、曝光与照明的时序异常。",
      tone: "info",
      facts: [
        ["时段", "—"],
        ["最低电压", "—"],
        ["采样点", "—"],
      ],
      evidence: `<p>表头</p><code>${csvHeader}</code>`,
      handoff: "待提供本地 CSV。",
    };
  }
  const { points, low, first } = trace;
  const range = `${points[0].t}–${points.at(-1).t} ms`;
  const metrics = analyze(s, points);
  const worst = first ? "首次越限 " + first.t + " ms" : "未低于参考线";
  const verdict = `本地片段 · 最低 ${volts(low.rail)}，${worst}。${metrics.dark ? "曝光缺照明 " + metrics.dark + " 段。" : ""}`;
  const index = position(points, s.t);
  const near = points.slice(Math.max(0, index - 2), index + 3);
  return {
    verdict,
    tone: first || metrics.dark ? "bad" : "info",
    facts: [
      ["时段", range],
      ["最低电压", volts(low.rail)],
      ["采样点", String(points.length)],
    ],
    html: `<div class="stack"><div class="sc-files"><b>${points.length} 点 · ${range}</b>${fileButton}</div>
   ${instrument(s, trace)}${eventPanel(s, points)}
   <div class="row"><button data-act="edit">编辑 CSV</button><span class="sub">${coverage(metrics)}</span></div></div>`,
    evidence: `<p>本地输入 · 游标 A 在第 ${index + 2} 行</p>${eventDetails(s, points)}<pre>${asCSV(near)}</pre>`,
    handoff: `${verdict} ${range}。${eventReport(s, points)} 游标 A ${s.t} ms · ${volts(points[index].rail)}。${measurement(s, trace)} 仅为本地片段，未核实来源。`,
  };
}
const request =
  "请同步采集 TP3 对 GND、M1 驱动使能、L1 照明门控、J1 曝光与同工况轨迹，保留共同触发时刻和完整周期。";
function assess({ config, first, low, mismatch, missing, absent }) {
  const outcome = `最低 ${volts(low.rail)} · ${first ? "越限" : "达标"}`;
  let verdict = `${config}${config === "D" ? " 补采样例" : ""} · ${outcome}${first ? "，首次在 " + first.t + " ms 低于 3.00 V。" : "，仅核对本周期。"}`;
  let tone = first ? "bad" : "ok";
  if (mismatch) {
    verdict = `${mismatch}，仅可单独查看 ${config}。`;
    tone = "warn";
  }
  if (absent) {
    verdict = missing;
    tone = "warn";
  }
  return { outcome, verdict, tone };
}
function record(s) {
  const { config, caseIndex } = s;
  const absent = config === "A" || (config === "D" && !s.supplement);
  const fromC = config === "D" && absent && s.reference;
  const trace = absent && !fromC ? null : traces[fromC ? "C" : config];
  const mismatch = ["", "缺少共同触发基准", "板卡版本不一致"][caseIndex] || "";
  const noRef = caseIndex === 1;
  const id = `工况 ${config} · ${settings(config)}`;
  const missing = `${config} 缺少 ${scenarios[config].path} 同工况记录，需补采 TP3 与曝光。`;
  if (!trace) return { absent, fromC, id, verdict: missing, tone: "warn" };
  const alternate = config === "B" ? "C" : "B";
  const pair = config !== "D" && !mismatch ? traces[alternate] : null;
  const { label, first, low, flash } = trace;
  const row = trace.scope[s.t];
  const board = boardId(label, caseIndex);
  const rec = `${label} · ${board} · ${noRef ? "独立时标" : "触发 SYNC-1"} · 0–${trace.duration} ms`;
  const { outcome, verdict, tone } = assess({ config, first, low, mismatch, missing, absent });
  const sample = `${s.t} ms · ${volts(row.rail)}`;
  const blink = `照明 ${flash}–${flash + 12} ms · 曝光 ${flash + 2}–${flash + 10} ms`;
  let contrast = "";
  if (pair) contrast = "B → C · 灯与曝光后移 8 ms，保持 G2 和 T0，核对曝光是否仍在照明窗内。";
  if (mismatch) contrast = "隔离显示原波形，停止叠加和时序归因。";
  return {
    id,
    trace,
    absent,
    fromC,
    pair,
    mismatch,
    board,
    rec,
    noRef,
    sample,
    outcome,
    verdict,
    tone,
    blink,
    contrast,
  };
}
function note(s, data) {
  if (data.fromC) return "C · T0 仅供参照。D 的 T1 缺少同步波形。";
  if (data.mismatch) return data.mismatch + "。" + data.contrast;
  if (s.config === "D") return "D · 独立补采教学样例。原缺口保留，仍需现场同步联测。";
  return "";
}
function details(s, data) {
  const { fromC, rec, contrast, mismatch, absent, pair, trace } = data;
  const { config, caseIndex } = s;
  const { label } = trace;
  const comparePair = pair ? [traces.B, traces.C] : [trace];
  return `<p>${fromC ? "C · 仅供参照。" : ""}${rec} · 1 ms 间隔 · TP3 相对 GND</p>
    <p>${contrast}${mismatch ? mismatch + "。" : ""}${config === "D" && !absent ? "载入独立补采样例，D 的初始记录仍缺电压与曝光。" : ""}</p>
    <div class="scroll"><table><thead><tr><th>记录</th><th>最低点</th><th>首次越限</th><th>曝光窗</th></tr></thead><tbody>
    ${comparePair.map((a) => `<tr><td>${a.label} · ${boardId(a.label, caseIndex)}</td><td>${a.low.t} ms / ${volts(a.low.rail)}</td><td>${a.first ? a.first.t + " ms" : "无"}</td><td>${a.flash + 2}–${a.flash + 10} ms</td></tr>`).join("")}</tbody></table></div>
    <p>${label} 当前游标及相邻采样</p>
    <div class="scroll"><table><thead><tr><th>行</th><th>ms</th><th>TP3</th><th>M1</th><th>L1</th><th>J1</th></tr></thead><tbody>
    ${trace.scope
      .slice(s.t - 2, s.t + 3)
      .map(
        (r) =>
          `<tr ${r.t === s.t ? 'style="background:var(--tint)"' : ""}><td>${r.t + 1}</td><td>${r.t}</td><td>${volts(r.rail)}</td><td>${Number(r.motor)}</td><td>${Number(r.lamp)}</td><td>${Number(r.shutter)}</td></tr>`,
      )
      .join("")}</tbody></table></div>
    <p>合成记录中只在 400–448 ms 窗口设置电压扰动。M1 的高电平从 416 ms 到 440 ms，不含末端。VDD_3V3 供电路径经 U3 至控制板。仅凭低谷和触发同刻不足以判断故障原因。</p>`;
}
function report(data) {
  const { id, verdict, absent, fromC, rec, blink, sample, outcome, trace, contrast } = data;
  const ref = fromC ? "C 的 T0 记录仅供参照，不能用作 D 的证据。" : "目标记录未提供。";
  const observation = absent
    ? ref
    : `${rec}，采样间隔 1 ms。
${blink}。游标 ${sample}。${outcome} @ ${trace.low.t} ms。${contrast}`;
  return `复测请求 · ${id} · 教学波形
${verdict}
${observation}
${request} 验证最低电压 ≥ 3.00 V，核查曝光窗与周期预算。相关性不能证明器件故障。`;
}
function readings(config, data) {
  const { absent, trace } = data;
  const unavailable = data.mismatch ? "不可比" : "缺记录";
  const sampled = !absent && !data.mismatch;
  const first = trace?.first;
  const instant = first ? first.t + " ms" : "未越限";
  return [
    ["工况", config === "D" && !absent ? "D 补采" : config],
    ["最低电压", sampled ? volts(trace.low.rail) : unavailable],
    ["首次越限", sampled ? instant : unavailable],
  ];
}
function sidebar(s, trace) {
  const disabled = trace ? "" : "disabled";
  const rows = trace ? spanOf(trace) : [];
  const first = rows.find((r) => r.rail < s.trigger);
  const left = `<section class="ed-group"><h3>采样通道</h3><div>${(trace?.digital === false
    ? ["rail"]
    : ["rail", "motor", "lamp", "shutter"]
  )
    .map(
      (key) => `<div class="ed-line">
    <button class="ed-row" data-act="probe" data-val="${key}" aria-pressed="${s.focus === key}" ${disabled}>${names[key]}<small>${channels[key][0]}</small></button>
    <label style="padding:6px"><input type="checkbox" aria-label="显示${names[key]}" data-act="signal-${key}" ${s.off.includes(key) ? "" : "checked"} ${disabled}></label>
  </div>`,
    )
    .join("")}</div>
  <button data-act="reveal" ${s.off.length ? "" : "disabled"}>全部显示</button></section>
  <section class="ed-group"><h3>触发电平</h3>
    <label class="stack">TP3 · mV<input type="number" data-act="trigger" min="-60000" max="60000" value="${s.trigger}" ${disabled}></label>
    <button data-act="find" ${first ? "" : "disabled"}>${first ? "首次低于 · " + first.t + " ms" : "没有触发点"}</button>
    <p class="sub">${s.caseIndex === 4 ? "本地片段使用此参考线。" : "事件参考线可调，工况要求固定为 3.00 V。"}</p></section>`;
  const right = trace
    ? `<section class="ed-group"><h3>双游标测量</h3>
     <label class="stack">A · 时间 (ms)<input type="number" data-act="sample-a" step="${trace.dt ?? 1}" min="${rows[0].t}" max="${rows.at(-1).t}" value="${s.t}"></label>
     <label class="stack">B · 时间 (ms)<input type="number" data-act="sample-b" step="${trace.dt ?? 1}" min="${rows[0].t}" max="${rows.at(-1).t}" value="${s.mark ?? ""}" placeholder="输入时间或标记"></label>
     <output>${measurement(s, trace) || "在波形上定位 A，再标记 B"}</output>
     <label><input type="checkbox" data-act="clip" ${s.clip ? "checked" : ""} ${s.mark === null || s.mark === s.t ? "disabled" : ""}> 仅导出两点间的采样</label>
     </section><section class="ed-group"><h3>${channels[s.focus][1]}</h3><span>${channels[s.focus][2]} · ${read(windowOf(s, trace).row, s.focus)}</span></section>`
    : `<section class="ed-group"><h3>双游标测量</h3><p class="sub">读取有效采样后可选择时间范围。</p></section>`;
  return { left, right };
}
function view(s) {
  const trace = activeTrace(s);
  return { ...sidebar(s, trace), ...content(s) };
}
function content(s) {
  if (s.caseIndex === 4) return localView(s);
  const data = record(s);
  const { tone, verdict, trace, board, id, absent, fromC, pair, blink, contrast } = data;
  const handoff = report(data);
  const { config } = s;
  const facts = readings(config, data);
  const buttons =
    config === "D"
      ? `<div class="row">${absent ? `<button data-act="reference" aria-pressed="${fromC}">查看 C 的记录</button>` : ""}
    <button data-act="supplement">${absent ? "载入 D 补采样例" : "返回缺证状态"}</button></div>`
      : "";
  const header =
    station(config, configLabels) +
    `<div class="sc-source sc-files">${fileButton}<button data-act="paste-mode">粘贴 CSV</button>${trace ? `<button data-act="open-events">事件 · ${analyze(s, spanOf(trace)).events.length}</button>` : ""}</div>`;
  if (!trace)
    return {
      tone,
      verdict,
      handoff,
      facts,
      evidence: `<p>${id}</p><p>${request}</p>`,
      html: `${header}<div class="stack"><div class="stn-note">${verdict}${config === "D" ? "C 的 T0 与 D 的 T1 不同。" : ""}</div>${buttons}<p>${request}</p></div>`,
    };
  const status = note(s, data);
  return {
    tone,
    verdict,
    facts,
    handoff:
      handoff +
      (data.absent ? "" : "\n" + eventReport(s, spanOf(trace))) +
      (s.mark === null ? "" : `\n游标 ${s.mark} → ${s.t} ms · ${measurement(s, trace)}。`),
    evidence: details(s, data) + eventDetails(s, spanOf(trace)),
    html: `${header}<div class="stack">${buttons}${status ? `<div class="stn-note">${status}</div>` : ""}
      ${instrument(s, trace, pair)}
      <div class="sc-summary"><span>${blink} · 右端不含</span><span>${board} · ${data.noRef ? "独立时标" : "SYNC-1"}</span></div>
      ${pair ? `<p class="sub">${contrast}</p>` : ""}
      ${eventPanel(s, spanOf(trace))}
    </div>`,
  };
}
const configLabels = { A: "A · G1", B: "B · P0", C: "C · P1", D: "D · T1" };
function loadScope(s, text) {
  const trace = readScope(text);
  Object.assign(s, {
    raw: text,
    editing: false,
    paste: "",
    caseIndex: 4,
    config: null,
    t: trace.low.t,
    focus: "rail",
    off: [],
    mark: null,
    zoom: null,
    error: "",
    clip: false,
    cursorPage: 0,
  });
  imported.set(s, { raw: text, trace });
}
function editSamples(s, key, value) {
  if (key === "example") {
    s.paste = asCSV(spanOf(traces.B));
    s.error = "";
  }
  if (key === "paste") s.paste = value;
  if (key === "edit") {
    s.editing = true;
    s.paste = s.raw;
  }
  if (key === "paste-mode") {
    s.caseIndex = 4;
    s.config = null;
    s.editing = true;
    s.paste = "";
    s.mark = s.zoom = null;
  }
  if (key === "discard") {
    s.editing = false;
    s.error = "";
    s.paste = "";
  }
  if (key === "load" || key === "read-scope") {
    try {
      loadScope(s, key === "load" ? s.paste : value);
    } catch (e) {
      s.error = e.message;
    }
  }
}
function measureAt(s, key, value) {
  const trace = activeTrace(s);
  if (!trace) return;
  const points = spanOf(trace);
  const { first, left, right } = windowOf(s, trace);
  if (key === "time") s.t = points[position(points, Math.min(right, Math.max(left, +value)))].t;
  if (key === "mark") s.mark = s.mark === null ? s.t : null;
  if (key === "zoom") {
    const center = position(points, s.t);
    s.zoom =
      s.zoom === null && points.length > 17
        ? points[clamp(center - 8, 0, points.length - 17)].t
        : null;
  }
  if (key === "first" && trace.first) s.t = trace.first.t;
  if (key === "low") s.t = trace.low.t;
  if (key === "steady") s.t = first;
  if (["first", "low", "steady"].includes(key)) {
    s.focus = "rail";
    s.off = s.off.filter((k) => k !== "rail");
    if (s.t < left || s.t > right) s.zoom = null;
  }
}
function sampleAction(s, key, value) {
  const trace = activeTrace(s);
  if (!trace) return;
  const rows = spanOf(trace);
  if (key === "sample-b") s.mark = value === "" ? null : rows[position(rows, +value)].t;
  else if (key === "find") {
    s.t = rows.find((r) => r.rail < s.trigger)?.t ?? s.t;
    s.off = s.off.filter((k) => k !== "rail");
    s.focus = "rail";
  } else if (value) s.t = rows[position(rows, +value)].t;
  if (s.mark === null || s.mark === s.t) s.clip = false;
  s.zoom = null;
}
function adjustInstrument(s, key, value) {
  if (key.startsWith("signal-")) {
    const name = key.slice(7);
    s.off = s.off.filter((k) => k !== name);
    if (value !== "1") s.off.push(name);
  }
  if (key === "reveal") s.off = [];
  if (key === "trigger" && value !== "") s.trigger = clamp(value, -60000, 60000);
  if (key === "min-width" && value !== "") s.minWidth = clamp(value, 1, 32768);
  if (key === "clip") s.clip = value === "1";
  if (["config", "edit", "load", "supplement", "mark", "reference"].includes(key)) s.clip = false;
  if (["config", "load", "supplement", "reference", "trigger", "min-width"].includes(key))
    s.cursorPage = 0;
  if (["sample-a", "sample-b", "find"].includes(key)) {
    sampleAction(s, key, value);
    return true;
  }
  if (["event-page", "event"].includes(key)) {
    const trace = activeTrace(s);
    if (trace) eventAction(s, spanOf(trace), key, value);
    return true;
  }
  return false;
}
const wired = new WeakSet();
export default {
  title: "供电与曝光",
  question: "错开灯与驱动，TP3 电压能否保持在 3.00 V 以上？",
  instruction: "导入 CSV 后，点低电压或曝光事件查看波形。切到 C 比较样例时序。",
  source: "合成波形 · 本地分析",
  material:
    "可导入 CSV 或粘贴等间隔采样。表头 ms,TP3_mV,M1,L1,J1，M1 驱动、L1 照明、J1 曝光为 0 或 1。也可只给时间与电压。支持 ms、us、s（可加 time_ 前缀），电压用 mV 或 V（可加 TP3_）。支持 2–32,768 行、1 MiB，±24 小时、±60 V，最小单位为 1 ns 和 1 µV。外部文件不加入工位联评。",
  cases: ["原始采样", "缺触发基准", "板卡版本不同", "D 补采样例", "本地 CSV"],
  init(index = 0) {
    return {
      caseIndex: index,
      config: ["B", "B", "B", "D", null][index],
      t: index === 3 ? 428 : 420,
      focus: "rail",
      compare: true,
      supplement: index === 3,
      reference: false,
      mark: null,
      zoom: null,
      raw: "",
      editing: false,
      error: "",
      minWidth: 1,
      cursorPage: 0,
      paste: "",
      off: [],
      trigger: 3000,
      clip: false,
    };
  },
  dirty: (s) => Boolean(s.paste || s.raw),
  async readFiles(files, key) {
    if (key !== "scope" || files.length !== 1 || files[0].size > 1024 * 1024)
      throw Error("请选择一个 1 MiB 以内的波形 CSV。");
    const value = new TextDecoder("utf-8", { fatal: true }).decode(await files[0].arrayBuffer());
    const trace = readScope(value);
    return {
      action: "read-scope",
      value,
      message: "已载入 " + trace.points.length + " 个样本，间隔 " + trace.dt + " ms。",
    };
  },
  outputs(s) {
    const data = s.caseIndex === 4 ? { trace: customTrace(s) } : record(s);
    if (!data.trace || data.absent) return [];
    return outputs(s, spanOf(data.trace));
  },
  export(s) {
    const data = s.caseIndex === 4 ? { trace: customTrace(s) } : record(s);
    if (!data.trace || data.absent) return { text: "", help: data.verdict || "请先读取本地波形。" };
    const trace = data.trace;
    const cropped = s.clip && s.mark !== null && s.mark !== s.t;
    const rows = cropped ? section(spanOf(trace), s) : spanOf(trace);
    return {
      name: `TP3-${s.caseIndex === 4 ? "local" : s.config}-${String(rows[0].t).replaceAll(".", "p")}-${String(rows.at(-1).t).replaceAll(".", "p")}ms.csv`,
      text: asCSV(rows),
      help: `${data.rec ? "教学记录 " + data.rec + "。" : "本地输入。"}${data.mismatch || ""} 导出 ${rows.length} 行，时间为毫秒，电压为毫伏。${trace.digital === false ? "仅含模拟通道。" : "M1、L1、J1 分别为驱动、照明和曝光。"}可在「本地 CSV」重新读取。`,
    };
  },
  view,
  act(s, key, value) {
    if (adjustInstrument(s, key, value)) return;
    if (["example", "edit", "load", "paste", "discard", "read-scope", "paste-mode"].includes(key))
      return editSamples(s, key, value);
    if (key === "config" && Object.hasOwn(scenarios, value)) {
      s.config = value;
      if (value !== "D" && s.caseIndex === 3) {
        s.caseIndex = 0;
        s.supplement = false;
      }
      s.reference = false;
    }
    if (key === "probe" && Object.hasOwn(channels, value)) s.focus = value;
    if (key === "compare") s.compare = value === "1";
    if (key === "reference") s.reference = !s.reference;
    if (key === "supplement") {
      s.reference = false;
      s.supplement = !s.supplement;
      s.caseIndex = s.supplement ? 3 : 0;
      s.t = 428;
    }
    if (["config", "reference", "supplement"].includes(key)) s.mark = s.zoom = null;
    measureAt(s, key, value);
    if (s.mark === s.t) s.clip = false;
  },
  setup(root, s, send) {
    const link = root.querySelector('[data-act="open-events"]');
    if (link && !wired.has(link)) {
      wired.add(link);
      link.addEventListener("click", () => root.querySelector(".sc-events")?.focus());
    }
    const area = root.querySelector(".sc-stage");
    if (!area || wired.has(area)) return;
    wired.add(area);
    const scrub = (e) => {
      const rect = area.getBoundingClientRect();
      const t = +area.dataset.start + ((e.clientX - rect.left) * area.dataset.span) / rect.width;
      if (s.t !== t) send("time", t);
    };
    area.addEventListener("pointerdown", (e) => {
      if (e.button === 0 && e.isPrimary) {
        area.setPointerCapture(e.pointerId);
        scrub(e);
      }
    });
    area.addEventListener("pointermove", (e) => {
      if (area.hasPointerCapture(e.pointerId)) scrub(e);
    });
  },
};
export const styles = () =>
  base(
    eventsStyle +
      `
& .sc-source{margin-bottom:8px;justify-content:flex-start}
& .sc-source button{font-size:12px}
& .sc-source [data-act=open-events]{margin-left:auto}
& .sc-events{scroll-margin-block:64px}
& .sc-axis span{white-space:nowrap;font-size:10px}
& [data-analog=true] .sc-probes{grid-template-rows:1fr}
& .sc-probes [data-off=true]{text-decoration:line-through;color:var(--muted)}
& .sc-read{margin-left:auto;font:600 14px var(--mono)}
& .sc-instrument{border:1px solid var(--line);border-radius:7px;min-width:0;overflow:hidden}
& .sc-head,& .sc-toolbar,& .sc-summary{font-size:12px;gap:14px}
& .sc-summary{display:flex;flex-wrap:wrap;justify-content:space-between;gap:4px}
& .sc-toolbar,& .sc-head{padding:6px 10px}
& .sc-toolbar{border-top:1px solid var(--line);font-family:var(--mono);gap:10px}
& .sc-toolbar button{font-family:inherit}
& .sc-head{border-bottom:1px solid var(--line);background:var(--ground)}
& .sc-head label{cursor:pointer;display:flex;align-items:center;gap:4px;min-height:28px}
& .sc-head span{margin-left:auto}
& .sc-channels{display:grid;grid-template-columns:clamp(94px,16cqw,139px) minmax(0,1fr);grid-template-rows:clamp(228px,calc(100dvh - 395px),476px) auto;align-items:stretch}
& .sc-channels>.sub{padding:18px 10px 8px;align-self:end}
& .sc-channels input{width:calc(100% - 28px);margin:15px 14px 0}
& .sc-probes{display:grid;grid-template-rows:147fr repeat(3,48fr);border-right:1px solid var(--line)}
& .sc-probes button{display:flex;align-items:center;justify-content:space-between;gap:3px;border:none;border-bottom:1px solid var(--line);border-radius:0;padding:1px 8px;font-size:12px}
& .sc-probes button[aria-pressed=true]{background:var(--blue-tint);color:var(--blue);box-shadow:inset 2px 0 currentColor}
& .sc-probes button:first-child{justify-content:center;flex-direction:column}
& .sc-probes b{font:550 13px var(--mono);white-space:normal;overflow-wrap:anywhere;max-width:100%}
& .sc-stage{position:relative;margin:0 22px;touch-action:pan-y;cursor:crosshair;user-select:none;background:linear-gradient(90deg,var(--line) 1px,transparent 1px) 0 0/6.25% 100%,linear-gradient(var(--line) 1px,transparent 1px) 0 0/100% 12.63%}
& .sc-wave{display:block;width:100%;height:100%}
& .sc-stage i{position:absolute;top:0;height:100%;border-left:1px dashed var(--muted);pointer-events:none}
& i.sc-cross{border-left:1px solid var(--ink)}
& .sc-cross b{position:absolute;transform:translate(-55%,-50%);width:10px;height:10px;border:2px solid var(--paper);background:var(--blue);border-radius:50%;box-shadow:0 0 0 1px var(--blue)}
& .sc-limit{position:absolute;left:0;background:var(--paper);font:11px var(--mono);color:var(--bad);transform:translateY(-100%)}
& .sc-axis{position:absolute;left:-11px;right:-11px;bottom:-17px;display:flex;justify-content:space-between;color:var(--muted);font:11px var(--mono)}
& #csv{font:13px/1.6 var(--mono)}
@container work (max-width:520px){
 & .sc-channels{grid-template-columns:74px minmax(0,1fr);grid-template-rows:282px auto}
 & .sc-probes button{font-size:11px;padding-inline:5px}
 & .sc-probes b{font-size:11px}
 & .sc-toolbar{gap:6px}
 & .sc-jump button{font-size:12px;padding-inline:6px}
 & .sc-read{margin:0}
 & .sc-head{gap:4px}
 & .sc-axis span:nth-child(even){display:none}
}
@container work (max-width:350px){
 & .sc-axis span:nth-child(3){display:none}
 & .sc-read{font-size:12px}
}
`,
    ".r3",
  );
