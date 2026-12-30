// Dimensions are in mm. The viewport and Blender use the same local solids
// and joint hierarchy. A rounded rectangle with a full radius is a cylinder.
export const materials = [
  [40, 45, 53],
  [172, 183, 192],
  [231, 234, 238],
  [234, 101, 30],
  [97, 108, 121],
  [19, 22, 28],
  [189, 145, 95],
  [245, 220, 178],
];
const [black, steel, white, orange, grey, rubber, kraft, tape] = materials.map((_, i) => i);
const sides = [-1, 1];

function assembly() {
  const groups = [];
  let pieces;
  function part(id, name, x = 0, y = 0, z = 0, angle = 0, parent = -1) {
    pieces = [];
    groups.push({ id, name, x, y, z, angle, parent, pieces });
  }
  function block(c, x, y, z, w, d, h, r = 1, front = 0) {
    pieces.push([c, x, y, z, w, d, h, Math.min(w / 2, d / 2, r), front]);
  }
  function round(c, x, y, z, r, h, front = 0) {
    block(c, x, y, z, r * 2, r * 2, h, r, front);
  }
  function bolt(x, y, z, r, front = 0) {
    round(black, x, y, z, r, r * 0.55, front);
    round(
      steel,
      x,
      y - (front ? r * 0.28 : 0),
      z + (front ? 0 : r * 0.28),
      r * 0.78,
      r * 0.34,
      front,
    );
    round(rubber, x, y - (front ? r * 0.46 : 0), z + (front ? 0 : r * 0.46), r * 0.42, 0.12, front);
  }
  return { groups, part, block, round, bolt };
}

function fingers({ part, block, bolt }, gap, explode, parent, jaw) {
  for (const k of sides) {
    part(
      k < 0 ? "left" : "right",
      jaw + (k < 0 ? "-L" : "-R"),
      k * (gap / 2 + explode),
      0,
      0,
      0,
      parent,
    );
    block(black, k * 6, 0, 16, 14, 22, 6, 1.4);
    block(steel, k * 7, 0, 4, 7, 17, 20, 1.6);
    block(grey, k * 6, 0, -5, 9, 17, 6, 1);
    block(rubber, k * 0.75, 0, -3, 1.5, 17, 10, 0.26);
    block(black, k * 7, -8.46, 4, 2, 0.25, 8, 0.1);
    bolt(k * 7, -8.65, 10, 1.75, 1);
    for (const y of sides) bolt(k * 6, y * 7, 12.8, 1.55);
  }
}
function parcel({ block }, x, y, z, w = 44) {
  block(kraft, x, y, z, w, 29, 20, 0.6);
  block(tape, x, y, z + 10, 8, 29, 0.11, 0.06);
  for (const j of sides) block(tape, x, y + j * 14.5, z + 6, 8, 0.11, 8, 0.03);
  block(white, x + 10, y - 14.55, z, 10, 0.13, 6, 0.05);
  for (const i of [0, 1, 2, 4, 6]) block(black, x + 6 + i, y - 14.65, z, 0.3, 0.1, 4, 0.04);
}

export function gripper(d, explode = false) {
  const a = assembly();
  const { part, block, round, bolt } = a;
  const e = explode ? 12 : 0;
  part("rail", "BR-08", 0, 0, e);
  block(grey, 0, 0, 20, 80, 22, 2);
  block(black, 0, 0, 28, 84, 26, 14, 2);
  block(steel, 0, 0, 35, 84, 26, 2, 2);
  block(white, 0, -13, 28, 69, 0.5, 8, 0.2);
  block(black, 0, -13.25, 28, 65, 0.25, 3, 0.1);
  block(orange, 23, -13.45, 28, 12, 0.3, 2, 0.08);
  for (const k of sides) {
    bolt(k * 38, -13, 28, 2, 1);
    bolt(k * 20, 0, 36, 2.65);
    for (const y of sides) bolt(k * 37, 9 * y, 36, 1.7);
    for (let i = 0; i < 4; i++) block(grey, k * 42, 0, 23 + i * 3, 0.26, 22, 0.5, 0.1);
  }
  round(black, 0, 0, 38, 12, 4);
  round(steel, 0, 0, 42, 9, 5);
  round(rubber, 0, 0, 45, 9, 1);
  round(grey, 0, 0, 47, 14, 3);
  for (let i = 0; i < 6; i++) {
    const rad = (i * Math.PI) / 3;
    bolt(10 * Math.cos(rad), 10 * Math.sin(rad), 48.5, 1.8);
  }
  fingers(a, d.inner / 100, e, -1, d.jaw);
  part("piece", "P-44", (d.left - d.right) / 200, 0, -e);
  parcel(a, 0, 0, 0, d.width / 100);
  return {
    groups: a.groups,
    target: [0, 0, 17],
    span: explode ? 113 : 94,
    grid: 10,
    floor: -10 - e,
  };
}

// The same four pivots drive the viewport, edited motion traces and exports.
export function armature(pose) {
  return [
    { id: "base", name: "BASE", x: 0, y: 0, z: 0, angle: 0, parent: -1 },
    { id: "j1", name: "J1", x: 0, y: 0, z: 0, angle: pose.q1, parent: 0 },
    { id: "j2", name: "J2", x: 128, y: 0, z: 0, angle: pose.q2, parent: 1 },
    { id: "tool", name: "TCP", x: 118, y: 0, z: pose.tcp[2], angle: -pose.q1 - pose.q2, parent: 2 },
  ];
}
export function robot(pose, jaw) {
  const a = assembly();
  const { part, block, round, bolt } = a;
  const chain = armature(pose);
  const pivot = ({ id, name, x, y, z, angle, parent }) => part(id, name, x, y, z, angle, parent);
  pivot(chain[0]);
  block(black, 0, 0, -8, 88, 88, 16, 7);
  block(grey, 0, 0, 4, 80, 80, 8, 7);
  for (const x of sides) for (const y of sides) bolt(x * 31, y * 31, 9, 5);
  round(black, 0, 0, 13, 34, 10);
  round(orange, 0, 0, 21, 32, 6);
  round(white, 0, 0, 84, 28, 121);
  for (const x of sides) block(grey, x * 14, -24.2, 77, 2, 2, 92);
  block(black, 0, -28, 74, 14, 2, 92);
  block(orange, 0, -29, 92, 6, 1, 35);
  round(grey, 0, 0, 145, 30, 8);
  round(rubber, 0, 0, 153, 26, 8);
  pivot(chain[1]);
  block(white, 64, 0, 172, 186, 58, 30, 29);
  block(black, 68, -28.8, 172, 85, 2, 10);
  block(orange, 42, -29.8, 172, 24, 1, 6);
  round(grey, 0, 0, 188, 25, 3);
  round(black, 0, 0, 191, 21, 4);
  round(steel, 0, 0, 193, 7, 1.4);
  for (let i = 0; i < 6; i++)
    bolt(16 * Math.cos((i * Math.PI) / 3), 16 * Math.sin((i * Math.PI) / 3), 193, 2);
  round(black, 128, 0, 191, 23, 9);
  pivot(chain[2]);
  block(black, 59, 0, 197, 166, 48, 4, 24);
  block(orange, 59, 0, 213, 168, 50, 29, 25);
  block(black, 59, 0, 228, 168, 50, 4, 25);
  block(orange, 59, 0, 232, 166, 48, 6, 24);
  round(grey, 0, 0, 238, 22, 6);
  round(black, 0, 0, 243, 19, 5);
  for (const k of sides) {
    block(black, 60, 25 * k, 213, 80, 1, 10);
    for (let i = 0; i < 4; i++) block(white, 29 + i * 5, 25.6 * k, 213, 2, 0.5, 6, 0.2);
    bolt(8, k * 19, 235.2, 1.8);
    bolt(108, k * 18, 235.2, 1.8);
  }
  round(black, 118, 0, 238, 17, 6);
  round(steel, 118, 0, 242, 12, 3);
  round(steel, 118, 0, 191, 14, 8);
  pivot(chain[3]);
  round(steel, 0, 0, 139, 8, 202);
  round(black, 0, 0, 242, 10, 7);
  round(black, 0, 0, 38, 13, 6);
  block(grey, 0, 0, 27, 83, 25, 16, 3);
  block(black, 0, -12.5, 27, 71, 1, 5);
  for (const k of sides) bolt(k * 37, -13, 27, 2, 1);
  fingers(a, 44, 0, 3, jaw);
  part("piece", "P-44", 0, 0, 0, 0, 3);
  parcel(a, 0, 0, 0);
  part("station", "Pick & place");
  for (const [x, y, k] of [
    [48, 127, -1],
    [183, 47, 1],
  ]) {
    for (const dir of sides) {
      block(grey, x + k * 66, y + dir * 18, 4, 198, 4, 9, 1);
      block(orange, x + k * 66, y + dir * 18, 8, 191, 3, 1, 0.4);
      for (const leg of [-24, 66, 156]) {
        block(grey, x + k * leg, y + dir * 18, -7, 6, 6, 14);
        block(black, x + k * leg, y + dir * 18, -15, 12, 10, 2);
      }
    }
    for (let i = -2; i < 14; i++) round(steel, x + k * i * 12, y, 5, 5, 34, 1);
    parcel(a, x + k * 71, y, 20);
  }
  return { groups: a.groups, target: [90, 67, 156], span: 476, grid: 40, floor: -16 };
}
