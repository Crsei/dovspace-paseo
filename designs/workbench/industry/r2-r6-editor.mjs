import { materials } from "./r2-r6-scene.mjs";
import { options } from "./station.mjs";

const rad = Math.PI / 180;
const cap = (v, min, max) => Math.min(max, Math.max(min, v));
const f = (v) => +v.toFixed(2);
const axes = ["x", "y", "z"];
const names = {
  rail: "夹爪支架",
  base: "机器人基座",
  j1: "J1 · 大臂",
  j2: "J2 · 小臂",
  tool: "Z · 工具",
  left: "左指",
  right: "右指",
  piece: "工件",
  station: "输送带",
};
const identity = { x: 0, y: 0, z: 0, angle: 0, scale: 1 };

export function editor(part) {
  return { part, edits: {}, hidden: {}, fold: {}, space: "local", gizmo: true };
}

// Keep offsets relative to the sampled pose. A change at one joint carries
// the entire downstream assembly with it throughout motion playback.
export function transforms(groups, edits) {
  for (const part of groups) {
    const mod = edits[part.id] ?? {};
    const parent = groups[part.parent]?.world ?? identity;
    const u = Math.cos(parent.angle) * parent.scale;
    const v = Math.sin(parent.angle) * parent.scale;
    for (const axis of axes) part[axis] += mod[axis] ?? 0;
    part.angle += (mod.turn ?? 0) * rad;
    part.scale = mod.scale ?? 1;
    part.world = {
      x: parent.x + part.x * u - part.y * v,
      y: parent.y + part.x * v + part.y * u,
      z: parent.z + part.z * parent.scale,
      angle: parent.angle + part.angle,
      scale: part.scale * parent.scale,
    };
  }
  return groups;
}

export function arranged(scene, s) {
  const { groups } = scene;
  // The original gripper export uses independent roots. Only parent its
  // fingers when editing an assembly, keeping exploded and mounted poses.
  if (groups[0].id === "rail") {
    for (const finger of groups.slice(1, 3)) {
      finger.parent = 0;
      finger.z -= groups[0].z;
    }
  }
  transforms(groups, s.edits);
  for (const part of groups) {
    const parent = groups[part.parent];
    part.depth = parent ? parent.depth + 1 : 0;
    part.hidden = !!(s.hidden[part.id] || parent?.hidden);
    part.collapsed = !!(parent && (parent.collapsed || s.fold[parent.id]));
    const paint = s.edits[part.id]?.paint;
    if (materials[paint]) for (const piece of part.pieces) piece[0] = paint;
  }
  return scene;
}

export function geometryChanged(s, ids = Object.keys(s.edits)) {
  return ids.some((id) => Object.keys(s.edits[id] ?? {}).some((k) => k !== "paint"));
}
export const customized = (s) =>
  Object.keys(s.edits).length > 0 || Object.keys(s.hidden).length > 0;
const partOf = (groups, id) => groups.find((group) => group.id === id);
function ancestors(groups, part, cb) {
  for (let row = part; row; row = groups[row.parent]) cb(row.id);
}
function set(s, id, key, value, initial = 0) {
  const delta = { ...s.edits[id] };
  if (Math.abs(value - initial) < 1e-8) delete delta[key];
  else delta[key] = value;
  if (Object.keys(delta).length) s.edits[id] = delta;
  else delete s.edits[id];
}

function layerAction(s, key, value, scene) {
  if (key === "part" || key === "visible" || key === "fold") {
    const { groups } = scene();
    const part = partOf(groups, value);
    if (!part) return true;
    if (key === "part") {
      s.part = value;
      ancestors(groups, groups[part.parent], (id) => delete s.fold[id]);
    } else if (key === "fold") s.fold[value] = !s.fold[value];
    else if (part.hidden) ancestors(groups, part, (id) => delete s.hidden[id]);
    else s.hidden[value] = true;
    return true;
  }
  return false;
}

export function editPart(s, key, value, scene) {
  if (layerAction(s, key, value, scene)) return true;
  if (key === "space") {
    s.space = value === "world" ? "world" : "local";
    return true;
  }
  if (key === "gizmo") {
    s.gizmo = !s.gizmo;
    return true;
  }
  if (key === "reveal") {
    s.hidden = {};
    s.fold = {};
    return true;
  }
  if (
    !/^(reset-part|restore-scene|place-[xyz]|move-[xyz]|turn|scale|paint|joint-(j1|j2|tool))$/.test(
      key,
    )
  )
    return false;
  if ("playing" in s) s.playing = false;
  const { groups } = scene();
  const joint = key.startsWith("joint-");
  const id = joint ? key.slice(6) : s.part;
  const part = partOf(groups, id);
  if (!part) return true;
  if (key === "reset-part") {
    delete s.edits[id];
    return true;
  }
  if (key === "restore-scene") {
    s.edits = {};
    s.hidden = {};
    return true;
  }
  transformPart(s, key, value, groups, part, joint);
  return true;
}

function transformPart(s, key, value, groups, part, joint) {
  const id = part.id;
  const n = Number(value);
  if (!Number.isFinite(n) || value === "") return;
  const mod = s.edits[id] ?? {};
  const adjust = (axis, d) => set(s, id, axis, cap((mod[axis] ?? 0) + d, -1000, 1000));
  if (key === "paint") set(s, id, "paint", Number.isInteger(n) && materials[n] ? n : -1, -1);
  else if (key === "scale") set(s, id, "scale", cap(n, 0.25, 2), 1);
  else if (key === "turn" || (joint && id !== "tool"))
    adjust("turn", cap(n, -360, 360) - part.angle / rad);
  else if (joint) adjust("z", n - part.z);
  else {
    const axis = key.at(-1);
    const global = key.startsWith("move-") || s.space === "world";
    if (global) {
      // Invert the parent transform to modify a single world axis, even on
      // a rotated and scaled child. Blender stores local values.
      const parent = groups[part.parent]?.world ?? identity;
      const d = (n - part.world[axis]) / parent.scale;
      if (axis === "z") adjust("z", d);
      else {
        const a = (axis === "x" ? 0 : Math.PI / 2) - parent.angle;
        adjust("x", Math.cos(a) * d);
        adjust("y", Math.sin(a) * d);
      }
    } else adjust(axis, n - part[axis]);
  }
}

const icons = {
  open: "M5 9l7 7 7-7",
  closed: "M9 5l7 7-7 7",
  mesh: "M3 7l9-5 9 5v10l-9 5-9-5Z M3 7l9 5 9-5M12 12v10",
  eye: "M2 12Q12-4 22 12 12 28 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  hidden: "M3 3l18 18M5 8q-2 2-3 4 6 9 14 6M9 6q8-2 13 6l-3 4M10 10a3 3 0 0 0 4 4",
};
const icon = (id) =>
  `<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[id]}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
function layers(s, groups) {
  return `<div class="ed-group me-tree"><div class="ed-line"><h3>场景图层</h3>
    <button data-act="reveal" title="展开并显示所有图层">全部显示</button></div>
    <div>${groups
      .filter((p) => !p.collapsed)
      .map((p) => {
        const { id, hidden, depth } = p;
        const parent = groups.some((child) => groups[child.parent] === p);
        const title = names[id];
        const show = (hidden ? "显示" : "隐藏") + title;
        return `<div class="me-layer" data-selected="${s.part === id}" data-muted="${hidden}" style="padding-left:${depth * 9}px">
        ${parent ? `<button data-act="fold" data-val="${id}" aria-label="${s.fold[id] ? "展开" : "折叠"}${title}" aria-expanded="${!s.fold[id]}">${icon(s.fold[id] ? "closed" : "open")}</button>` : ""}
        <button data-act="part" data-val="${id}" title="${title} · ${p.name}" aria-pressed="${s.part === id}">${parent ? "" : icon("mesh")}${title}</button>
        <button data-act="visible" data-val="${id}" title="${show}" aria-label="${show}" aria-pressed="${!hidden}">${icon(hidden ? "hidden" : "eye")}</button>
      </div>`;
      })
      .join("")}</div>
    <div class="sub">${groups.filter((g) => !g.hidden).length} / ${groups.length} 可见</div>
  </div>`;
}

const finish = ["石墨", "钢", "白瓷", "橙", "钛灰", "黑", "牛皮纸", "浅金"];
function properties(s, part) {
  const { id, world, hidden } = part;
  const where = s.space === "world" ? world : part;
  const paint = s.edits[id]?.paint ?? -1;
  const number = (label, key, v, step = 0.1) =>
    `<label>${label}<input type="number" step="${step}" data-act="${key}" value="${f(v)}"/></label>`;
  return `<div class="ed-group me-pose"><div class="ed-line"><h3>${names[id]}</h3><span class="sub">${hidden ? "隐藏" : part.name}</span></div>
    <div class="ed-line"><b>位置 · mm</b><div class="wb-segment">${options("space", s.space, { local: "局部", world: "世界" })}</div></div>
    <div class="me-prop">${axes.map((a) => number(a.toUpperCase(), "place-" + a, where[a])).join("")}</div>
    <div class="me-prop">${number("旋转 Z · °", "turn", part.angle / rad, 1)}${number("缩放", "scale", part.scale, 0.05)}</div>
    <div class="ed-line"><span class="sub">局部旋转和缩放</span><button data-act="reset-part" ${s.edits[id] ? "" : "disabled"}>复位</button></div>
    <h3>材质</h3>
    <div class="me-material">${[-1, 0, 1, 2, 3, 6]
      .map((i) => {
        const name = finish[i] ?? "原材质";
        return `<button data-act="paint" data-val="${i}" title="${name}" aria-label="${name}" aria-pressed="${paint === i}"><span style="background:${i < 0 ? "linear-gradient(135deg,#fff 45%,#bb3428 45% 55%,#fff 55%)" : "rgb(" + materials[i] + ")"}"></span></button>`;
      })
      .join("")}</div>
  </div>`;
}

export function panels(s, scene) {
  const groups = scene.groups;
  const part = partOf(groups, s.part) ?? groups[0];
  const reset = customized(s)
    ? '<div class="ed-group"><button data-act="restore-scene">还原全部图层与变换</button></div>'
    : "";
  return { left: layers(s, groups) + reset, right: properties(s, part) };
}

export const editorCSS = `
  .me-tree.ed-group{padding:12px 6px;gap:6px}
  .me-tree>.ed-line,.me-tree>.sub{padding-inline:5px}
  .me-tree>.ed-line,.me-pose .ed-line,.me-joint .ed-line,.me-spec .ed-line{justify-content:space-between;gap:4px;flex-wrap:wrap}
  .me-layer{display:flex;align-items:center;border-radius:5px;position:relative}
  .me-layer:hover{background:var(--soft)}
  .me-layer[data-selected=true]{background:var(--tint)}
  .me-layer button,.me-layer button:is(:hover,[aria-pressed]),.me-tree .ed-line button{border:0;background:transparent;color:inherit;box-shadow:none;display:flex;align-items:center;justify-content:center;padding:0;min-width:24px}
  .me-layer button:is([aria-pressed],:enabled):hover,.me-tree .ed-line button:hover{background:color-mix(in srgb,var(--ink) 7%,transparent)}
  .me-layer [data-act=part][aria-pressed]{justify-content:flex-start;flex:1;gap:5px;font-size:13px;white-space:nowrap;font-weight:450}
  .me-layer [data-act=part][aria-pressed=true]{font-weight:640}
  .me-layer [data-act=visible][aria-pressed]{min-width:27px}
  .me-layer[data-muted=true],.me-layer svg,.me-tree .ed-line button{color:var(--muted)}
  .me-tree .ed-line button{font-size:12px;padding:2px;min-height:25px}
  .me-pose .wb-segment{padding:2px;gap:1px}
  .me-pose button,.me-pose .wb-segment button{font-size:12px;padding:3px 5px;min-height:26px}
  .me-prop{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:5px}
  .me-prop label{font-size:12px;display:grid;gap:4px;color:var(--muted)}
  .me-prop input[type=number]{width:100%;color:var(--ink);padding:5px 4px;font:12px var(--mono);min-height:30px;background:var(--ground);appearance:textfield}
  .me-prop input::-webkit-inner-spin-button,.me-prop input::-webkit-outer-spin-button{-webkit-appearance:none}
  .me-material{display:flex;gap:3px;flex-wrap:wrap}
  .me-material button,.me-material button[aria-pressed]:hover,.me-material button[aria-pressed=true]{padding:2px;flex:1;display:grid;place-items:center;min-width:24px;background:transparent;border-color:transparent;box-shadow:none}
  .me-material button[aria-pressed=true],.me-material button[aria-pressed]:hover{border-color:var(--ink)}
  .me-material button span{display:block;border-radius:3px;width:100%;height:17px;border:1px solid #8886}
  .me-spec,.me-joint,.me-pose{font-size:13px}
  .me-spec input[type=range],.me-joint input[type=range]{width:100%;display:block;margin:0}
  @media(pointer:coarse),(max-width:540px){
    .me-pose button,.me-tree .ed-line button,.me-pose .wb-segment button,.me-prop input[type=number]{min-height:44px}
    .me-layer [data-act=visible][aria-pressed],.me-layer button[data-act=fold]{min-width:36px}
    .me-prop input[type=number]{font-size:16px}
  }
`;
