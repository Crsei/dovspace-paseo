import { render } from "./r2-r6-render.mjs";
import { transforms } from "./r2-r6-editor.mjs";

const modes = { iso: "透视", top: "俯视", front: "正视", side: "侧视", free: "自由" };
const bound = (v, low, high) => Math.min(high, Math.max(low, v));
export function camera(mode = "iso") {
  const [yaw, pitch] = { top: [0, 90], front: [0, 0], side: [90, 0] }[mode] ?? [24, 20];
  return { mode, yaw, pitch, zoom: 1, panX: 0, panY: 0 };
}

function rotate(v, x, y, pan) {
  if (pan) {
    v.panX = bound(v.panX + x, -0.45, 0.45);
    v.panY = bound(v.panY + y, -0.45, 0.45);
  } else {
    v.yaw = (v.yaw + 360 + x * 235) % 360;
    v.pitch = bound(v.pitch + y * 150, -15, 90);
    v.mode = "free";
  }
}
export function changeView(s, action) {
  if (action === "in" || action === "out") {
    s.camera.zoom = bound(s.camera.zoom * (action === "in" ? 1.2 : 1 / 1.2), 0.5, 3.5);
  } else if (action === "fit") s.camera = camera();
  else if (Object.hasOwn(modes, action)) s.camera = camera(action);
}

const icons = {
  in: "M5 12h14M12 5v14",
  out: "M5 12h14",
  fit: "M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6",
};
const control = (key, name) =>
  `<button data-act="view" data-val="${key}" title="${name}" aria-label="${name}"><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[key]}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;

export function viewport(s, caption, extra, leading = "") {
  const { mode } = s.camera;
  return `<div class="me-window">
    <div class="me-bar">${leading}
      <select data-act="view" aria-label="模型视角">${Object.entries(modes)
        .map(
          ([k, label]) =>
            `<option value="${k}"${k === mode ? " selected" : ""}${k === "free" ? " disabled" : ""}>${label}</option>`,
        )
        .join("")}</select>
      ${extra}
      <button data-act="gizmo" aria-pressed="${s.gizmo}" title="显示或隐藏世界坐标轴，沿轴拖动选中对象">移动</button>
      <span>${control("out", "缩小")}${control("in", "放大")}${control("fit", "恢复视角")}</span>
    </div>
    <div class="me-view">
      <canvas class="me-canvas" tabindex="0" role="img" aria-label="${caption}。拖动或方向键旋转，按加减键缩放，Home 复位。" title="拖动旋转，Shift 拖动平移，滚轮缩放"></canvas>
      <span class="me-caption">${caption}</span>
      <span class="me-hint">${s.gizmo ? "拖动轴移动 · 拖动画布旋转" : "拖动旋转 · 滚轮缩放"}</span>
      <svg class="me-axis" viewBox="-32 -32 64 64" aria-hidden="true"></svg>
    </div>
  </div>`;
}
function axes({ yaw, pitch }) {
  const r = (yaw * Math.PI) / 180,
    t = (pitch * Math.PI) / 180;
  return [
    [Math.cos(r), Math.sin(r) * Math.sin(t)],
    [Math.sin(r), -Math.cos(r) * Math.sin(t)],
    [0, -Math.cos(t)],
  ]
    .map(([x, y], i) =>
      Math.hypot(x, y) < 0.22
        ? ""
        : `<path d="M0 0L${x * 18} ${y * 18}" stroke="currentColor" stroke-width="1.5"/><text x="${x * 25}" y="${y * 25 + 4}" text-anchor="middle" fill="currentColor">${"XYZ"[i]}</text>`,
    )
    .join("");
}

const panels = new WeakMap();
let observer;
// Project a constant-size world-axis manipulator and retain the projected
// distance per mm for dragging. This also works in a zoomed PM viewport.
function handles(ctx, project, ratio, part) {
  if (!part || part.hidden) return [];
  const world = part.world;
  const origin = [
    world.x,
    world.y,
    world.z + ({ j1: 172, j2: 213, rail: 28, base: 70 }[part.id] ?? 0) * world.scale,
  ];
  const [x, y] = project(...origin);
  const length = Math.min(70 * ratio, Math.min(ctx.canvas.width, ctx.canvas.height) * 0.21);
  const result = [];
  ctx.save();
  ctx.setLineDash([]);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "600 " + 12 * ratio + "px sans-serif";
  for (const [index, axis] of ["x", "y", "z"].entries()) {
    const target = [...origin];
    target[index]++;
    const [ax, ay] = project(...target);
    const pixels = Math.hypot(ax - x, ay - y);
    if (pixels < 0.06 * ratio) continue;
    const dx = (ax - x) / pixels,
      dy = (ay - y) / pixels;
    const tx = x + length * dx,
      ty = y + length * dy;
    result.push({ axis, start: world[axis], x, y, dx, dy, pixels, length, ratio });
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(tx, ty);
    ctx.strokeStyle = "#ffffffba";
    ctx.lineWidth = 4 * ratio;
    ctx.stroke();
    ctx.strokeStyle = ctx.fillStyle = ["#bc3b37", "#1a784d", "#2465be"][index];
    ctx.lineWidth = 2 * ratio;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(tx, ty, 9 * ratio, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.fillText(axis.toUpperCase(), tx, ty + ratio * 0.5);
  }
  ctx.restore();
  return result;
}
function connect(canvas, send) {
  const panel = {};
  panels.set(canvas, panel);
  let origin, queued;
  function paint(fast = false) {
    const { s, scene, overlay, selected } = panel;
    if (!canvas.clientWidth || !canvas.clientHeight || !canvas.isConnected) return;
    panel.size = canvas.clientWidth + "/" + canvas.clientHeight;
    const moving = fast || s.playing || (origin?.moved && !!origin.handle);
    const ratio = Math.min(
      moving ? 1 : 2,
      Math.sqrt((moving ? 175000 : 775000) / (canvas.clientWidth * canvas.clientHeight)),
    );
    const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
    const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const theme = document.documentElement.dataset.theme;
    const dark = theme ? theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    const ctx = canvas.getContext("2d");
    const image = render(scene, s.camera, width, height, dark, selected, moving);
    panel.ids = image.ids;
    ctx.putImageData(new ImageData(image.data, width, height), 0, 0);
    overlay?.(ctx, image.project, ratio, dark);
    panel.handles = s.gizmo
      ? handles(
          ctx,
          image.project,
          ratio,
          scene.groups.find((p) => p.id === selected),
        )
      : [];
    canvas.parentElement.querySelector(".me-axis").innerHTML = axes(s.camera);
  }
  panel.paint = paint;
  if (!observer) {
    const refresh = () => panels.get(document.querySelector("canvas.me-canvas"))?.paint();
    observer = new ResizeObserver((entries) => {
      for (const { target } of entries) {
        if (!target.isConnected) {
          observer.unobserve(target);
          continue;
        }
        const node = panels.get(target);
        if (node && node.size !== target.clientWidth + "/" + target.clientHeight) node.paint();
      }
    });
    new MutationObserver(refresh).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", refresh);
    document.addEventListener("focusin", (event) => {
      const active = panels.get(document.querySelector("canvas.me-canvas"));
      if (active?.s.playing && event.target.matches(".wb-properties input")) send("play");
    });
  }
  observer.observe(canvas);
  function point(event) {
    const rect = canvas.getBoundingClientRect();
    return [
      ((event.clientX - rect.left) * canvas.width) / rect.width,
      ((event.clientY - rect.top) * canvas.height) / rect.height,
    ];
  }
  function hit(event) {
    const [x, y] = point(event);
    return panel.handles?.find((h) => {
      const u = x - h.x,
        v = y - h.y,
        d = u * h.dx + v * h.dy;
      return (
        d >= 12 * h.ratio &&
        d <= h.length + 12 * h.ratio &&
        Math.abs(u * h.dy - v * h.dx) < 11 * h.ratio
      );
    });
  }
  canvas.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    const handle = hit(event);
    if (handle && panel.s.playing) send("play");
    const rect = canvas.getBoundingClientRect();
    origin = {
      x: event.clientX,
      y: event.clientY,
      view: { ...panel.s.camera },
      handle,
      unit: handle ? (handle.ratio * canvas.clientWidth) / rect.width : 1,
    };
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!origin) canvas.style.cursor = hit(event) ? "move" : "";
    if (!origin || !canvas.hasPointerCapture(event.pointerId)) return;
    const x = event.clientX - origin.x,
      y = event.clientY - origin.y;
    if (Math.hypot(x, y) < 3 && !origin.moved) return;
    origin.moved = true;
    if (origin.handle) {
      const { axis, start, dx, dy, pixels } = origin.handle;
      const delta = ((x * dx + y * dy) * origin.unit) / pixels;
      send("move-" + axis, Math.round((start + delta) * 100) / 100);
      return;
    }
    panel.s.camera = { ...origin.view };
    rotate(panel.s.camera, x / canvas.clientWidth, y / canvas.clientHeight, event.shiftKey);
    if (!queued)
      queued = requestAnimationFrame(() => {
        queued = null;
        paint(true);
      });
  });
  canvas.addEventListener("lostpointercapture", (event) => {
    if (!origin || !event.isPrimary) return;
    if (queued) cancelAnimationFrame(queued);
    queued = null;
    const { moved, handle } = origin;
    origin = null;
    if (moved && handle) return paint();
    if (moved && canvas.isConnected) send("view", "changed");
  });
  canvas.addEventListener("pointerup", (event) => {
    if (!origin || origin.moved || !event.isPrimary) return;
    const [x, y] = point(event).map(Math.floor);
    const part = panel.scene.groups[panel.ids[y * canvas.width + x] - 1];
    if (part) send("part", part.id);
  });
  canvas.addEventListener(
    "wheel",
    (e) => {
      if (e.ctrlKey || e.metaKey || !e.deltaY) return;
      e.preventDefault();
      send("view", e.deltaY < 0 ? "in" : "out");
    },
    { passive: false },
  );
  canvas.addEventListener("keydown", (e) => {
    const key = { Home: "fit", "+": "in", "=": "in", "-": "out" }[e.key];
    if (key) send("view", key);
    else if (e.key.startsWith("Arrow")) {
      const delta = (a, b) => 0.06 * ((e.key === "Arrow" + a) - (e.key === "Arrow" + b));
      rotate(panel.s.camera, delta("Right", "Left"), delta("Up", "Down"), e.shiftKey);
      send("view", "changed");
    } else return;
    e.preventDefault();
  });
  return panel;
}
export function show(root, s, send, scene, selected, overlay) {
  const canvas = root.querySelector("canvas.me-canvas");
  if (!canvas) return;
  const panel = panels.get(canvas) ?? connect(canvas, send);
  Object.assign(panel, { s, scene, selected, overlay });
  panel.paint();
}
export function thumbnail(scene, w, h) {
  transforms(scene.groups, {});
  const { data, width, height } = render(scene, camera(), w, h);
  return { data, width, height };
}
export const controls = `
 & .me-layout{border:1px solid var(--line);border-radius:8px;overflow:hidden;font-size:13px}
 & .me-window{min-width:0;display:grid;grid-template-rows:auto 1fr}
 & .me-bar,& .me-bar>span{display:flex;align-items:center;gap:4px;flex-wrap:wrap}
 & .me-bar{padding:5px 7px;border-bottom:1px solid var(--line)}
 & .me-bar>span{margin-left:auto}
 & .me-bar>button,& .me-bar>span button,& .me-bar>select{border-color:transparent;background:transparent;padding-inline:7px}
 & .me-bar>button[aria-pressed=true]{background:var(--soft);color:var(--ink);border-color:var(--line)}
 & .me-bar button{display:inline-flex;align-items:center;justify-content:center}
 & .me-view{position:relative;min-height:clamp(326px,calc(100dvh - 303px),655px);background:var(--soft)}
 & .me-canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;touch-action:none;cursor:grab;outline-offset:-3px}
 & .me-canvas:active{cursor:grabbing}
 & .me-axis,& .me-caption,& .me-hint{position:absolute;pointer-events:none;font-size:12px;user-select:none}
 & .me-axis{width:60px;height:60px;bottom:8px;right:8px}
 & .me-caption,& .me-hint{left:10px;top:10px;background:color-mix(in srgb,var(--paper) 84%,transparent);padding:3px 7px;border-radius:4px}
 & .me-hint{top:auto;bottom:10px}
 & .me-under{border-top:1px solid var(--line);padding:10px 12px}
 @media(pointer:coarse),(max-width:540px){& .me-bar>span button{min-width:44px}}
 @container work (max-width:640px){
   & .me-view{min-height:clamp(265px,91cqw,371px)}
 }
 @container work (max-width:405px){
   & .me-bar,& .me-bar>span{gap:1px}
   & .me-bar select,& .me-bar button{padding-inline:5px}
   & .me-hint{display:none}
   & .me-axis{width:48px;height:48px}
 }
`;
