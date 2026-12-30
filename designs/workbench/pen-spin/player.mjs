import { el, text, icon, notice } from "./dom.mjs";
import { HZ, STRIDE, STEPS, formatHands, reasons } from "./policy.mjs";

const clock = (step) => {
  const seconds = Math.floor(step / HZ);
  const m = String(Math.floor(seconds / 60)).padStart(2, "0");
  return m + ":" + String(seconds % 60).padStart(2, "0");
};
const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi));

function heightChart() {
  const canvas = el("chart");
  const ctx = canvas.getContext("2d");
  const gradient = (height) => {
    const ramp = ctx.createLinearGradient(0, 0, 0, height);
    ramp.addColorStop(0, "#fa6b3633");
    ramp.addColorStop(1, "#f8793905");
    return ramp;
  };
  const fmt = (frame) => (frame / HZ).toFixed(1) + "s";
  return (q, step) => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (w <= 0 || h <= 0) return;
    const scale = Math.max(1.5, Math.min(2.25, window.devicePixelRatio || 1));
    if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(h * scale)) {
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
    } else ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const start = Math.max(0, step - 3 * HZ);
    const cm = (i) => q[i * STRIDE + 24] * 100;
    let min = Infinity,
      max = -Infinity;
    for (let i = start; i <= step; i++) {
      min = Math.min(min, cm(i));
      max = Math.max(max, cm(i));
    }
    const lo = Math.max(0, Math.floor(min - 0.35)),
      hi = Math.ceil(Math.max(max + 0.35, lo + 3));
    const left = 22,
      bottom = h - 18,
      right = w - 4;
    const x = (i) => left + ((right - left) * (i - start)) / Math.max(1, step - start);
    const y = (n) => bottom - ((bottom - 9) * (n - lo)) / (hi - lo);
    ctx.font = "10px system-ui,sans-serif";
    ctx.lineWidth = 1;
    ctx.strokeStyle = "#e5e6e9";
    ctx.fillStyle = "#61666e";
    ctx.textAlign = "left";
    ctx.setLineDash([2, 3]);
    for (const n of [lo, hi]) {
      ctx.beginPath();
      ctx.moveTo(left, y(n));
      ctx.lineTo(right, y(n));
      ctx.stroke();
      ctx.fillText(String(n), 1, y(n) + 3);
    }
    ctx.setLineDash([]);
    for (let i = 0; i <= 3; i++) {
      const k = start + ((step - start) * i) / 3;
      ctx.textAlign = ["left", "center", "center", "right"][i];
      if (i === 0 || (i === 3 && step > 0) || step >= 60) ctx.fillText(fmt(k), x(k), h - 3);
    }
    ctx.beginPath();
    for (let i = start; i <= step; i++) ctx.lineTo(x(i), y(cm(i)));
    ctx.lineWidth = 1.55;
    ctx.strokeStyle = "#e85d29";
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.lineTo(x(step), bottom);
    ctx.lineTo(left, bottom);
    ctx.closePath();
    ctx.fillStyle = gradient(h);
    ctx.fill();
    ctx.fillStyle = "#ed581e";
    ctx.beginPath();
    ctx.arc(x(step), y(cm(step)), 2.6, 0, Math.PI * 2);
    ctx.fill();
    text("period", step >= 600 ? "最近 3 秒" : "落笔至今");
  };
}

export function player(view) {
  const drawChart = heightChart();
  let track,
    row,
    frame = 0,
    cursor = 0,
    target = null,
    lastTime = 0,
    dirty = true,
    playing = false,
    raf = 0;
  let lastChart = -1;
  let interrupted = false;
  const flags = { trace: true, hull: false };
  const scrub = el("scrub");
  const rail = el("rail");
  const getFloor = () => track.floor ?? row?.floor;
  const end = () =>
    interrupted
      ? Math.max(1, track.last)
      : Math.max(1, Math.min(STEPS, row?.end ?? STEPS, (getFloor() ?? STEPS) + 36));
  const position = () => frame;
  const invalidate = () => {
    dirty = true;
    if (!raf) raf = requestAnimationFrame(paint);
  };
  function run(enabled) {
    playing = enabled;
    lastTime = 0;
    const button = el("toggle");
    button.innerHTML = icon(playing ? "pause" : "play");
    button.setAttribute("aria-label", playing ? "暂停" : "播放");
    invalidate();
  }
  function seek(step, autoplay = false) {
    const value = clamp(Math.round(step), 0, end());
    target = track.last < value ? value : null;
    cursor = target == null ? value : Math.max(0, track.last);
    frame = Math.round(cursor);
    scrub.value = frame;
    run(autoplay);
  }
  function updateBuffer() {
    const limit = end();
    scrub.max = limit;
    rail.style.setProperty(
      "--buffer",
      Math.min(100, Math.max(0, (track.last * 100) / limit)) + "%",
    );
    const hit = el("hit");
    hit.hidden = getFloor() == null;
    if (!hit.hidden) hit.style.left = (100 * getFloor()) / limit + "%";
    text("length", limit === STEPS ? "01:00" : (limit / HZ).toFixed(2) + "s");
    if (target != null && target > end()) target = end();
    if (target != null && target <= track.last) {
      cursor = target;
      target = null;
      lastTime = 0;
    }
    if (interrupted) {
      notice("已停止 · 此段未计入统计");
    } else if (track.last < 0 || target != null) {
      notice(track.last < 0 ? "正在模拟落笔…" : "正在计算第 " + (target / HZ).toFixed(2) + " 秒…");
    } else if (track.calculated < track.last) {
      notice("示例回放 · 本机复算中");
    } else if (track.last < STEPS && !row?.warning) {
      notice("物理计算 · " + Math.floor((track.last / STEPS) * 100) + "%");
    } else notice("");
    invalidate();
  }
  function status(q, mask) {
    const state = el("flag");
    let word = "落笔中",
      kind = "idle";
    if (interrupted) {
      word = "已停止";
    } else if (row?.warning) {
      word = reasons.warn;
      kind = "bad";
    } else if (getFloor() != null && frame >= getFloor()) {
      word = "已落地";
      kind = "bad";
    } else if (frame === STEPS && row) {
      word = reasons[row.reason];
      kind = row.passed ? "good" : "bad";
    } else if (mask || frame >= (row?.first ?? 68)) {
      word = frame < 88 ? "接笔中" : "旋转中";
      kind = "good";
      if (q[frame * STRIDE + 24] < 0.08 && !mask) {
        word = "下落中";
        kind = "idle";
      }
    }
    if (state.dataset.kind !== kind) state.dataset.kind = kind;
    text("flag", word);
  }
  function draw(q) {
    const j = frame * STRIDE;
    const mask = q[j + 31];
    flags.mm = row?.mm ?? track.info?.mm ?? 16;
    flags.floor = getFloor();
    view.render(q, frame, flags);
    text("turns", q[j + 29].toFixed(2));
    text("height", (100 * q[j + 24]).toFixed(1));
    text("clock", end() === STEPS ? clock(frame) : (frame / HZ).toFixed(2) + "s");
    el("clock").title = "第 " + frame + " 步 · " + (frame / HZ).toFixed(3) + " 秒";
    text("scale", Math.round(view.camera.zoom * 100) + "%");
    text("contact", formatHands(mask));
    el("contact").title = "当前与笔接触的部位 · " + formatHands(mask);
    scrub.value = frame;
    scrub.setAttribute("aria-valuetext", (frame / HZ).toFixed(3) + " 秒");
    rail.style.setProperty("--pos", (frame * 100) / end() + "%");
    status(q, mask);
    if (dirty || Math.abs(lastChart - frame) >= 5 || frame === end()) {
      drawChart(q, frame);
      lastChart = frame;
    }
  }
  function paint(t) {
    raf = 0;
    if (!track || track.last < 0) return;
    const prev = frame;
    if (playing && target == null && lastTime) {
      const delta = (t - lastTime) / 1000;
      cursor += Math.min(0.75, delta) * Number(el("speed").value) * HZ;
    }
    lastTime = t;
    cursor = clamp(cursor, 0, Math.min(end(), track.last));
    frame = Math.round(cursor);
    if (frame >= end() && playing) run(false);
    if (dirty || frame !== prev) draw(track.frames);
    dirty = false;
    if (playing && target == null && frame < track.last && !raf) raf = requestAnimationFrame(paint);
  }
  function load(next, summary, options = {}) {
    interrupted = false;
    track = next;
    row = summary;
    frame = 0;
    lastChart = -1;
    el("toggle").disabled = false;
    el("detail").disabled = el("flag").disabled = !row;
    if (track.last < 0) {
      rail.style.setProperty("--pos", "0%");
      el("flag").dataset.kind = "idle";
      text("period", "等待数据");
      text("turns", "—");
      text("height", "—");
      text("clock", "00:00");
      text("flag", "计算中");
      text("contact", "等待落笔");
      el("chart").getContext("2d").clearRect(0, 0, el("chart").width, el("chart").height);
    }
    el("surface").classList.toggle("pending", track.last < 0);
    const failure = row?.floor != null;
    const offset = failure ? Math.max(0, row.floor - 195) : 0;
    el("speed").value = String(options.speed ?? (failure ? 0.25 : 1));
    seek(
      options.at ?? offset,
      options.play ?? !matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
    updateBuffer();
  }
  function refresh(record) {
    if (record) row = record;
    el("detail").disabled = el("flag").disabled = !row;
    el("surface").classList.toggle("pending", track.last < 0);
    updateBuffer();
  }
  function stopPartial() {
    interrupted = true;
    target = null;
    el("toggle").disabled = track.last < 1;
    text("flag", "已停止");
    updateBuffer();
    run(false);
  }
  function toggle() {
    if (el("toggle").disabled) return;
    if (!playing && frame >= end()) return seek(0, true);
    run(!playing);
  }
  function changeIcon(id, pressed) {
    el(id).setAttribute("aria-pressed", String(pressed));
    invalidate();
  }
  function keyboard(e) {
    if (el("modal").open || e.target.matches("input,select,textarea,[contenteditable]")) return;
    if (e.key === "Escape") {
      el("angles").hidden = true;
      if (el("viewport").classList.contains("wide")) expand();
    }
    if (e.key === " " && !e.target.closest("button")) {
      e.preventDefault();
      toggle();
    }
    if (!e.shiftKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      e.preventDefault();
      seek(frame + (e.key === "ArrowLeft" ? -1 : 1));
    }
  }
  function expand() {
    const box = el("viewport");
    const on = box.classList.toggle("wide");
    document.body.classList.toggle("maxed", on);
    el("expandView").innerHTML = icon(on ? "shrink" : "expand");
    el("expandView").title = on ? "退出全屏" : "全屏查看";
    el("expandView").setAttribute("aria-label", el("expandView").title);
    if (on) el("surface").focus({ preventScroll: true });
    else el("expandView").focus({ preventScroll: true });
    invalidate();
  }
  el("expandView").addEventListener("click", expand);
  el("toggle").addEventListener("click", toggle);
  el("restart").addEventListener("click", () => seek(0, true));
  el("prev").addEventListener("click", () => seek(frame - 1));
  el("nextStep").addEventListener("click", () => seek(frame + 1));
  document.addEventListener("keydown", keyboard);
  document.addEventListener("visibilitychange", () => {
    lastTime = 0;
  });
  scrub.addEventListener("input", () => seek(Number(scrub.value)));
  scrub.addEventListener("pointermove", (e) => {
    const rect = scrub.getBoundingClientRect(),
      frac = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    const peek = el("peek");
    peek.style.left = clamp(frac * 100, 4, 96) + "%";
    peek.hidden = false;
    peek.textContent = (Math.round(frac * end()) / HZ).toFixed(3) + " s";
  });
  {
    const listen = () => {
      el("peek").hidden = true;
    };
    scrub.addEventListener("pointerleave", listen);
    scrub.addEventListener("pointerup", listen);
  }
  el("chart").addEventListener("click", (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const frac = clamp((e.clientX - box.left - 22) / (box.width - 26), 0, 1);
    seek(frame - Math.min(600, frame) * (1 - frac));
  });
  for (const name of ["trace", "hull"])
    el(name).addEventListener("click", () => {
      flags[name] = !flags[name];
      changeIcon(name, flags[name]);
      hints();
    });
  function hints() {
    if (flags.hull) el("hint").textContent = "碰撞体视图 · 橙色表示手指与笔接触";
    else
      el("hint").innerHTML =
        icon("mouse") + "<span>拖动旋转</span><span>滚轮缩放</span><span>空格播放 / 暂停</span>";
  }
  const menu = el("angles");
  el("camera").addEventListener("click", () => {
    menu.hidden = !menu.hidden;
    for (const btn of menu.querySelectorAll("[data-view]"))
      btn.setAttribute("aria-pressed", String(btn.dataset.view === view.camera.preset));
  });
  menu.addEventListener("click", (e) => {
    const targetButton = e.target.closest("button[data-view]");
    if (targetButton) {
      view.camera.fit(targetButton.dataset.view);
      menu.hidden = true;
      invalidate();
    }
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest("#angles,#camera")) menu.hidden = true;
  });
  el("fit").addEventListener("click", () => {
    view.camera.fit();
    invalidate();
  });
  for (const name of ["in", "out"])
    el(name).addEventListener("click", () => {
      view.camera.zoom = clamp(view.camera.zoom * (name === "in" ? 1.2 : 1 / 1.2), 0.45, 3.5);
      invalidate();
    });
  return {
    load,
    refresh,
    stopPartial,
    seek,
    position,
    invalidate,
    playing: () => playing,
    pause: () => run(false),
    resume: () => run(true),
  };
}
