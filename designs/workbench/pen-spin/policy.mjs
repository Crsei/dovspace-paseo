import { stream } from "./random.mjs";

export const HZ = 200;
export const STEPS = HZ * 60;
export const STRIDE = 32;
export const MODES = ["base", "early", "thick"];
export const labels = { base: "原版", early: "相位 −40 ms", thick: "粗笔适配" };
export const reasons = {
  passed: "通过",
  miss: "未接住",
  slip: "接笔后滑落",
  drop: "旋转中落地",
  short: "有效圈数不足",
  warn: "求解器告警",
};

export function penAxis(q, i = 0) {
  const w = q[i],
    x = q[i + 1],
    y = q[i + 2],
    z = q[i + 3];
  return [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)];
}

// The order of all random draws, even for a manually specified height,
// is fixed. A paired comparison never changes the underlying random sample.
export function drop(seed, zig, changes = {}) {
  const rng = stream(seed, zig);
  const rand = rng.uniform;
  const center = [rand(-0.115, -0.085), rand(-0.015, 0.015), rand(0.35, 0.65)];
  const yaw = rand(-180, 180);
  const pitch = rand(-10, 10);
  if (changes.height != null) center[2] = changes.height / 100;
  const a = (changes.yaw ?? yaw) * (Math.PI / 180) * 0.5;
  const b = -(changes.pitch ?? pitch) * (Math.PI / 180) * 0.5;
  const u = Math.cos(a),
    v = Math.sin(a),
    x = Math.cos(b),
    z = Math.sin(b);
  const rotation = [u * x, -v * z, u * z, v * x];
  const offset = (range) => Array.from({ length: 3 }, () => rand(-range, range));
  const jitter = (range) => {
    const vec = [rng.normal(), rng.normal(), rng.normal()];
    const norm = Math.hypot(...vec);
    return { axis: vec.map((n) => n / norm), angle: rand(-range, range) };
  };
  return {
    seed,
    center,
    yaw: changes.yaw ?? yaw,
    pitch: changes.pitch ?? pitch,
    rotation,
    shift: offset(0.008),
    bias: jitter(0.05),
    noise: offset(0.002),
    wobble: jitter(0.015),
  };
}

function rotate([x, y, z], { axis: [a, b, c], angle }) {
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  const k = (a * x + b * y + c * z) * (1 - cos);
  return [
    x * cos + a * k + (b * z - c * y) * sin,
    y * cos + b * k + (c * x - a * z) * sin,
    z * cos + c * k + (a * y - b * x) * sin,
  ];
}
export function observe(sample, origin, frame) {
  const worldToPalm = ([x, y, z]) =>
    [0, 1, 2].map((i) => x * frame[i] + y * frame[i + 3] + z * frame[i + 6]);
  const pos = worldToPalm(sample.center.map((x, i) => x - origin[i]));
  const head = worldToPalm(penAxis(sample.rotation));
  return [
    ...pos.map((x, i) => 0.25 * Math.tanh(4 * (x + sample.shift[i] + sample.noise[i]))),
    ...rotate(rotate(head, sample.bias), sample.wobble),
  ];
}

// Weng's 365-byte rule. Each column holds eight poses for one joint.
// The 40 ms experiment offsets the cycle index only. It is not a new grip.
export function poses(program) {
  return Array.from({ length: 8 }, (_, p) =>
    Array.from({ length: 22 }, (_joint, j) => (((program[j * 8 + p] + 26) % 226) - 127) * 0.014),
  );
}
export function play(eye, programs, mode) {
  const angle = Math.atan2(eye[4], eye[3]);
  const radius = Math.hypot(eye[3], eye[4]);
  const imag = radius ** 1e-6 * Math.sin(1e-6 * angle);
  const phase = -15278875 * imag - 139.94 * eye[2] + 18.299 + (mode === "early" ? -2 : 0);
  const table = poses(programs[Number(mode === "thick")]);
  const cycle = Array.from({ length: 48 }, (_, i) =>
    Math.floor(((((phase + i) % 48) + 48) % 48) / 6),
  );
  return { phase: ((phase % 48) + 48) % 48, cycle, table };
}

export function classify({ warning, first, floor, turns }) {
  if (warning) return "warn";
  if (first == null) return "miss";
  if (floor != null) return floor - first < HZ ? "slip" : "drop";
  return turns >= 10 ? "passed" : "short";
}

export function formatHands(mask) {
  return (
    [
      [1, 1, "掌心"],
      [2, 5, "食指"],
      [6, 10, "小指"],
      [11, 14, "中指"],
      [15, 18, "无名指"],
      [19, 23, "拇指"],
    ]
      .filter(([lo, hi]) => mask & ((1 << (hi + 1)) - (1 << lo)))
      .map((group) => group[2])
      .join("、") || "无接触"
  );
}
