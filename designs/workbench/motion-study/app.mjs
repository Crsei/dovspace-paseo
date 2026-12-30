import { parts, timeline, zero, clamp } from "./director.mjs";
import { renderer, positions } from "./renderer.mjs";
import { painter } from "./sheet.mjs";
import { icon } from "./studio.mjs";

const $ = (selector) => document.querySelector(selector);
const all = (selector) => Array.from(document.querySelectorAll(selector));
const workspace = $("#workspace"),
  viewer = $("#viewer"),
  page = $("#page"),
  canvas = $("#pcb"),
  paper = $(".sheet");
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const compact = matchMedia("(max-width: 979px)");
const film = location.hash === "#reel";
let isolatedView;
let active = 0,
  t = 0,
  playing = false,
  repeat = true,
  frame,
  started,
  scene,
  manual = null,
  amount = null,
  popupTimer = 0;
let hidden = new Set(),
  offsets = zero(),
  solo = null;
const undo = [],
  redo = [];
const input = $("#time"),
  axes = all("[data-axis]");
const rows = all("[data-item]");
const transport = $("#transport"),
  exchange = $("#exchange");
const renderSheet = painter(paper);
const engine = renderer(canvas);
const action = (name) => $('[data-action="' + name + '"]');
const initialView = () => ({ yaw: -19, tilt: 46, zoom: 1, x: 0, y: 0, z: 0, px: 336, py: 196 });
const angle = (a) => ((((a + 180) % 360) + 360) % 360) - 180;
const axesOf = (p) => [p.x, p.y, 0];
const fmt = (v) => Math.round(v * 10) / 10;
function setPressed(button, pressed) {
  button.setAttribute("aria-pressed", pressed);
}
function message(text) {
  const notice = $("#status");
  if (film) return;
  clearTimeout(popupTimer);
  notice.hidden = false;
  notice.textContent = text;
  popupTimer = setTimeout(() => {
    notice.hidden = true;
  }, 2350);
}
function dimensions() {
  const style = getComputedStyle(viewer);
  const w = viewer.clientWidth - 2 * parseFloat(style.paddingLeft);
  const h = viewer.clientHeight - 2 * parseFloat(style.paddingTop);
  const cropped = workspace.dataset.display === "studio" && (isolatedView ?? (h < 550 && w > 520));
  viewer.toggleAttribute("data-crop", cropped);
  setPressed(action("view"), cropped);
  action("view").dataset.caption = cropped ? "看数据表" : "只看控制板";
  const [width, height] = cropped ? [672, 382] : [720, 900];
  const ratio = Math.max(0.1, Math.min(w / width, h / height));
  const maxResolution = engine.kind === "WebGL 2" ? 1.8 : 1;
  const dpr = clamp(devicePixelRatio * ratio, film ? 1.5 : 0.85, film ? 2.5 : maxResolution);
  page.style.width = width * ratio + "px";
  page.style.height = height * ratio + "px";
  paper.style.transform = "scale(" + ratio + ")";
  if (canvas.width !== Math.round(dpr * 672)) {
    canvas.width = Math.round(dpr * 672);
    canvas.height = Math.round(dpr * 382);
  }
}
function slider(el, value, label) {
  if (el.valueAsNumber !== value) el.value = String(value);
  el.style.setProperty(
    "--pct",
    ((el.valueAsNumber - Number(el.min)) / (Number(el.max) - Number(el.min))) * 100 + "%",
  );
  if (label) el.nextElementSibling.textContent = label;
}
let lastPart = -1,
  visKey = "";
function properties() {
  const id = active || scene.id || 20;
  const part = parts[id - 1];
  if (id !== lastPart) {
    $("#part-id").textContent = "U" + id;
    $("#part-name").textContent = part.label;
    $("#slug").textContent = part.slug;
    rows.forEach((r, i) => {
      r.toggleAttribute("data-active", i === id - 1);
      setPressed(r.firstElementChild, i === id - 1);
    });
    if (playing && !compact.matches && !$("#layers").matches(":hover"))
      rows[id - 1].scrollIntoView({ block: "nearest" });
    lastPart = id;
  }
  const currentKey = Array.from(hidden).join(",") + "|" + id;
  if (currentKey !== visKey) {
    visKey = currentKey;
    $("#visible-count").textContent = 20 - hidden.size + " / 20 可见";
    for (const row of rows) {
      const n = Number(row.dataset.item),
        isHidden = hidden.has(n);
      const b = row.querySelector("[data-eye]");
      const title = (isHidden ? "显示" : "隐藏") + parts[n - 1].label;
      row.toggleAttribute("data-hidden", isHidden);
      if (b.title !== title) {
        b.title = title;
        b.setAttribute("aria-label", title);
        b.innerHTML = icon(isHidden ? "hide" : "eye");
      }
    }
    $("#reveal").textContent = hidden.has(id) ? "显示" : "隐藏";
    const isolate = hidden.size === 19 && !hidden.has(id);
    $("#isolate").textContent = isolate ? "退出独显" : "独显";
    setPressed($("#isolate"), isolate);
  }
  const xyz = axesOf(part);
  axes.forEach((el, k) => {
    if (el !== document.activeElement) el.value = fmt(xyz[k] + scene.move[4 * id + k]);
  });
  const { yaw, tilt, zoom } = scene.view;
  slider(
    $("#amount"),
    Math.round((amount ?? scene.explode) * 100),
    Math.round((amount ?? scene.explode) * 100) + "%",
  );
  slider($("#orbit"), Math.round(angle(yaw)), Math.round(angle(yaw)) + "°");
  slider($("#tilt"), Math.round(tilt), Math.round(tilt) + "°");
  slider($("#scale"), Math.round(zoom * 100) / 100, zoom.toFixed(2) + "×");
  slider(input, t);
  $("#elapsed").textContent = t.toFixed(2).padStart(5, "0");
  action("undo").disabled = !undo.length;
  action("redo").disabled = !redo.length;
  setPressed(action("repeat"), repeat);
}
function paint() {
  const d = timeline(t);
  if (amount !== null) {
    for (const p of parts) d.motion[p.id][2] = p.burst * amount;
    d.labels = 0;
  }
  if (manual) {
    d.view = manual;
    d.labels = 0;
  }
  positions(d, { offsets, hidden, active });
  scene = d;
  engine.draw(d);
  renderSheet(d, hidden);
  if (!film) properties();
}
function showPlayIcon() {
  const button = action("play");
  button.innerHTML = icon(playing ? "pause" : "play");
  const text = playing ? "暂停" : "播放";
  button.setAttribute("aria-label", text);
  button.title = text;
}
function pause() {
  if (!playing) return;
  playing = false;
  cancelAnimationFrame(frame);
  showPlayIcon();
}
function seek(second) {
  pause();
  t = clamp(second, 0, 20);
  amount = null;
  manual = null;
  active = 0;
  paint();
}
function step(now) {
  if (!playing) return;
  const elapsed = Math.max(0, (now - started) / 1000);
  t = repeat ? elapsed % 20 : Math.min(20, elapsed);
  paint();
  if (t >= 20) {
    pause();
    return;
  }
  frame = requestAnimationFrame(step);
}
function play() {
  if (playing) return;
  playing = true;
  manual = null;
  active = 0;
  amount = null;
  if (t >= 20) t = 0;
  started = performance.now() - t * 1000;
  showPlayIcon();
  frame = requestAnimationFrame(step);
}
const togglePlay = () => (playing ? pause() : play());
function changeDisplay(mode) {
  workspace.dataset.display = mode;
  dimensions();
  paint();
}
function snapshot() {
  return JSON.stringify({
    name: "Dovspace O56",
    schema: 1,
    t,
    offsets,
    hidden: [...hidden],
    view: manual,
    amount,
    active,
  });
}
function record() {
  undo.push(snapshot());
  if (undo.length > 40) undo.shift();
  redo.length = 0;
}
function restore(data) {
  const o = JSON.parse(data);
  const ok = (n, a, b) => Number.isFinite(n) && n >= a && n <= b;
  const validId = (n) => Number.isInteger(n) && ok(n, 1, 20);
  const camera = o.view;
  if (
    o.name !== "Dovspace O56" ||
    o.schema !== 1 ||
    !ok(o.t, 0, 20) ||
    !Array.isArray(o.offsets) ||
    o.offsets.length !== 21 ||
    !o.offsets.every(
      (v) => Array.isArray(v) && v.length === 3 && v.every((n) => ok(n, -200, 200)),
    ) ||
    !Array.isArray(o.hidden) ||
    !o.hidden.every(validId) ||
    !(o.active === 0 || validId(o.active)) ||
    !(o.amount === null || ok(o.amount, 0, 1)) ||
    !(
      camera === null ||
      (ok(camera.yaw, -180, 180) &&
        ok(camera.tilt, 12, 90) &&
        ok(camera.zoom, 0.6, 4) &&
        ["x", "y", "z", "px", "py"].every((k) => ok(camera[k], -900, 900)))
    )
  )
    throw Error("文件内容与 O56 场景格式不符");
  pause();
  t = o.t;
  active = o.active;
  manual = camera;
  hidden = new Set(o.hidden);
  amount = o.amount;
  solo = null;
  offsets = o.offsets;
  paint();
}
function history(source, dest) {
  if (source.length) {
    dest.push(snapshot());
    restore(source.pop());
  }
}
function select(id, framePart = false, follow = false) {
  pause();
  active = id;
  const p = parts[id - 1],
    r = rows[id - 1];
  r.closest("details").open = true;
  if (follow) r.scrollIntoView({ block: "nearest" });
  if (framePart) {
    manual = {
      ...initialView(),
      x: p.x + scene.move[id * 4],
      y: p.y + scene.move[id * 4 + 1],
      z: p.z + scene.move[id * 4 + 2],
      zoom: clamp(100 / Math.max(p.w, p.h), 1.8, 3.7),
    };
  } else if (scene.view.zoom > 1.3) {
    manual = initialView();
  }
  paint();
}
function toggleEye(id) {
  pause();
  record();
  solo = null;
  if (hidden.has(id)) hidden.delete(id);
  else hidden.add(id);
  paint();
}
function saveExchange(load) {
  pause();
  $("#help").textContent = load ? "粘贴此前保存的 O56 场景。" : "复制场景数据，另存为 JSON。";
  const field = $("#serialized");
  field.value = load ? "" : snapshot();
  field.readOnly = !load;
  $("#confirm-file").textContent = load ? "打开场景" : "选中全部";
  exchange.showModal();
  field.focus();
  field.select();
}
function importData(data) {
  const prev = snapshot();
  try {
    restore(data);
    undo.push(prev);
    redo.length = 0;
    exchange.close();
    paint();
    message("场景已打开");
  } catch {
    if (exchange.open) $("#help").textContent = "无法读取这份 O56 场景，请检查内容。";
    else message("场景格式不符");
  }
}
function saveFile() {
  if (window.self !== window.top) {
    saveExchange(false);
    return;
  }
  pause();
  const a = document.createElement("a");
  a.download = "O56-controller.json";
  a.href = URL.createObjectURL(new Blob([snapshot()], { type: "application/json" }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function drawer(name) {
  const had = workspace.dataset.drawer;
  const opened = name !== had && name && compact.matches ? name : "";
  workspace.dataset.drawer = opened;
  $("#shade").hidden = !opened;
  viewer.inert = transport.inert = !!opened;
  if (opened) {
    pause();
    const local = $(opened === "prop" ? "#properties" : "#layers");
    local.querySelector("button").focus({ preventScroll: true });
  } else if (had) action(had).focus({ preventScroll: true });
}
const selection = () => active || scene.id || 20;
function handleTool(tool) {
  if (tool === "view") {
    isolatedView = !viewer.hasAttribute("data-crop");
    dimensions();
    paint();
    return;
  }
  switch (tool) {
    case "play":
      togglePlay();
      return;
    case "prev":
      seek(Math.max(0, scene.n - 1) * 3.2 + 1);
      return;
    case "next":
      seek(Math.min(5, scene.n + 1) * 3.2 + 1);
      return;
    case "repeat":
      repeat = !repeat;
      setPressed(action("repeat"), repeat);
      return;
    case "center":
      select(selection(), true);
      return;
    case "layers":
    case "prop":
      drawer(tool);
      return;
    case "close":
      if (exchange.open) exchange.close();
      else drawer("");
      return;
    case "undo":
      history(undo, redo);
      return;
    case "redo":
      history(redo, undo);
      return;
    case "reset":
      record();
      offsets = zero();
      hidden = new Set();
      solo = null;
      seek(0);
      message("场景已复位，可撤销");
      return;
    case "save":
      saveFile();
      return;
    case "load":
      if (window.self === window.top) $("#file").click();
      else saveExchange(true);
      return;
    case "expand":
      drawer("");
      changeDisplay(workspace.dataset.display === "clean" ? "studio" : "clean");
      return;
  }
}
workspace.addEventListener("click", (e) => {
  if (film) return;
  const b = e.target.closest("button");
  if (!b) return;
  const { stage, focus, eye, action: tool } = b.dataset;
  if (stage !== undefined) seek(Number(stage) * 3.2 + (Number(stage) === 5 ? 1.67 : 1.24));
  else if (focus)
    select(Number(focus), b.classList.contains("repo") || b.classList.contains("flag"), true);
  else if (eye) toggleEye(Number(eye));
  else if (tool) handleTool(tool);
});
$("#confirm-file").addEventListener("click", () => {
  const field = $("#serialized");
  if (field.readOnly) {
    field.focus();
    field.select();
  } else importData(field.value);
});
$("#file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = "";
  if (file.size > 32768) {
    message("文件超出场景大小");
    return;
  }
  importData(await file.text());
});
$("#shade").addEventListener("click", () => drawer(""));
$("#show-all").addEventListener("click", () => {
  pause();
  record();
  hidden.clear();
  solo = null;
  paint();
});
$("#reveal").addEventListener("click", () => toggleEye(selection()));
$("#isolate").addEventListener("click", () => {
  pause();
  record();
  const id = selection();
  if (hidden.size === 19 && !hidden.has(id)) {
    hidden = solo ?? new Set();
    solo = null;
  } else {
    if (!solo) solo = hidden;
    hidden = new Set(parts.map((item) => item.id).filter((i) => i !== id));
  }
  select(id);
});
$("#frame").addEventListener("click", () => {
  pause();
  manual = initialView();
  paint();
});
$("#reset-one").addEventListener("click", () => {
  pause();
  record();
  offsets[selection()] = [0, 0, 0];
  paint();
});
function separate(value) {
  pause();
  record();
  amount = value;
  manual = initialView();
  manual.py = value ? 252 : 196;
  manual.zoom = value ? 0.84 : 1;
  paint();
}
$("#flat").addEventListener("click", () => separate(0));
$("#exploded").addEventListener("click", () => separate(1));
input.addEventListener("input", () => seek(input.valueAsNumber));
for (const el of axes) {
  el.addEventListener("focus", () => {
    pause();
    el.select();
  });
  el.addEventListener("change", () => {
    const id = selection(),
      a = Number(el.dataset.axis);
    if (Number.isFinite(el.valueAsNumber)) {
      pause();
      record();
      active = id;
      const p = clamp(el.valueAsNumber, -100, 100);
      offsets[id][a] = fmt(p - axesOf(parts[id - 1])[a] - scene.motion[id][a]);
      el.value = fmt(p);
    } else el.value = fmt(axesOf(parts[id - 1])[a] + scene.move[id * 4 + a]);
    paint();
  });
  el.addEventListener("keydown", (e) => {
    if (e.key === "Enter") el.blur();
  });
}
for (const el of all(".dial input")) {
  let tracking = false;
  el.addEventListener("input", () => {
    pause();
    if (!tracking) {
      record();
      tracking = true;
    }
    const value = el.valueAsNumber;
    manual = { ...(manual ?? scene.view) };
    if (el.id === "amount") {
      amount = value / 100;
      manual = initialView();
      manual.zoom = 1 - amount * 0.16;
      manual.py = 196 + amount * 56;
    } else manual[{ orbit: "yaw", tilt: "tilt", scale: "zoom" }[el.id]] = value;
    paint();
  });
  el.addEventListener("change", () => {
    tracking = false;
  });
}
const pointers = new Map();
let down,
  dragged = false;
const point = (e) => [e.clientX, e.clientY];
const distance = ([x, y], [u, v]) => Math.hypot(x - u, y - v);
function rotate(dx, dy, pan = false) {
  manual = { ...(manual ?? scene.view) };
  if (pan) {
    manual.px = clamp(manual.px + dx, -330, 810);
    manual.py = clamp(manual.py + dy, -200, 510);
  } else {
    manual.yaw = angle(manual.yaw + dx * 0.37);
    manual.tilt = clamp(manual.tilt - dy * 0.27, 12, 90);
  }
  paint();
}
function zoomBy(factor) {
  pause();
  manual = { ...(manual ?? scene.view) };
  manual.zoom = clamp(manual.zoom * factor, 0.6, 4);
  paint();
}
canvas.addEventListener("pointerdown", (e) => {
  if (film || e.button !== 0) return;
  pause();
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, point(e));
  dragged = pointers.size > 1;
  down = point(e);
});
canvas.addEventListener("pointermove", (e) => {
  const previous = pointers.get(e.pointerId);
  if (!previous) return;
  const here = point(e),
    scale = 672 / canvas.getBoundingClientRect().width;
  if (pointers.size > 1) {
    const other = [...pointers].find(([id]) => id !== e.pointerId)[1];
    zoomBy(distance(other, here) / Math.max(1, distance(other, previous)));
  } else {
    if (!dragged && distance(here, down) < 3) return;
    dragged = true;
    rotate((here[0] - previous[0]) * scale, (here[1] - previous[1]) * scale, e.shiftKey);
  }
  pointers.set(e.pointerId, here);
});
canvas.addEventListener("pointerup", (e) => {
  if (!pointers.has(e.pointerId)) return;
  pointers.delete(e.pointerId);
  if (dragged || pointers.size) return;
  const r = canvas.getBoundingClientRect();
  const picked = engine.pick(
    scene,
    ((e.clientX - r.x) * 672) / r.width,
    ((e.clientY - r.y) * 382) / r.height,
  );
  if (picked > 0 && picked <= 20) {
    active = picked;
    const row = rows[picked - 1];
    row.closest("details").open = true;
    if (!compact.matches) row.scrollIntoView({ block: "nearest" });
  } else active = 0;
  paint();
});
canvas.addEventListener("pointercancel", (e) => pointers.delete(e.pointerId));
canvas.addEventListener("lostpointercapture", (e) => pointers.delete(e.pointerId));
canvas.addEventListener("dblclick", () => (active ? select(active, true) : $("#frame").click()));
canvas.addEventListener(
  "wheel",
  (e) => {
    if (film) return;
    e.preventDefault();
    zoomBy(Math.exp(clamp(-e.deltaY * 0.0015, -0.25, 0.25)));
  },
  { passive: false },
);
canvas.addEventListener("keydown", (e) => {
  if (e.key.startsWith("Arrow")) {
    e.preventDefault();
    pause();
    rotate(
      { ArrowRight: 16, ArrowLeft: -16 }[e.key] ?? 0,
      { ArrowUp: -16, ArrowDown: 16 }[e.key] ?? 0,
    );
  }
});
document.addEventListener("keydown", (e) => {
  if (film || exchange.open) return;
  if (e.key === "Escape") {
    if (workspace.dataset.drawer) drawer("");
    else if (workspace.dataset.display === "clean") handleTool("expand");
    else {
      active = 0;
      paint();
    }
  }
  if (e.target.matches("input,textarea,select,summary,button")) return;
  if (e.code === "Space") {
    e.preventDefault();
    togglePlay();
  }
  if (e.key.toLowerCase() === "z" && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    handleTool(e.shiftKey ? "redo" : "undo");
  }
});
compact.addEventListener("change", () => drawer(""));
// On a scaled reader Chromium sometimes skips the click following a tap.
// Handle stationary taps only. Controls like sliders keep normal gestures.
if (window.top !== window.self) {
  let tap;
  workspace.addEventListener(
    "touchstart",
    (e) => {
      tap = null;
      if (e.touches.length !== 1 || (devicePixelRatio >= 1 && innerWidth <= screen.width)) return;
      const target = e.target.closest("summary,button:not(:disabled),#shade");
      if (target) tap = { target, point: e.touches[0], start: e.timeStamp };
    },
    { passive: true },
  );
  const moved = (p) =>
    !tap ||
    !p ||
    p.identifier !== tap.point.identifier ||
    Math.hypot(p.clientX - tap.point.clientX, p.clientY - tap.point.clientY) > 8;
  workspace.addEventListener(
    "touchmove",
    (e) => {
      if (moved(e.touches[0])) tap = null;
    },
    { passive: true },
  );
  workspace.addEventListener("touchcancel", () => {
    tap = null;
  });
  workspace.addEventListener(
    "touchend",
    (e) => {
      const current = tap;
      const ignore = moved(e.changedTouches[0]);
      tap = null;
      if (
        ignore ||
        e.touches.length ||
        !e.cancelable ||
        e.timeStamp - current.start > 500 ||
        !current.target.isConnected
      )
        return;
      e.preventDefault();
      current.target.click();
    },
    { passive: false },
  );
}
new ResizeObserver(() => {
  dimensions();
  paint();
}).observe(viewer);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pause();
});
changeDisplay(film ? "reel" : "studio");
workspace.dataset.engine = engine.kind;
workspace.dataset.ready = "yes";
if (film) {
  window.showFrame = (second) => {
    seek(second);
    return { stage: scene.n, active: scene.id, linked: scene.count };
  };
} else if (!reduced) play();
