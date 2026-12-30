import { parseCsv, csvText } from "./csv.mjs";

export const step = 5;
export const profile = () => ({
  tau: 1.2,
  speed: 100,
  slow: 75,
  fast: 125,
  count: 11,
  speedLimit: 900,
  accelLimit: 24000,
  errorLimit: 1,
  cycleLimit: 1100,
});
export const targetHeader = ["ms", "x_mm", "y_mm", "z_mm"];
const pairedHeader = [...targetHeader, "measured_x_mm", "measured_y_mm", "measured_z_mm"];

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const keep = (x) => +x.toFixed(7);
const a = 128,
  b = 118;
// Cover rounding of both coordinates to the seven decimal places used in
// exported CSV, including points at the inner and outer reach boundaries.
const coordinateNoise = 1e-7;

function range(x, y, z) {
  const radius = Math.hypot(x, y);
  return (
    radius >= a - b - coordinateNoise && radius <= a + b + coordinateNoise && z >= 0 && z <= 160
  );
}
function numbers(fields, index) {
  const values = fields.map((v) => v.trim());
  if (
    values.some(
      (s) => !/^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(s) || !Number.isFinite(+s),
    )
  )
    throw Error("第 " + index + " 行有缺数或非数值。");
  return values.map(Number);
}

function validateClock(time, previous, measured, line) {
  if (
    (!previous && time !== 0) ||
    time % step !== 0 ||
    time > 10000 ||
    time < 0 ||
    (previous && time <= previous.time)
  )
    throw Error(`第 ${line} 行时间无效。由 0 ms 递增，取 5 ms 的整倍数，最长 10 秒。`);
  if (measured && previous && time !== previous.time + step)
    throw Error(`第 ${line} 行有反馈缺段。对齐记录应每 5 ms 一行。`);
}

export function readTrajectory(text) {
  if (text.length > 512 * 1024) throw Error("轨迹超过 512 KiB，请先截取需要检查的单周期。");
  const [header, ...records] = parseCsv(text);
  const measured = header?.length === pairedHeader.length;
  const expect = measured ? pairedHeader : targetHeader;
  if (header?.length !== expect.length || header.some((h, i) => h.trim() !== expect[i]))
    throw Error("请按示例列名提供坐标和时间，若有反馈请补齐三列。");
  if (records.length < 2 || records.length > 2001)
    throw Error("请提供 2 至 2,001 行，单周期最长 10 秒。");
  const targets = [],
    feedback = [];
  for (const [i, row] of records.entries()) {
    const line = i + 2;
    if (row.length !== header.length) throw Error(`第 ${line} 行字段不完整。`);
    const [time, x, y, z, ...actual] = numbers(row, line);
    const previous = targets.at(-1);
    validateClock(time, previous, measured, line);
    if (!range(x, y, z) || (measured && !range(...actual)))
      throw Error(`第 ${line} 行超出模型范围。XY 半径 10–246 mm，Z 高度 0–160 mm。`);
    if (previous) checkSegment(previous.tcp, [x, y, z], line);
    targets.push({ time, tcp: [x, y, z] });
    if (measured) feedback.push(actual);
  }
  if (targets.at(-1).time < step * 2) throw Error("轨迹需要覆盖至少三个 5 ms 采样点。");
  return { targets, feedback };
}

// A reachable pair of endpoints can straddle the inner radius. Check the
// minimum radius of the entire linear segment, between samples as well.
function checkSegment([x, y], [X, Y], line) {
  const dx = X - x,
    dy = Y - y;
  const length = dx * dx + dy * dy;
  if (length === 0) return;
  const k = Math.max(0, Math.min(1, -(x * dx + y * dy) / length));
  if (Math.hypot(x + dx * k, y + dy * k) < a - b - coordinateNoise)
    throw Error(`第 ${line - 1}–${line} 行间穿过两连杆的内侧不可达区。`);
}

function pose(tcp, prior) {
  const [x, y] = tcp;
  const c = (x * x + y * y - a * a - b * b) / (2 * a * b);
  const q2 = -Math.acos(Math.max(-1, Math.min(1, c)));
  let q1 = Math.atan2(y, x) - Math.atan2(b * Math.sin(q2), a + b * Math.cos(q2));
  if (prior) q1 += Math.round((prior.q1 - q1) / (2 * Math.PI)) * 2 * Math.PI;
  return { q1, q2, tcp };
}
function record(time, reference, measured) {
  return { time, p: time, reference, measured, error: keep(dist(reference.tcp, measured.tcp)) };
}
export function rawMotion({ targets, feedback }) {
  if (!feedback.length) throw Error("此轨迹只含目标点，没有可用反馈。");
  const rows = [];
  for (const [i, { time, tcp }] of targets.entries()) {
    const last = rows.at(-1);
    rows.push(record(time, pose(tcp, last?.reference), pose(feedback[i], last?.measured)));
  }
  return rows;
}

// Each joint follows dq/dt = (command - q) / tau. Integrate the linear
// command ramp analytically over the sample interval, not as a delayed
// step. A zero time constant explicitly selects ideal tracking.
function advance(next, reference, actual, tau) {
  if (tau === 0) return next;
  const decay = Math.exp(-step / tau);
  const follow = (command, prior, observed) =>
    command + (observed - prior) * decay - (((command - prior) * tau) / step) * (1 - decay);
  const q1 = follow(next.q1, reference.q1, actual.q1);
  const q2 = follow(next.q2, reference.q2, actual.q2);
  const z = follow(next.tcp[2], reference.tcp[2], actual.tcp[2]);
  const tcp = [
    a * Math.cos(q1) + b * Math.cos(q1 + q2),
    a * Math.sin(q1) + b * Math.sin(q1 + q2),
    z,
  ].map(keep);
  return { q1, q2, tcp };
}
export function solve({ targets }, cfg) {
  const sourceTime = targets.at(-1).time;
  const n = Math.max(2, Math.round((sourceTime * 100) / (cfg.speed * step)));
  const first = pose(targets[0].tcp);
  const rows = [record(0, first, first)];
  let j = 1;
  for (let i = 1; i <= n; i++) {
    const t = (i * sourceTime) / n;
    while (j < targets.length - 1 && t > targets[j].time) j++;
    const lo = targets[j - 1],
      hi = targets[j];
    const fraction = (t - lo.time) / (hi.time - lo.time);
    const tcp = lo.tcp.map((x, k) => x + (hi.tcp[k] - x) * fraction);
    const last = rows[i - 1],
      reference = pose(tcp, last.reference);
    rows.push(
      record(i * step, reference, advance(reference, last.reference, last.measured, cfg.tau)),
    );
  }
  return rows;
}

export const kinds = { error: "偏差", speed: "速度", accel: "加速度", cycle: "节拍" };
const units = { error: "mm", speed: "mm/s", accel: "mm/s²", cycle: "ms" };
export function peakText(event) {
  const v = +event.value.toFixed(event.reason === "error" ? 4 : 2);
  return `${kinds[event.reason]} ${v} ${units[event.reason]}${event.reason === "cycle" ? "" : " @ " + event.at + " ms"}`;
}

function violations(rows, metric, reason, limit) {
  const groups = [];
  let event;
  for (const [i, value] of metric.entries()) {
    if (value === null || value <= limit) {
      event = null;
      continue;
    }
    const { time } = rows[i];
    if (!event) {
      event = { from: time, to: time, at: time, value, limit, reason };
      groups.push(event);
    }
    event.to = time;
    if (value > event.value) {
      event.value = value;
      event.at = time;
    }
  }
  return groups;
}

// Speeds and accelerations describe the *commanded TCP*. No derivative is
// invented for the missing first (or second) sample.
export function inspectMotion(rows, cfg) {
  const duration = rows.at(-1).time;
  const v = [null],
    acceleration = [null];
  let previous,
    peak = rows[0],
    energy = peak.error ** 2;
  let speed = { value: 0, at: rows[1].time },
    accel = { value: 0, at: rows[2].time };
  for (let i = 1; i < rows.length; i++) {
    const now = rows[i],
      prior = rows[i - 1];
    const rate = 1000 / (now.time - prior.time);
    const delta = now.reference.tcp.map((x, k) => (x - prior.reference.tcp[k]) * rate);
    const magnitude = keep(Math.hypot(...delta));
    const change = previous ? keep(dist(delta, previous) * rate) : null;
    v.push(magnitude);
    acceleration.push(change);
    if (magnitude > speed.value) speed = { value: magnitude, at: now.time };
    if (change > accel.value) accel = { value: change, at: now.time };
    if (now.error > peak.error) peak = now;
    energy += now.error ** 2;
    previous = delta;
  }
  const failures = [
    ...violations(
      rows,
      rows.map((r) => r.error),
      "error",
      cfg.errorLimit,
    ),
    ...violations(rows, v, "speed", cfg.speedLimit),
    ...violations(rows, acceleration, "accel", cfg.accelLimit),
  ];
  if (duration > cfg.cycleLimit)
    failures.push({
      from: duration,
      to: duration,
      at: duration,
      value: duration,
      reason: "cycle",
      limit: cfg.cycleLimit,
    });
  failures.sort((x, y) => x.from - y.from);
  const reason = [...new Set(failures.map((e) => kinds[e.reason]))].join("、");
  return {
    duration,
    peak,
    speed,
    accel,
    v,
    acceleration,
    failures,
    reason,
    passed: !failures.length,
    rms: keep(Math.sqrt(energy / rows.length)),
  };
}
export const startScan = () => ({ rows: [], passed: 0, best: null, stopped: false });
export const effectiveSpeed = (data, duration) =>
  +((100 * data.targets.at(-1).time) / duration).toFixed(3);
export function nextSpeed(scan, data, cfg) {
  const i = scan.rows.length;
  if (scan.stopped || i >= cfg.count) return;
  const speed = +(cfg.slow + (i * (cfg.fast - cfg.slow)) / (cfg.count - 1)).toFixed(3);
  const motion = solve(data, { ...cfg, speed });
  const r = inspectMotion(motion, cfg);
  const row = {
    speed,
    effective: effectiveSpeed(data, r.duration),
    duration: r.duration,
    error: r.peak.error,
    peakTime: r.peak.time,
    vmax: r.speed.value,
    amax: r.accel.value,
    rms: r.rms,
    reason: r.reason,
    at: r.failures[0]?.at ?? r.peak.time,
  };
  scan.rows.push(row);
  if (r.passed) {
    scan.passed++;
    if (!scan.best || scan.best.duration > r.duration) scan.best = row;
  }
}
export function scanSpeeds(data, cfg) {
  const scan = startScan();
  for (let i = 0; i < cfg.count; i++) nextSpeed(scan, data, cfg);
  return scan;
}
export function trajectoryCsv(rows) {
  return csvText([
    pairedHeader,
    ...rows.map((r) => [r.time, ...r.reference.tcp.map(keep), ...r.measured.tcp.map(keep)]),
  ]);
}
export function metricCsv(rows, r, cfg) {
  return csvText([
    [
      "ms",
      "error_mm",
      "command_mm_s",
      "command_mm_s2",
      "J1_deg",
      "J2_deg",
      "Z_mm",
      "over_error",
      "over_speed",
      "over_accel",
    ],
    ...rows.map((row, i) => [
      row.time,
      row.error,
      r.v[i],
      r.acceleration[i],
      keep((row.measured.q1 * 180) / Math.PI),
      keep((row.measured.q2 * 180) / Math.PI),
      row.measured.tcp[2],
      +(row.error > cfg.errorLimit),
      r.v[i] === null ? "" : +(r.v[i] > cfg.speedLimit),
      r.acceleration[i] === null ? "" : +(r.acceleration[i] > cfg.accelLimit),
    ]),
  ]);
}
export function sweepCsv(scan, cfg) {
  return csvText([
    [
      "speed_pct",
      "tau_ms",
      "duration_ms",
      "peak_error_mm",
      "peak_at_ms",
      "rms_mm",
      "peak_speed_mm_s",
      "peak_accel_mm_s2",
      "exceeded",
      "error_limit_mm",
      "cycle_limit_ms",
      "speed_limit_mm_s",
      "accel_limit_mm_s2",
      "effective_speed_pct",
    ],
    ...scan.rows.map((r) => [
      r.speed,
      cfg.tau,
      r.duration,
      r.error,
      r.peakTime,
      r.rms,
      r.vmax,
      r.amax,
      r.reason || "通过",
      cfg.errorLimit,
      cfg.cycleLimit,
      cfg.speedLimit,
      cfg.accelLimit,
      r.effective,
    ]),
  ]);
}
