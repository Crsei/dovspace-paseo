import { readHistory, writeHistory } from "./host.mjs";
import { HZ, STEPS, STRIDE, labels, reasons, formatHands, MODES, play } from "./policy.mjs";

export const maxSeed = 4294967295;
export function jobs(mode, seed, cfg) {
  return {
    mode,
    seed,
    mm: cfg.mm,
    push: cfg.push ?? 0,
    height: cfg.height ?? null,
    yaw: cfg.yaw ?? null,
    pitch: cfg.pitch ?? null,
  };
}
export const key = (options) => JSON.stringify(jobs(options.mode, options.seed, options));
export const seconds = (step) => (step == null ? "—" : (step / HZ).toFixed(3));
export const duration = (row) => seconds(row.floor ?? row.end);
export const rate = (wins, total) => (total ? ((100 * wins) / total).toFixed(1) + "%" : "—");
export const pairWith = (mode) => (mode === "base" ? "early" : "base");
export const totals = (batch, mode) => {
  const records = batch.records.filter((r) => r.mode === mode);
  const wins = records.filter((r) => r.passed).length;
  return { wins, total: records.length, ratio: rate(wins, records.length) };
};
export const faults = (batch) => batch.records.filter((r) => !r.passed);
export function pairs(batch) {
  const [a, b] = batch.modes;
  const first = new Map(batch.records.filter((r) => r.mode === a).map((r) => [r.seed, r.passed]));
  const saved = new Set(),
    lost = new Set();
  let count = 0;
  for (const r of batch.records) {
    if (r.mode !== b || !first.has(r.seed)) continue;
    count++;
    if (r.passed !== first.get(r.seed)) (r.passed ? saved : lost).add(r.seed);
  }
  return { saved, lost, count };
}
export const ordered = (batch) =>
  batch.records.toSorted(
    (a, b) => a.seed - b.seed || batch.modes.indexOf(a.mode) - batch.modes.indexOf(b.mode),
  );
export const title = (batch) =>
  batch.id === 0 ? "内置对照" : "批次 " + new Date(batch.id).toTimeString().slice(0, 8);
export function summaryCsv(batch) {
  const header =
    "批次,状态,种子,控制策略,笔径_mm,初始X_mm,初始Y_mm,高度_mm,偏航_deg,俯仰_deg,2秒侧推_N,起始相位_tick,首次接触_s,首次接触部位,最后接触_s,最后接触部位,首次触地_s,有效圈数,跨过10圈_s,求解告警数,是否通过,结果,MuJoCo";
  const lines = ordered(batch).map((r) =>
    [
      title(batch),
      batch.state,
      r.seed,
      labels[r.mode],
      r.mm,
      ...r.center.map((n) => (n * 1000).toFixed(6)),
      r.initialYaw.toFixed(7),
      r.initialPitch.toFixed(7),
      r.push ?? 0,
      r.phase.toFixed(8),
      seconds(r.first),
      formatHands(r.firstMask),
      seconds(r.last),
      formatHands(r.lastMask),
      seconds(r.floor),
      r.turns.toFixed(7),
      seconds(r.threshold),
      r.warning,
      r.passed ? 1 : 0,
      reasons[r.reason],
      "3.15.0",
    ].join(","),
  );
  return "\ufeff" + [header, ...lines].join("\r\n") + "\r\n";
}
export function trajectoryCsv(track, row, programs) {
  const { table, cycle } = play(row.eye, programs, row.mode);
  const headings = Array.from({ length: 22 }, (_, i) => i + 1);
  const lines = [
    [
      "step",
      "time_s",
      "seed",
      "mode",
      "pose",
      "credited_turns",
      "clearance_m",
      "contacts",
      ...headings.map((i) => "q" + i + "_rad"),
      "x_m",
      "y_m",
      "z_m",
      "qw",
      "qx",
      "qy",
      "qz",
      ...headings.map((i) => "target" + i + "_rad"),
    ].join(","),
  ];
  const q = track.frames;
  for (let i = 0; i <= Math.min(track.last, row.floor ?? row.end); i++) {
    const f = i * STRIDE,
      k = cycle[Math.floor(Math.max(i - 1, 0) / 4) % 48];
    const values = Array.from(q.subarray(f, f + 29), (v) => v.toFixed(8));
    const targets = i === 0 ? headings.map(() => 0) : table[k].map((v) => v.toFixed(3));
    lines.push(
      [
        i,
        seconds(i),
        row.seed,
        row.mode,
        i === 0 ? 0 : k + 1,
        q[f + 29].toFixed(7),
        q[f + 30].toFixed(7),
        formatHands(q[f + 31]),
        ...values,
        ...targets,
      ].join(","),
    );
  }
  return "\ufeff" + lines.join("\r\n") + "\r\n";
}
const validInt = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
const vector = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite);
const event = (k) => k == null || validInt(k, 0, STEPS);
export function validSettings(c) {
  return (
    c &&
    [16, 17.6].includes(c.mm) &&
    [0, 0.5, 1.5, 3.5].includes(c.push ?? 0) &&
    (c.height == null || validInt(c.height, 35, 65)) &&
    (c.yaw == null || validInt(c.yaw, -180, 180)) &&
    (c.pitch == null || validInt(c.pitch, -10, 10))
  );
}
function validRow(r, batch) {
  if (
    !r ||
    !batch.modes.includes(r.mode) ||
    !validInt(r.seed, batch.seed, batch.seed + batch.count - 1)
  )
    return false;
  if (!vector(r.center, 3) || !vector(r.eye, 6) || !vector(r.rotation, 4)) return false;
  if (
    ![
      r.initialYaw,
      r.initialPitch,
      r.phase,
      r.turns,
      r.warning,
      r.firstMask,
      r.lastMask,
      r.end,
    ].every(Number.isFinite)
  )
    return false;
  return (
    [r.floor, r.first, r.last, r.threshold].every(event) &&
    validInt(r.end, 0, STEPS) &&
    validSettings(r) &&
    key(r) === key(jobs(r.mode, r.seed, batch.cfg)) &&
    Object.hasOwn(reasons, r.reason) &&
    typeof r.reason === "string" &&
    r.passed === (r.reason === "passed")
  );
}
export function validBatch(b) {
  if (
    !b ||
    !validInt(b.id, 1, 8640000000000000) ||
    !validInt(b.count, 1, 1024) ||
    !validInt(b.seed, 0, maxSeed - b.count + 1)
  )
    return false;
  if (
    !Array.isArray(b.modes) ||
    ![1, 2].includes(b.modes.length) ||
    !b.modes.every((m) => MODES.includes(m))
  )
    return false;
  return (
    validSettings(b.cfg) &&
    ["已结束", "已停止", "已中断"].includes(b.state) &&
    Array.isArray(b.records) &&
    b.records.length <= b.modes.length * b.count &&
    b.records.every((r) => validRow(r, b))
  );
}
export function historyStorage(signature) {
  const name = "pen-lab/" + signature.slice(0, 14);
  function read() {
    try {
      const rows = JSON.parse(readHistory(name) || "[]");
      return rows.filter(validBatch).slice(0, 8);
    } catch {
      return [];
    }
  }
  // Avoid storing trajectories. Each complete input is reproducible through
  // the local solver. file:// profiles may limit or disable storage entirely.
  function save(batches) {
    try {
      const records = [];
      let size = 0;
      for (const batch of batches) {
        if (!batch.id || !batch.records.length || records.length === 8) continue;
        const item = JSON.stringify(
          { ...batch, state: ["计算中", "已暂停"].includes(batch.state) ? "已中断" : batch.state },
          (k, v) => (k === "cycle" ? undefined : v),
        );
        if (size + item.length > 2000000) break;
        records.push(item);
        size += item.length;
      }
      return writeHistory(name, "[" + records.join(",") + "]");
    } catch {
      return false;
    }
  }
  return { read, save };
}
