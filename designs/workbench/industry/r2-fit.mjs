import { parseCsv, csvText } from "./csv.mjs";

// Dimensions in hundredths of a millimetre. A unilateral clearance can be
// half a hundredth; keep it exact through the comparison and display.
export const mm = (n) => (n / 100).toFixed(1 + Number(n % 10 !== 0) + Number(n % 1 !== 0));
export const settingsFor = () => ({
  G1: { opening: 4520, minus: 20 },
  G2: { opening: 4600, minus: 20 },
});
export const design = { part: "P-44", width: 4400, tolerance: 20, offset: 20, required: 50 };
export function fit(part, jaw) {
  const worstOpening = jaw.opening - jaw.minus;
  const widest = part.width + part.tolerance;
  if (part.offset === null) return { worstOpening, widest, clearance: null, openingNeeded: null };
  return {
    worstOpening,
    widest,
    clearance: (worstOpening - widest) / 2 - part.offset,
    openingNeeded: widest + 2 * (part.offset + part.required) + jaw.minus,
  };
}
export function selectModel(part, spec) {
  const G1 = fit(part, spec.G1),
    G2 = fit(part, spec.G2);
  const eligible = (result) => result.clearance !== null && result.clearance >= part.required;
  const selection = [G1, G2].findIndex(eligible);
  return { part, G1, G2, selection: ["G1", "G2"][selection] ?? null };
}

// The two candidates share one rail and mounting interface. Stay within
// the geometry of the supplied fixture when editing these dimensions.
export const bounds = {
  width: ["工件宽", 3000, 5400],
  tolerance: ["工件公差", 0, 200],
  offset: ["最大偏心", 0, 500],
  required: ["最小余量", 0, 500],
  opening: ["指爪开口", 3000, 5600],
  minus: ["开口下偏差幅值", 0, 200],
};
export function dimension(field, value) {
  const [label, min, max] = bounds[field];
  const text = String(value).trim();
  const n = Math.round(Number(text) * 100);
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(text) || n < min || n > max)
    throw Error(`${label}需为 ${min / 100} 至 ${max / 100} mm，最多两位小数。`);
  return n;
}
export const partsHeader = ["part", "width_mm", "tol_mm", "offset_mm", "min_gap_mm"];
export function readParts(text) {
  const [header, ...rows] = parseCsv(text);
  if (
    !header ||
    header.length !== partsHeader.length ||
    header.some((v, i) => v.trim() !== partsHeader[i])
  )
    throw Error("表头应为 " + partsHeader.join(",") + "。");
  if (!rows.length || rows.length > 2000) throw Error("请提供 1 至 2,000 件工件。");
  const seen = new Set();
  return rows.map((row, i) => {
    const [part, width, tol, offset, required] = row.map((v) => v.trim());
    try {
      if (row.length !== 5) throw Error("需提供 5 列。");
      if (!/^[\p{L}\p{N}_][\p{L}\p{N}._ -]{0,31}$/u.test(part))
        throw Error("工件号可用文字、数字、空格、点、短横线或下划线，限 32 字。");
      if (seen.has(part)) throw Error("工件号重复。");
      seen.add(part);
      return {
        part,
        width: dimension("width", width),
        tolerance: dimension("tolerance", tol),
        offset: dimension("offset", offset),
        required: dimension("required", required),
      };
    } catch (e) {
      throw Error("第 " + (i + 2) + " 行，" + e.message, { cause: e });
    }
  });
}
const rowFor = (part) => [
  part.part,
  part.width / 100,
  part.tolerance / 100,
  part.offset === null ? "" : part.offset / 100,
  part.required / 100,
];
export const partsCsv = (rows) => csvText([partsHeader, ...rows.map(rowFor)]);
export function comparisonCsv(results, spec) {
  const fields = Object.values(spec).flatMap(({ opening, minus }) => [opening / 100, minus / 100]);
  return csvText([
    [
      ...partsHeader,
      "g1_opening_mm",
      "g1_minus_mm",
      "g2_opening_mm",
      "g2_minus_mm",
      "g1_worst_mm",
      "g2_worst_mm",
      "g1_need_mm",
      "g2_need_mm",
      "selected",
      "mass_g",
    ],
    ...results.map(({ part, G1, G2, selection }) => [
      ...rowFor(part),
      ...fields,
      ...[G1.clearance, G2.clearance, G1.openingNeeded, G2.openingNeeded].map((n) =>
        n === null ? "" : n / 100,
      ),
      selection ?? (part.offset === null ? "缺偏心" : "不匹配"),
      { G1: 185, G2: 205 }[selection] ?? "",
    ]),
  ]);
}

// Z-only rotations make an exact XY section possible for the rectangular
// envelopes. Intersect the workpiece with each pad's finite contact strip,
// then project on its inward normal. Do not assume a grip when there is no
// shared height or footprint. The rounded edges are conservatively boxed.
function box(part, solid) {
  const { x, y, z, angle, scale } = part.world;
  const [, cx, cy, cz, w, d, h] = solid;
  const a = Math.cos(angle),
    b = Math.sin(angle);
  const points = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([i, j]) => {
    const X = cx + (i * w) / 2,
      Y = cy + (j * d) / 2;
    return [x + scale * (X * a - Y * b), y + scale * (X * b + Y * a)];
  });
  return { points, low: z + scale * (cz - h / 2), high: z + scale * (cz + h / 2) };
}
function clip(points, edge, sign) {
  const out = [];
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i],
      [X, Y] = points[(i + 1) % points.length];
    const inside = sign * (y - edge) >= 0;
    if (inside) out.push([x, y]);
    if (inside !== sign * (Y - edge) >= 0) out.push([x + ((X - x) * (edge - y)) / (Y - y), edge]);
  }
  return out;
}
function atPad(pad, piece, sign) {
  const solid = pad.pieces[3];
  const envelope = box(pad, solid);
  const { x, y, scale, angle } = pad.world;
  const a = Math.cos(angle),
    b = Math.sin(angle);
  const half = (scale * solid[5]) / 2;
  const points = piece.points.map(([X, Y]) => [
    sign * (a * (X - x) + b * (Y - y)),
    a * (Y - y) - b * (X - x),
  ]);
  const hit = clip(clip(points, -half, 1), half, -1);
  let reason = "";
  if (Math.min(piece.high, envelope.high) - Math.max(piece.low, envelope.low) <= 1e-8)
    reason = "高度错开";
  else if (
    hit.length < 3 ||
    Math.max(...hit.map((p) => p[1])) - Math.min(...hit.map((p) => p[1])) <= 1e-8
  )
    reason = "横向错开";
  else if (hit.every((p) => p[0] <= -solid[4] * scale)) reason = "超出夹持区";
  if (reason) return { ...envelope, gap: null, reason };
  const [gap, along] = hit.reduce((p, q) => (q[0] < p[0] ? q : p));
  const z = (Math.min(piece.high, envelope.high) + Math.max(piece.low, envelope.low)) / 2;
  const from = [x - along * b, y + along * a, z];
  const to = [from[0] + sign * gap * a, from[1] + sign * gap * b, z];
  return { ...envelope, from, to, gap: +gap.toFixed(7) };
}
export function assemble({ groups }) {
  const [, left, right, part] = groups;
  const piece = box(part, part.pieces[0]);
  return { piece, left: atPad(left, piece, 1), right: atPad(right, piece, -1) };
}

// A neutral 2D layout made of editable millimetre lines, one layer per
// physical envelope. No labels or commands are taken from imported files.
export function sectionDxf(study) {
  const out = [
    0,
    "SECTION",
    2,
    "HEADER",
    9,
    "$ACADVER",
    1,
    "AC1015",
    9,
    "$INSUNITS",
    70,
    4,
    0,
    "ENDSEC",
    0,
    "SECTION",
    2,
    "ENTITIES",
  ];
  const coord = (x) => +x.toFixed(7);
  let handle = 256;
  function line(layer, a, b) {
    out.push(
      0,
      "LINE",
      5,
      (handle++).toString(16),
      100,
      "AcDbEntity",
      8,
      layer,
      100,
      "AcDbLine",
      10,
      coord(a[0]),
      20,
      coord(a[1]),
      30,
      0,
      11,
      coord(b[0]),
      21,
      coord(b[1]),
      31,
      0,
    );
  }
  for (const name of ["piece", "left", "right"]) {
    const { points, from, to, gap } = study[name];
    points.forEach((p, i) => line(name.toUpperCase(), p, points[(i + 1) % points.length]));
    if (from && Math.abs(gap) > 1e-8) line(gap < 0 ? "INTERFERENCE" : "GAP", from, to);
  }
  return [...out, 0, "ENDSEC", 0, "EOF", ""].join("\r\n");
}
