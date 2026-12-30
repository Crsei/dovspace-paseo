import { eventCsv, measureRange, scan, decimals } from "./r3-signal.mjs";
import { csvText } from "./csv.mjs";

const pagesize = 6;
const cached = new WeakMap();
export function analyze(s, points) {
  const result = cached.get(s);
  if (result?.start === points[0] && result.level === s.trigger && result.minWidth === s.minWidth)
    return result;
  const metrics = {
    start: points[0],
    level: s.trigger,
    minWidth: s.minWidth,
    ...scan(points, s.trigger, s.minWidth),
    stats: measureRange(points),
  };
  cached.set(s, metrics);
  return metrics;
}

export const position = (points, time) => {
  const dt = (points.at(-1).t - points[0].t) / (points.length - 1);
  const index = Math.round((time - points[0].t) / dt);
  return Math.max(0, Math.min(points.length - 1, index));
};
export function section(points, s) {
  if (s.mark === null || s.mark === s.t) return points;
  const a = position(points, s.t),
    b = position(points, s.mark);
  return points.slice(Math.min(a, b), Math.max(a, b) + 1);
}

export function coverage(metrics) {
  if (metrics.exposed === null) return "无数字通道";
  return metrics.exposed ? metrics.lit + " / " + metrics.exposed + " 点有照明" : "无曝光采样";
}

export function eventAction(s, points, key, value) {
  const metrics = analyze(s, points);
  if (key === "event-page") {
    const end = Math.ceil(metrics.events.length / pagesize) - 1;
    s.cursorPage = Math.max(0, Math.min(end, +value));
  } else if (key === "event") {
    const event = metrics.events[+value];
    if (!event) return;
    s.mark = event.start;
    s.t = event.peak;
    s.clip = false;
    s.focus = event.kind === "low" ? "rail" : "shutter";
    s.off = s.off.filter(
      (name) => name !== "rail" && (event.kind === "low" || !["lamp", "shutter"].includes(name)),
    );
    const index = position(points, s.t);
    s.zoom =
      (points.length > 120 || s.zoom !== null) && points.length > 17
        ? points[Math.max(0, Math.min(points.length - 17, index - 8))].t
        : null;
  }
}

export function eventBands(s, trace, x, left, right, span) {
  const metrics = analyze(s, span);
  const dt = trace.dt ?? 1;
  const active = metrics.events.filter(
    (row) => row.start <= right && (row.end ?? right + dt) > left,
  );
  // Very dense captures use a one-pixel presence bin per channel. Counts,
  // limits and jumps retain the exact timestamps and original row numbers.
  let priorLow = -1,
    priorDark = -1;
  const boxes = [];
  for (const hit of active) {
    const enabled = hit.kind === "low" ? !s.off.includes("rail") : !s.off.includes("shutter");
    if (!enabled) continue;
    const lo = Math.min(999, Math.max(0, Math.floor(x(hit.start))));
    const hi = Math.min(1000, Math.ceil(x(hit.end ?? right)));
    const low = hit.kind === "low";
    if ((low && priorLow === lo) || (!low && priorDark === lo)) continue;
    if (low) priorLow = lo;
    else priorDark = lo;
    boxes.push(`M${lo} ${low ? 2 : 246}h${Math.max(1, hi - lo)}v${low ? 140 : 43}H${lo}Z`);
  }
  return boxes.length ? `<path fill="var(--bad)" opacity=".115" d="${boxes.join("")}"/>` : "";
}

const fixedV = (value) => +(value / 1000).toFixed(6) + " V";
const duration = (e) => (e.partial ? "≥ " : "") + e.duration + " ms";
function eventLine(s, e, index) {
  const active = s.t === e.peak && s.mark === e.start;
  const value = e.kind === "low" ? fixedV(e.min) : "缺照明";
  return `<button data-act="event" data-val="${index}" aria-pressed="${active}" title="定位 ${e.peak} ms 最低点，起点作为 B 游标">
  <span>${e.kind === "low" ? "低电压" : "曝光"}</span>
  <span>${e.start} ms</span><span>${duration(e)}</span><b>${value}</b>
 </button>`;
}

export function eventPanel(s, points) {
  const analysis = analyze(s, points);
  const { events, low, dark } = analysis;
  const p = pagesize * Math.min(s.cursorPage, Math.max(0, Math.ceil(events.length / pagesize) - 1));
  const rows = section(points, s);
  const stats = points === rows ? analysis.stats : measureRange(rows);
  return `<section class="sc-events" tabindex="-1" aria-label="波形事件">
  <div class="row sc-kicker"><h3>事件检索</h3><span>低电压 ${low} 段</span>${dark === null ? "" : `<span>曝光缺照明 ${dark} 段</span>`}</div>
  <div class="sc-filter"><span class="sub">参考线 ${s.trigger} mV</span><label>至少 <input type="number" min="1" max="32768" value="${s.minWidth}" data-act="min-width" aria-label="最短事件点数"> 点</label></div>
  ${
    events.length
      ? `<div class="sc-titles"><span>类别</span><span>起始</span><span>持续</span><span>片段</span></div>
   ${events
     .slice(p, p + pagesize)
     .map((e, i) => eventLine(s, e, i + p))
     .join("")}
   <div class="row sc-nav"><span class="sub">点事件定位波形 · ${events.length} 条</span>
     ${events.length > pagesize ? `<button data-act="event-page" data-val="${p / pagesize - 1}" ${!p ? "disabled" : ""}>上页</button><button data-act="event-page" data-val="${p / pagesize + 1}" ${p + pagesize >= events.length ? "disabled" : ""}>下页</button>` : ""}
   </div>`
      : `<p class="sub">${low + dark ? "当前点数下没有事件。缩短最短点数后再看。" : "未发现低于参考线的采样" + (dark === null ? "。" : "或曝光缺照明事件。")}</p>`
  }
  <div class="sc-stats"><b>${rows === points ? "全段" : "双游标间"} · ${rows.length} 点</b><span>峰峰 ${decimals(stats.span)} mV</span><span>均值 ${fixedV(stats.mean)}</span><span>有效值 ${fixedV(stats.rms)}</span></div>
 </section>`;
}

export function details(s, points) {
  const results = analyze(s, points);
  return `<p>检索覆盖 ${points[0].t}–${points.at(-1).t} ms 的 ${points.length} 个样本。TP3 严格低于 ${s.trigger} mV 共 ${results.low} 段。${coverage(results)}。${results.dark === null ? "" : "曝光为高且照明为低共 " + results.dark + " 段。"}</p>
  <p>事件始于首个异常样本，止于首个恢复样本（右端不含）。观察窗两端发生截断时，以 ≥ 表示已知时长。筛选不少于 ${s.minWidth} 个连续点的事件。电压有效值按所选样本平方均值开根计算，含直流分量。</p>`;
}

export function report(s, points) {
  const stats = analyze(s, points);
  return `检索 ${s.trigger} mV · 低电压 ${stats.low} 段 · ${coverage(stats)}。连续 ${s.minWidth} 点以上的事件共 ${stats.events.length} 段。`;
}

export function outputs(s, points) {
  const metrics = analyze(s, points);
  const rows = section(points, s);
  const stat = measureRange(rows);
  return [
    {
      name: "TP3-events.csv",
      label: "事件表 CSV",
      text: eventCsv(metrics.events, s.trigger),
      help:
        report(s, points) +
        "起止时刻单位 ms，结束为恢复点。partial=1 表示记录边界截断，尾端未恢复时结束列为空。",
    },
    {
      name: "TP3-stats.csv",
      label: "游标统计 CSV",
      text: csvText([
        ["start_ms", "last_ms", "n", "min_mV", "max_mV", "mean_mV", "rms_mV", "peak_to_peak_mV"],
        [
          rows[0].t,
          rows.at(-1).t,
          rows.length,
          stat.min,
          stat.max,
          decimals(stat.mean),
          decimals(stat.rms),
          decimals(stat.span),
        ],
      ]),
      help: "选取两个不同位置的游标后统计其间的样本（含两端），否则统计整段。",
    },
  ];
}

export const eventsStyle = `
 & .sc-events{display:grid;gap:6px;grid-template-columns:minmax(0,1fr);border-top:1px solid var(--line);padding-top:10px;font-size:13px}
 & .sc-kicker{gap:8px}
 & .sc-kicker h3{margin-right:auto}
 & .sc-kicker span{font-size:12px}
 & .sc-events .sc-filter,& .sc-files{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
 & .sc-filter input{width:74px;padding-inline:5px}
 & .sc-filter label{font-size:12px}
 & .sc-titles,& .sc-events [data-act=event]{display:grid;grid-template-columns:.8fr 1.4fr 1.3fr 1fr;gap:4px;align-items:center;text-align:right;padding:5px 7px;font-size:12px;min-width:0}
 & .sc-events [data-act=event]{border:0;border-radius:5px;background:var(--soft);font-variant-numeric:tabular-nums;white-space:normal;overflow-wrap:anywhere}
 & .sc-events [data-act=event]:is(:hover,[aria-pressed=true]){background:var(--blue-tint);color:var(--blue)}
 & .sc-events [data-act=event] b{color:var(--bad);font-weight:600}
 & .sc-events [data-act=event] span:first-child,& .sc-titles span:first-child{text-align:left}
 & .sc-titles{color:var(--muted);padding-block:5px 0}
 & .sc-stats{display:flex;flex-wrap:wrap;gap:3px 16px;font-size:12px;margin-top:3px;align-items:center;border-top:1px solid var(--line);padding-top:9px}
 & .sc-nav span{margin-right:auto}
 & .sc-nav button{padding-inline:7px;font-size:12px}
 & .sc-import{display:inline-grid;position:relative;background:var(--paper);border:1px solid var(--line);padding:5px 9px;border-radius:6px;align-items:center;min-height:32px;font-size:12px;color:var(--ink);cursor:pointer}
 & .sc-import input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
 & .sc-import:hover{background:var(--soft)}
 & .sc-import:focus-within{outline:2px solid var(--accent)}
 @container work (max-width:380px){
  & .sc-titles,& .sc-events [data-act=event]{grid-template-columns:43px 1.3fr 1fr 1fr;font-size:11px;padding-inline:4px}
 }
 @media(pointer:coarse),(max-width:540px){& .sc-import{min-height:44px}}
`;
