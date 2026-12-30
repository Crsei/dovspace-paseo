import { Vector3 } from "three";
import { geometry, kinematics, setupCamera, trail } from "./rig.mjs";
import { createGPU } from "./gpu.mjs";
import { createSoftware } from "./software.mjs";
import { STRIDE } from "./policy.mjs";

function underlay(canvas) {
  const ctx = canvas.getContext("2d");
  const shadow = document.createElement("canvas");
  shadow.width = shadow.height = 128;
  const g = shadow.getContext("2d");
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [d, alpha] of [
    [0, 1],
    [0.25, 0.84],
    [0.5, 0.42],
    [0.8, 0.085],
    [1, 0],
  ])
    grad.addColorStop(d, `rgba(34,51,68,${alpha})`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const temp = new Vector3();
  return ({ bones, view, q, step, trace, floor }) => {
    const { width: w, height: h } = canvas;
    const project = (x, y, z) => {
      const p = temp.set(x, y, z).applyMatrix4(view.matrix);
      return [(p.x + 1) * 0.5 * w, (1 - p.y) * 0.5 * h];
    };
    function soft(x, y, z, rx, ry, alpha) {
      const origin = project(x + 0.38 * z, y - 0.21 * z, 0);
      const v = project(x + 0.38 * z + rx, y - 0.21 * z, 0);
      const u = project(x + 0.38 * z, y - 0.21 * z + ry, 0);
      ctx.setTransform(
        (v[0] - origin[0]) / 64,
        (v[1] - origin[1]) / 64,
        (u[0] - origin[0]) / 64,
        (u[1] - origin[1]) / 64,
        ...origin,
      );
      ctx.globalAlpha = alpha;
      ctx.drawImage(shadow, -64, -64);
    }
    ctx.resetTransform();
    ctx.clearRect(0, 0, w, h);
    soft(-0.065, 0, 0.08, 0.17, 0.122, 0.085);
    soft(-0.042, 0, 0.06, 0.106, 0.083, 0.13);
    for (let bone = 2; bone < 24; bone++) {
      const i = bone * 16 + 12;
      soft(bones[i], bones[i + 1], bones[i + 2], 0.055, 0.047, 0.045);
    }
    const c = 24 * 16;
    for (let i = -10; i <= 10; i++) {
      const z = bones[c + 2] * i * 0.0115 + bones[c + 14];
      const spread = 0.012 + z * 0.25;
      soft(
        bones[c] * i * 0.0115 + bones[c + 12],
        bones[c + 1] * i * 0.0115 + bones[c + 13],
        z,
        spread,
        spread,
        Math.min(0.32, 0.002 / Math.max(0.012, z)),
      );
    }
    ctx.resetTransform();
    ctx.globalAlpha = 1;
    if (!trace) return;
    const strokes = trail(q, step, floor).map((pt) => project(...pt));
    ctx.lineCap = "round";
    const size = w / canvas.clientWidth;
    for (let i = 1; i < strokes.length; i++) {
      const f = 1 - i / strokes.length;
      ctx.strokeStyle = `rgba(238,82,26,${f * 0.74})`;
      ctx.lineWidth = (0.85 + f * 1.75) * size;
      ctx.beginPath();
      ctx.moveTo(...strokes[i - 1]);
      ctx.lineTo(...strokes[i]);
      ctx.stroke();
    }
  };
}

function orbit(surface, camera, redraw) {
  const fingers = new Map();
  const distance = () => {
    const [a, b] = fingers.values();
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const zoom = (z) => {
    camera.zoom = Math.min(3.5, Math.max(0.45, z));
    redraw();
  };
  surface.addEventListener("pointerdown", (e) => {
    surface.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    surface.classList.add("holding");
  });
  surface.addEventListener("pointermove", (e) => {
    const prev = fingers.get(e.pointerId);
    if (!prev) return;
    const prior = fingers.size === 2 ? distance() : 0;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (prior > 0) {
      zoom((camera.zoom * distance()) / prior);
      return;
    }
    camera.az = (camera.az - (e.clientX - prev.x) * 0.32) % 360;
    camera.el = Math.min(89.9, Math.max(3, camera.el + (e.clientY - prev.y) * 0.27));
    camera.preset = "free";
    redraw();
  });
  const release = (e) => {
    fingers.delete(e.pointerId);
    if (!fingers.size) surface.classList.remove("holding");
  };
  for (const type of ["lostpointercapture", "pointercancel", "pointerup"])
    surface.addEventListener(type, release);
  surface.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      zoom(camera.zoom * Math.exp(-0.0017 * e.deltaY));
    },
    { passive: false },
  );
  surface.addEventListener("dblclick", () => {
    camera.fit();
    redraw();
  });
  surface.addEventListener("keydown", (e) => {
    const arrows = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: 1, ArrowDown: -1 };
    if (e.key === "+" || e.key === "=") zoom(camera.zoom * 1.2);
    else if (e.key === "-") zoom(camera.zoom / 1.2);
    else if (e.key === "Home") camera.fit();
    else if (Object.hasOwn(arrows, e.key) && e.shiftKey) {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") camera.az += arrows[e.key] * 8;
      else camera.el = Math.max(3, Math.min(89, camera.el + arrows[e.key] * 6));
    } else return;
    e.preventDefault();
    redraw();
  });
}

export function viewer(surface, parts, bytes, invalidate) {
  const backdrop = surface.querySelector("#shadow");
  let stage = surface.querySelector("#stage");
  const rig = kinematics(parts.links);
  const small = geometry(parts, bytes, true);
  const display = geometry(parts, bytes, false);
  const ground = underlay(backdrop);
  const camera = setupCamera();
  let draw,
    backend,
    lightweight = false;
  const configure = () => {
    try {
      const gl = stage.getContext("webgl2", {
        antialias: false,
        alpha: true,
        preserveDrawingBuffer: true,
      });
      if (!gl) throw Error("WebGL 2 不可用");
      // Software implementations incur a large cost per shadow sample.
      // Supersample the visible mesh on hardware, and use the same geometry
      // with a single depth lookup on software WebGL implementations.
      const renderer = gl.getExtension("WEBGL_debug_renderer_info");
      lightweight = Boolean(
        renderer &&
        /SwiftShader|llvmpipe|software rasterizer/i.test(
          gl.getParameter(renderer.UNMASKED_RENDERER_WEBGL),
        ),
      );
      draw = createGPU(gl, display, small, lightweight);
      backend = "WebGL 2";
      stage.addEventListener("webglcontextlost", fallback, { once: true });
    } catch (err) {
      console.info("切换到软件视图", err.message);
      fallback();
    }
  };
  function fallback() {
    stage.replaceWith((stage = stage.cloneNode(false)));
    const regular = createSoftware(stage, display);
    const hull = createSoftware(stage, small);
    draw = (data) => {
      if (data.hull) hull(data);
      else regular(data);
    };
    backend = "CPU";
    surface.dataset.backend = backend;
    invalidate();
  }
  configure();
  surface.dataset.backend = backend;
  orbit(surface, camera, invalidate);
  new ResizeObserver(invalidate).observe(surface);
  return {
    camera,
    render(q, step, flags) {
      const w = surface.clientWidth,
        h = surface.clientHeight;
      if (!w || !h) return;
      const fast = lightweight || backend === "CPU";
      const dpr = Math.min(
        Math.max(window.devicePixelRatio || 1, fast ? 1 : 1.65),
        fast ? 1.5 : 2,
        Math.sqrt((fast ? 930000 : 3000000) / (w * h)),
      );
      for (const layer of [backdrop, stage]) {
        if (layer.width !== Math.round(w * dpr) || layer.height !== Math.round(h * dpr)) {
          layer.width = Math.round(w * dpr);
          layer.height = Math.round(h * dpr);
        }
      }
      const view = camera.project(w, h, q, step);
      const info = { ...flags, view, bones: rig(q, step), mask: q[step * STRIDE + 31], q, step };
      ground(info);
      draw(info);
    },
  };
}
