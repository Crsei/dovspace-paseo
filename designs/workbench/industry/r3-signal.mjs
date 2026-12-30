import { parseCsv, csvText } from "./csv.mjs";

export const scopeHeader = "ms,TP3_mV,M1,L1,J1";
const clocks = { s: 1000000000, ms: 1000000, us: 1000, µs: 1000 };
const levels = { v: 1000, mv: 1 };
const full = scopeHeader.split(",");
const maxRows = 32768;

function inputColumns(header) {
  const names = header?.map((field) => field.trim()) ?? [];
  const clock = names[0]?.toLowerCase().replace(/^time_/, "");
  const voltage = names[1]?.toLowerCase().replace(/^tp3_/, "");
  const digital = names.length === 5 && names.slice(2).every((k, i) => k === full[i + 2]);
  if (
    !Object.hasOwn(clocks, clock) ||
    !Object.hasOwn(levels, voltage) ||
    !(digital || names.length === 2)
  ) {
    throw Error("请使用 ms,TP3_mV 或 " + scopeHeader + " 表头，时间也支持 s、us，电压也支持 V。");
  }
  return { clock: clocks[clock], scale: levels[voltage], digital };
}
function parseNumber(text) {
  const value = text.trim();
  return /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(value) ? Number(value) : NaN;
}

export function readScope(text) {
  if (text.length > 1024 * 1024) throw Error("波形超过 1 MiB，请截取关注时段。");
  const [header, ...rows] = parseCsv(text);
  const { clock, scale, digital } = inputColumns(header);
  if (rows.length < 2 || rows.length > maxRows)
    throw Error("请保留表头和 2 至 32,768 行等间隔采样。");
  let previous, dt;
  const points = rows.map((row, i) => {
    const err = (reason) => Error("第 " + (i + 2) + " 行，" + reason);
    if (row.length !== header.length) throw err("列数与表头不符。");
    const raw = parseNumber(row[0]) * clock;
    const ns = Math.round(raw);
    const value = parseNumber(row[1]) * scale;
    if (!Number.isSafeInteger(ns) || Math.abs(ns) > 86400000000000 || Math.abs(raw - ns) > 0.025)
      throw err("请检查时间单位和精度。支持 ±24 小时内的纳秒时标。");
    if (
      !Number.isFinite(value) ||
      Math.abs(value) > 60000 ||
      Math.abs(value * 1000 - Math.round(value * 1000)) > 1e-6
    )
      throw err("电压需在 ±60 V 内，最小单位 1 µV。");
    if (i === 1) dt = ns - previous;
    if (i && (!(dt > 0) || ns - previous !== dt))
      throw err("时间需严格递增且等间隔，请检查重复或缺失采样。");
    previous = ns;
    const p = { t: ns / 1000000, rail: Math.round(value * 1000) / 1000 };
    if (digital) {
      const logic = row.slice(2).map((v) => v.trim());
      if (logic.some((v) => !/^[01]$/.test(v))) throw err("M1、L1 与 J1 仅接受 0 或 1。");
      [p.motor, p.lamp, p.shutter] = logic.map(Number);
    }
    return p;
  });
  return {
    points,
    digital,
    dt: dt / 1000000,
    low: points.reduce((a, b) => (a.rail <= b.rail ? a : b)),
  };
}

export function scopeCsv(points) {
  const digital = points[0].motor !== undefined;
  return (
    csvText([
      digital ? full : full.slice(0, 2),
      ...points.map((p) =>
        digital ? [p.t, p.rail, +p.motor, +p.lamp, +p.shutter] : [p.t, p.rail],
      ),
    ]) + "\r\n"
  );
}

// Only decimate for painting. Draw both extrema in sample order, including
// an isolated one-sample glitch. Cursor reads always use the original rows.
export function envelope(rows) {
  if (rows.length <= 2048) return rows;
  const stride = Math.ceil(rows.length / 630);
  const compact = [];
  for (let start = 0; start < rows.length; start += stride) {
    const last = Math.min(start + stride, rows.length) - 1;
    let low = start,
      high = start;
    for (let i = start + 1; i <= last; i++) {
      if (rows[i].rail < rows[low].rail) low = i;
      if (rows[i].rail > rows[high].rail) high = i;
    }
    const indices = new Set([start, Math.min(low, high), Math.max(low, high), last]);
    for (const i of indices) compact.push(rows[i]);
  }
  return compact;
}

export const decimals = (n) => +n.toFixed(6);
export function measureRange(points) {
  let min = Infinity,
    max = -Infinity,
    sum = 0,
    energy = 0;
  for (const { rail } of points) {
    min = Math.min(min, rail);
    max = Math.max(max, rail);
    sum += rail;
    energy += rail * rail;
  }
  return {
    min,
    max,
    mean: sum / points.length,
    rms: Math.sqrt(energy / points.length),
    span: max - min,
  };
}

// Each digital or analog sample holds until the next timestamp. End events
// at the first returning sample. Never assume a full extra interval at EOF.
function detect(rows, kind, condition) {
  const hits = [];
  let start = -1,
    peak;
  for (let i = 0; i <= rows.length; i++) {
    const p = rows[i];
    if (p && condition(p)) {
      if (start < 0) {
        start = i;
        peak = p;
      }
      if (p.rail < peak.rail) peak = p;
    } else if (start >= 0) {
      const a = rows[start].t;
      hits.push({
        kind,
        start: a,
        end: p?.t ?? null,
        count: i - start,
        min: peak.rail,
        peak: peak.t,
        duration: decimals((p ?? rows[i - 1]).t - a),
        partial: start === 0 || !p,
      });
      start = -1;
    }
  }
  return hits;
}
export function scan(rows, trigger, width) {
  const undervoltage = detect(rows, "low", (p) => p.rail < trigger);
  const digital = rows[0].shutter !== undefined;
  const dark = digital ? detect(rows, "dark", (p) => p.shutter && !p.lamp) : [];
  const exposed = digital ? rows.reduce((n, p) => n + Number(!!p.shutter), 0) : null;
  const lit = digital ? exposed - dark.reduce((n, e) => n + e.count, 0) : null;
  const events = [...undervoltage, ...dark]
    .filter((e) => e.count >= width)
    .sort((a, b) => a.start - b.start);
  return { low: undervoltage.length, dark: digital ? dark.length : null, lit, exposed, events };
}
export function eventCsv(events, trigger) {
  return csvText([
    [
      "event",
      "trigger_mV",
      "start_ms",
      "end_exclusive_ms",
      "samples",
      "observed_ms",
      "min_mV",
      "worst_ms",
      "partial",
    ],
    ...events.map((e) => [
      e.kind === "low" ? "TP3_LOW" : "DARK_EXPOSURE",
      e.kind === "low" ? trigger : "",
      e.start,
      e.end ?? "",
      e.count,
      e.duration,
      e.min,
      e.peak,
      +e.partial,
    ]),
  ]);
}
