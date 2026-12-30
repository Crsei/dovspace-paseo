import { icon } from "./shell.mjs";
import { html as escapeText } from "./catalog.mjs";
import { captionStyles, captions, cutTools, bindCaptions } from "./r10-captions.mjs";
import { tracks, auditExport } from "./r10-track.mjs";
import { restore, readMedia, disconnect, movieAction } from "./r10-video.mjs";

const cases = ["完整工程 · 两种画幅", "只有首尾静帧", "横版图层混入竖版"];
const count = 96;
const fps = 24;
const rhythm = ["节奏待评", "保留现有节奏", "入场再慢一些", "增加字幕停留"];
const frames = Array.from({ length: count }, (_, i) => i);
const pad = (n) => String(n).padStart(2, "0");
const keyX = (f, peak) => 760 + (peak - 760) * Math.max(0, 1 - Math.abs(f - 48) / 12);
const ticks = Array.from({ length: 60 }, (_, i) => {
  const a = (i * Math.PI) / 30,
    l = i % 5 === 0 ? 268 : 293;
  return `M${Math.round(309 * Math.sin(a))} ${Math.round(-309 * Math.cos(a))}L${Math.round(l * Math.sin(a))} ${Math.round(-l * Math.cos(a))}`;
}).join("");
function projection(frame) {
  const u = frame / (count - 1);
  const ease = u * u * (3 - 2 * u);
  const yaw = 0.92 - 1.21 * ease;
  const width = Math.cos(yaw);
  const thickness = 128 * Math.sin(yaw);
  const pitch = Math.sin(Math.PI * 2 * u) * 0.15;
  const tilt = -12 + 17 * ease;
  const centery = Math.round(46 * Math.cos(Math.PI * 2 * u));
  return { u, ease, width, thickness, pitch, tilt, centery };
}

// A turned cylindrical timer. Project the rim and back at different depths.
function timer(frame) {
  const { u, ease, width, thickness, pitch, tilt, centery } = projection(frame);
  const metalOffset = Math.round(80 + ease * 120);
  return `<defs>
      <linearGradient id="r10-brass" gradientTransform="rotate(${metalOffset} .5 .5)">
        <stop stop-color="#7f3c1d"/><stop offset=".12" stop-color="#f6bd72"/><stop offset=".28" stop-color="#fff1b7"/><stop offset=".56" stop-color="#b9672c"/><stop offset=".77" stop-color="#ffd697"/><stop offset="1" stop-color="#804525"/>
      </linearGradient>
      <linearGradient id="r10-edge" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#9b532b"/><stop offset=".2" stop-color="#d89251"/><stop offset=".48" stop-color="#6b311b"/><stop offset=".74" stop-color="#e3a65a"/><stop offset="1" stop-color="#61351c"/></linearGradient>
      <radialGradient id="r10-dial" cx=".38" cy=".29" r=".8"><stop stop-color="#254d53"/><stop offset="1" stop-color="#0c1920"/></radialGradient>
      <linearGradient id="r10-glass" gradientTransform="rotate(${24 + u * 44} .5 .5)"><stop stop-color="#ffffff" stop-opacity=".18"/><stop offset=".56" stop-color="#fff" stop-opacity=".02"/><stop offset=".585" stop-color="#ffe1b2" stop-opacity=".15"/><stop offset=".8" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <radialGradient id="r10-shadow"><stop stop-color="#010619" stop-opacity=".95"/><stop offset="1" stop-color="#010619" stop-opacity="0"/></radialGradient>
    </defs>
    <ellipse cx="0" cy="438" rx="${490 * width}" ry="58" fill="url(#r10-shadow)" opacity="${0.78 + 0.18 * Math.cos(u * 2 * Math.PI)}"/>
    <g transform="translate(0 ${centery}) rotate(${tilt})">
      <ellipse cx="${-thickness}" cy="0" rx="${370 * width}" ry="370" fill="url(#r10-edge)"/>
      <rect x="${Math.min(0, -thickness)}" y="-370" width="${Math.abs(thickness)}" height="740" fill="url(#r10-edge)"/>
      <g transform="matrix(${width} ${pitch} 0 1 0 0)">
        <path d="M-54 -354V-414H54V-354Z" fill="url(#r10-edge)"/>
        <rect x="-70" y="-445" width="140" height="50" rx="12" fill="url(#r10-brass)"/>
        <path d="M-56 -421H56" stroke="#64371d" stroke-dasharray="4 7" stroke-width="35"/>
        <circle r="370" fill="url(#r10-brass)" stroke="#ffe0a1" stroke-width="3"/>
        <circle r="346" fill="#6a341e"/><circle r="337" fill="url(#r10-dial)" stroke="#f5c278" stroke-width="5"/>
        <g fill="none" stroke="#e7cd9b">
         <path d="${ticks}" stroke-width="5"/><circle r="238" opacity=".6" stroke-width="2"/>
         <circle r="197" stroke-dasharray="3 13" stroke-width="5"/>
         <circle r="250" pathLength="100" transform="rotate(-90)" stroke="#f89557" stroke-width="12" stroke-dasharray="${(u * 100).toFixed(1)} 100"/>
        </g>
        <g text-anchor="middle" fill="#f9dfb0" font-family="sans-serif"><text y="-93" font-size="36" letter-spacing="7">AURA</text><text y="124" font-size="42" letter-spacing="4">${pad(Math.floor(frame / fps))} · ${pad(frame % fps)}</text></g>
        <path d="M-11 56L0 -302L11 56Z" fill="#ff9149" transform="rotate(${360 * u})"/>
        <circle r="28" fill="url(#r10-brass)"/><circle r="9" fill="#523423"/>
        <circle r="335" fill="url(#r10-glass)"/>
      </g>
    </g>`;
}

const layers = {
  caption: ["字幕", "M4 4h16v4M12 4v16M8 20h8"],
  timer: ["计时器", "M5 14a7 7 0 1 1 14 0a7 7 0 0 1-14 0M12 14V9M9 3h6M12 3v4M17 8l2-2"],
  title: ["片名", "M5 19L12 5l7 14M8 14h8"],
  orbit: ["轨道线", "M4 18C-.5 9 13 3 20 6S11 23 4 18ZM4 6C11 3 24 8 20 18S-.5 15 4 6Z"],
  studio: ["背景", "M3 4h18v16H3ZM3 15l5-5 5 5 3-3 5 5"],
};
function layout() {
  return {
    caption: { y: 1478, text: "计时" },
    timer: { x: 540, y: 883, scale: 100 },
    title: { x: 540, y: 252, scale: 100, text: "AURA" },
    orbit: { x: 540, y: 900, scale: 100 },
    studio: { opacity: 100 },
  };
}
const originalLayout = JSON.stringify(layout());
const changed = (s) => JSON.stringify(s.layout) !== originalLayout;
function caption(x, y, text) {
  return `<g transform="translate(${x} ${y})">
    <rect width="200" height="76" rx="8" fill="#ffe6b3"/>
    <text x="100" y="55" font-size="50" font-weight="650" text-anchor="middle" fill="#382117" letter-spacing="5" ${text.length > 3 ? 'textLength="170" lengthAdjust="spacingAndGlyphs"' : ""}>${escapeText(text)}</text>
  </g>`;
}
function artwork(s, wide, box, guides, clean = false) {
  const { frame } = s;
  const w = wide ? 1920 : 1080,
    h = wide ? 1080 : 1920;
  const scene = wide ? layout() : s.layout;
  const x = wide ? 1410 : box.left,
    y = wide ? 727 : scene.caption.y;
  const bound = wide ? 1840 : 1000;
  const float = frame / 95;
  const editable = !wide && !s.caseIndex && !clean;
  function object(key, content, transform = "", bounds) {
    if (scene[key].hidden) return "";
    const active = editable && !s.playing && s.layer === key && bounds;
    const handles = active
      ? `<rect x="${bounds[0]}" y="${bounds[1]}" width="${bounds[2]}" height="${bounds[3]}" fill="none" stroke="#b1f9ff" stroke-width="1" stroke-dasharray="5 3" vector-effect="non-scaling-stroke" pointer-events="none"/>`
      : "";
    return `<g ${editable ? `data-object="${key}"` : ""} ${transform ? `transform="${transform}"` : ""}>${content}${handles}</g>`;
  }
  const offset = (a) => `translate(${a.x} ${a.y}) scale(${a.scale / 100})`;
  const dial = wide ? "translate(537 524) scale(.92)" : offset(scene.timer) + " scale(1.04)";
  const name = wide ? "translate(1420 417)" : offset(scene.title);
  const orbit = wide ? "translate(557 457)" : offset(scene.orbit);
  return `<svg class="plot" xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="原创计时器短片 · ${wide ? "横" : "竖"}版 F${frame}">
    <defs>
      <radialGradient id="r10-studio" cx="${0.16 + float * 0.48}" cy=".39" r=".8"><stop stop-color="#466762"/><stop offset=".53" stop-color="#123338"/><stop offset="1" stop-color="#07181f"/></radialGradient>
      <linearGradient id="r10-base" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#324a4c"/><stop offset="1" stop-color="#0c1e29"/></linearGradient>
    </defs>
    <clipPath id="r10-crop"><rect width="${w}" height="${h}"/></clipPath>
    <g clip-path="url(#r10-crop)">
    <g opacity="${scene.studio.opacity / 100}">${object(
      "studio",
      `<rect width="${w}" height="${h}" fill="url(#r10-studio)"/>
    <path d="M0 ${h * 0.69}H${w}V${h}H0Z" fill="url(#r10-base)"/>
    <text x="${wide ? 1410 : 540}" y="${h - 83}" text-anchor="middle" font-size="32" letter-spacing="5" fill="#b6c8bc">STUDY  04    /    24 FPS</text>`,
    )}</g>
    ${object(
      "orbit",
      `<g fill="none" stroke="#e5c691" stroke-width="2" opacity=".38" transform="rotate(${-22 + float * 10})">
       <ellipse rx="1360" ry="328"/><ellipse rx="870" ry="540"/>
    </g>`,
      orbit,
    )}
    ${object("timer", timer(frame), dial, [-460, -475, 920, 920])}
    ${object(
      "title",
      `<g text-anchor="middle" fill="#ffe3b4" font-family="serif">
      <text font-size="140" letter-spacing="19" textLength="510" lengthAdjust="spacingAndGlyphs">${escapeText(scene.title.text)}</text>
      <text y="95" font-size="42" letter-spacing="17">刻 度 之 间</text>
    </g>`,
      name,
      [-280, -135, 560, 260],
    )}
    ${object("caption", caption(x, y, scene.caption.text), "", [x - 10, y - 10, 220, 96])}
    ${
      guides
        ? `<g pointer-events="none"><path d="M${bound} 0V${h}" stroke="#9ef5ef" stroke-width="6" stroke-dasharray="22 17"/>
        ${scene.caption.hidden ? "" : `<rect x="${x}" y="${y}" width="200" height="76" rx="8" fill="none" stroke="${x + 200 > bound ? "#ff674b" : "#8de3d7"}" stroke-width="8"/>`}</g>`
        : ""
    }
    </g>
  </svg>`;
}
function measure(f, peak) {
  const left = keyX(f, peak);
  return { f, left, right: left + 200, over: Math.max(0, left - 800) };
}
function extent(series) {
  const hits = series.filter((v) => v.over > 0);
  return hits.length ? `F${hits[0].f}–F${hits.at(-1).f} · ${hits.length} 帧越界` : "96 帧无越界";
}
function inset(box, text) {
  return `<svg class="plot" viewBox="700 0 400 116" role="img" aria-label="字幕边界局部放大，虚线位于 1000 像素">
    <rect x="700" width="400" height="116" fill="#17303a"/>
    <path d="M700 101H1100" stroke="#84adaa" stroke-width="10" stroke-dasharray="1 9"/>
    ${caption(box.left, 10, text)}
    <rect x="1000" y="10" width="${box.over}" height="76" fill="#ff593d" opacity=".96"/>
    <path d="M1000 0V116" stroke="#57dec9" stroke-width="4" stroke-dasharray="8 6"/>
  </svg>`;
}
function nextAction(incomplete, hits) {
  if (incomplete) return "请补齐竖版同一工程的 96 帧或完整关键帧轨道。";
  if (hits.length) return "竖版左界需控制在 800 px 内，修改后单独复核运动节奏。";
  return "本次几何检查合格，请另行审阅构图和运动节奏。";
}

function scrub(s, key, value) {
  const n = Number(value);
  if (key === "ratio") s.wide = value === "wide";
  if (key === "step") s.frame = Math.max(0, Math.min(95, s.frame + (value === "prev" ? -1 : 1)));
  if (key === "jump") {
    s.frame = frames.find((f) => measure(f, s.peak).over > 0) ?? 48;
    s.wide = false;
  }
  if (!Number.isInteger(n)) return;
  if (key === "rhythm" && rhythm[n]) s.note = n;
  if (key === "frame" && n >= 0 && n < count) s.frame = n;
  if (key === "peak" && n >= 760 && n <= 850) {
    s.wide = false;
    s.peak = n;
    s.frame = 48;
  }
}

function sameVersion(s, m) {
  return m.wide || (m.peak === s.peak && JSON.stringify(m.layout) === JSON.stringify(s.layout));
}
function markKey(s) {
  const existing = Object.entries(s.marks).find(
    ([, m]) => m.wide === s.wide && m.frame === s.frame && sameVersion(s, m),
  );
  if (existing) return existing[0];
  const name = (s.wide ? "横" : "竖") + "版 F" + s.frame + (s.wide ? "" : " · F48=" + s.peak);
  let key = name;
  for (let i = 2; s.marks[key]; i++) key = name + " · " + i;
  return key;
}
function positions(s) {
  const current = s.layout[s.layer];
  return { x: s.layer === "caption" ? s.peak : current.x, y: current.y };
}
function chooseLayer(s, key, value) {
  if (!Object.hasOwn(layers, value)) return;
  s.wide = false;
  if (key === "layer") s.layer = value;
  else {
    const item = s.layout[value];
    if (item.hidden) delete item.hidden;
    else item.hidden = true;
  }
}
function editLayer(s, key, value) {
  const valid = (a, b) => value !== "" && Number.isFinite(+value) && +value >= a && +value <= b;
  if (key === "format" && ["srt", "svg"].includes(value)) s.format = value;
  if (key === "layer" || key === "eye") return chooseLayer(s, key, value);
  const target = s.layout[s.layer];
  const sub = s.layer === "caption";
  if (key === "resetLayer") {
    if (sub) s.peak = 820;
    s.layout[s.layer] = layout()[s.layer];
  }
  if (key === "text" && target.text != null) {
    const input = value.replace(/\p{Cc}/gu, "").trim();
    if (input)
      target.text = Array.from(input)
        .slice(0, sub ? 5 : 12)
        .join("");
  }
  if (key === "scale" && target.scale && valid(20, 180)) target.scale = Math.round(+value);
  if (key === "opacity" && s.layer === "studio" && valid(0, 100))
    target.opacity = Math.round(+value);
  moveLayer(s, key, value);
}
function moveLayer(s, key, value) {
  const target = s.layout[s.layer];
  const sub = s.layer === "caption";
  if (target.y == null || !["x", "y", "move-layer"].includes(key)) return;
  const { x, y } = positions(s);
  const [nx, ny] =
    key === "move-layer" ? value.split(",") : [key === "x" ? value : x, key === "y" ? value : y];
  if (nx === "" || ny === "" || !Number.isFinite(+nx) || !Number.isFinite(+ny)) return;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, Math.round(v)));
  target.y = clamp(ny, 0, sub ? 1844 : 1920);
  if (sub) {
    s.peak = clamp(nx, 760, 850);
    if (key !== "y") s.frame = 48;
  } else target.x = clamp(nx, 0, 1080);
}
const canvases = new WeakMap();
function dragLayers(root, s, send) {
  const canvas = root.querySelector(".r10-canvas");
  if (!canvas || s.caseIndex) return;
  const current = canvases.get(canvas);
  if (current) {
    current.state = s;
    return;
  }
  const model = { state: s };
  canvases.set(canvas, model);
  canvas.addEventListener("keydown", (event) => {
    const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
      event.key
    ];
    const state = model.state;
    if (!delta || state.wide || state.layer === "studio" || state.layout[state.layer].hidden)
      return;
    event.preventDefault();
    const { x, y } = positions(state);
    const step = event.shiftKey ? 10 : 1;
    send("move-layer", [x + step * delta[0], y + step * delta[1]]);
  });
  canvas.addEventListener("pointerdown", (event) => {
    const layer = event.target.closest("[data-object]")?.dataset.object;
    if (!layer || event.button !== 0 || !event.isPrimary) return;
    send("layer", layer);
    canvas.focus({ preventScroll: true });
    if (layer === "studio") return;
    const start = positions(model.state);
    const matrix = canvas.querySelector("svg").getScreenCTM().inverse();
    const at = (e) => new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix);
    const origin = at(event);
    canvas.setPointerCapture(event.pointerId);
    function move(next) {
      if (next.pointerId !== event.pointerId || model.state.layer !== layer) return;
      const pt = at(next);
      send("move-layer", [start.x + pt.x - origin.x, start.y + pt.y - origin.y]);
    }
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener(
      "lostpointercapture",
      () => canvas.removeEventListener("pointermove", move),
      { once: true },
    );
  });
}
function timecode(f) {
  return `00:00:${pad(Math.floor(f / fps))}:${pad(f % fps)}`;
}
function preview(s, box, summary, hits, original) {
  const incomplete = s.caseIndex !== 0;
  const paired = !incomplete && !s.wide && s.pair;
  const playLabel = s.frame === 95 ? "重播" : "播放";
  return `<div class="r10-layout">
    <div class="r10-player">
      <div class="r10-bar">
        ${
          incomplete
            ? `<b class="warn">${summary}</b>`
            : `<div class="wb-segment" role="group" aria-label="查看画幅">
            <button data-act="ratio" data-val="tall" aria-pressed="${!s.wide}">竖版 9:16</button>
            <button data-act="ratio" data-val="wide" aria-pressed="${s.wide}">横版 16:9</button>
          </div>`
        }
        ${!incomplete && !s.wide ? `<button data-act="pair" aria-pressed="${s.pair}">并排对照</button>` : ""}
        <button data-act="guide" aria-pressed="${s.guides}">安全线</button>
      </div>
      <div class="r10-stage${paired ? " paired" : ""}">
        <div class="r10-canvas" ${!s.wide && !incomplete ? 'tabindex="0" role="group" aria-label="选择图层并拖动，方向键微调"' : ""}>${artwork(s, s.wide, box, s.guides)}</div>
        ${paired ? `<div class="r10-reference">${artwork(s, true, box, s.guides).replaceAll("r10-", "r10-ref-")}<span>横版参考 H1</span></div>` : ""}
      </div>
      <div class="r10-bar wb-player">
        ${
          incomplete
            ? "参考静帧"
            : `<button data-act="step" data-val="prev" ${s.frame === 0 ? "disabled" : ""}>${icon("prevFrame")}上帧</button>
        <button data-act="play" aria-pressed="${s.playing}">${icon(s.playing ? "pause" : "play")}${s.playing ? "暂停" : playLabel}</button>
        <button data-act="step" data-val="next" ${s.frame === 95 ? "disabled" : ""}>${icon("nextFrame")}下帧</button>`
        }
        <code>F${s.frame}　${timecode(s.frame)}</code>
      </div>
    </div>
    ${incomplete ? "" : `<div class="r10-transport">${timeline(s, hits, original, summary)}</div>`}
  </div>`;
}
function tree(s) {
  const eye = (hidden) =>
    `<svg viewBox="0 0 24 24" class="wb-icon" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>${hidden ? '<path d="M3 3l18 18"/>' : ""}</svg>`;
  const markers = Object.entries(s.marks).sort(([, a], [, b]) => a.frame - b.frame);
  if (s.caseIndex)
    return `<div class="ed-group"><h3>参考静帧</h3>${[0, 95].map((f) => `<button class="ed-row" data-act="frame" data-val="${f}" aria-pressed="${s.frame === f}">${icon("file")} F${f}<small>${timecode(f)}</small></button>`).join("")}</div>`;
  return `<div class="ed-group"><div class="r10-bar"><h3>竖版图层</h3><span class="sub">5 层</span></div>
    <div>${Object.entries(layers)
      .map(([key, [name, d]]) => {
        const hidden = s.layout[key].hidden;
        return `<div class="r10-layer">
        <button class="ed-row" data-act="layer" data-val="${key}" aria-pressed="${s.layer === key && !s.wide}">
          <svg class="wb-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${d}"/></svg>${name}
        </button>
        <button data-act="eye" data-val="${key}" aria-pressed="${!hidden}" aria-label="${hidden ? "显示" : "隐藏"}${name}">${eye(hidden)}</button></div>`;
      })
      .join("")}</div>
    <span class="sub">${s.wide ? "选择图层返回竖版" : "在画面中拖动或用方向键微调"}</span>
  </div>
  <div class="ed-group"><h3>字幕关键帧</h3>${[36, 48, 60].map((f) => `<button class="ed-row" data-act="keyframe" data-val="${f}" aria-pressed="${!s.wide && s.frame === f && s.layer === "caption"}">◇ F${f}<small>X ${f === 48 ? s.peak : 760} px</small></button>`).join("")}</div>
  <div class="ed-group">
    <h3>审片标记</h3>
    <select aria-label="跳到已标记帧" data-act="seek" ${markers.length ? "" : "disabled"}>
      <option value="">定位标记 ${markers.length}</option>
      ${markers.map(([key, m]) => `<option value="${escapeText(key)}">${escapeText(key)} · ${rhythm[m.note]}</option>`).join("")}
    </select>
  </div>
  <div class="ed-group"><h3>导出格式</h3>
    <select data-act="format" aria-label="导出格式"><option value="srt">审片轨 · SRT</option><option value="svg" ${s.format === "svg" ? "selected" : ""}>当前帧 · SVG</option></select>
  </div>`;
}
function properties(s) {
  const data = s.layout[s.layer];
  const sub = s.layer === "caption";
  const { x, y } = positions(s);
  const axis = (key, n, lo, hi) =>
    `<label>${key.toUpperCase()} <input type="number" data-act="${key}" min="${lo}" max="${hi}" value="${n}"></label>`;
  return `<div class="ed-group r10-props">
     <div class="r10-bar"><h3>${layers[s.layer][0]}${data.hidden ? " · 已隐藏" : ""}</h3><button data-act="resetLayer">还原图层</button></div>
     ${data.text == null ? "" : `<input aria-label="${sub ? "字幕内容" : "片名文字"}" data-act="text" type="text" value="${escapeText(data.text)}" maxlength="${sub ? 5 : 12}">`}
     ${
       s.layer === "studio"
         ? `<label class="r10-bar">背景不透明度 <code>${data.opacity}%</code></label><input type="range" aria-label="背景不透明度" min="0" max="100" data-act="opacity" value="${data.opacity}">`
         : `<div class="sub">${sub ? "F48 左界 X · 全片上沿 Y" : "中心位置"} / px</div>
     <div class="ed-line">${axis("x", x, sub ? 760 : 0, sub ? 850 : 1080)}${axis("y", y, 0, sub ? 1844 : 1920)}</div>
     ${
       sub
         ? `<input type="range" id="r10-peak" aria-label="竖版 F48 左界" data-act="peak" min="760" max="850" value="${s.peak}">
       <div class="wb-segment"><button data-act="peak" data-val="820" aria-pressed="${s.peak === 820}">原版 820</button><button data-act="peak" data-val="800" aria-pressed="${s.peak === 800}">试改 800</button></div>`
         : `<label class="r10-bar">缩放 <code>${data.scale}%</code></label><input type="range" aria-label="图层缩放" data-act="scale" min="20" max="180" value="${data.scale}">`
     }`
     }
   </div>`;
}
function inspector(s, box, version) {
  const incomplete = s.caseIndex !== 0;
  const inside = box.right === 1000 ? "恰好压线" : "未越界";
  const label = markKey(s);
  return `<div class="r10-right">
    ${incomplete || s.wide ? "" : properties(s)}
    <div class="ed-group"><div class="r10-bar"><h3>${s.wide ? "横版 H1" : version}</h3><span class="sub">${s.wide ? "1920 × 1080" : "1080 × 1920"}</span></div>
    ${
      s.wide
        ? '<p class="r10-bounds">横版原图层 · 仅作参考</p><span>左 1410 · 右 1610 px</span><span>安全线 1840 px</span>'
        : `<b>字幕「${escapeText(s.layout.caption.text)}」 · 右限 1000 px</b>
        <div class="r10-inset">${inset(box, s.layout.caption.text)}</div>
        <span class="sub r10-bounds">左 ${+box.left.toFixed(2)} · 右 ${+box.right.toFixed(2)} px</span>
        <b class="${box.over ? "bad" : ""}">${box.over ? "超出 " + +box.over.toFixed(2) + " px" : inside}</b>
        ${s.layout.caption.hidden ? '<span class="sub">字幕已隐藏，仍核对原轨道。</span>' : ""}`
    }
    </div>
    ${
      incomplete
        ? ""
        : `<div class="ed-group"><h3>审片意见</h3>
       <select data-act="rhythm" aria-label="审片意见">${rhythm.map((r, i) => `<option value="${i}" ${s.note === i ? "selected" : ""}>${r}</option>`).join("")}</select>
       <button data-act="mark" aria-pressed="${!!s.marks[label]}">${s.marks[label] ? "取消标记" : "标记 F" + s.frame}</button>
    </div>`
    }
  </div>`;
}
function timeline(s, hits, original, summary) {
  const pct = (f) => (100 * f) / 95;
  const y = 93 - (s.peak - 760);
  return `<div class="r10-bar r10-head">
      <button data-act="jump" class="primary">${hits.length ? "首个越界帧" : "核对 F48"}</button>
      <b>竖版 · ${summary}</b>
      <span class="sub">原批注 · ${original}，F48 超出 20 px</span>
    </div>
    <div class="r10-track">
      <div class="r10-rail">
        <div class="r10-bar sub">${[0, 24, 48, 72, 95].map((f) => `<span>F${f}</span>`).join("")}</div>
        <svg viewBox="0 0 95 100" aria-hidden="true" preserveAspectRatio="none">
          <path d="M0 53H95" stroke="var(--muted)" stroke-dasharray="3 4" vector-effect="non-scaling-stroke"/>
          <path d="M0 93H36L48 ${y} 60 93H95" fill="none" stroke="var(--ink)" stroke-width="2" vector-effect="non-scaling-stroke"/>
        </svg>
        ${hits.length ? `<i class="r10-hits" style="left:${pct(hits[0].f - 0.5)}%;width:${pct(hits.length)}%"></i>` : ""}
        ${Object.values(s.marks)
          .map((m) => `<i class="r10-flag" style="left:${pct(m.frame)}%"></i>`)
          .join("")}
        <i class="r10-playhead" style="left:${pct(s.frame)}%"></i>
      </div>
      <input type="range" aria-label="时间轴" aria-valuetext="F${s.frame}" data-act="frame" min="0" max="95" value="${s.frame}">
    </div>`;
}

// One review track, grouped over consecutive frames. SRT cue ends are exclusive.
function subtitles(s) {
  const stamp = (f) => `00:00:${(f / fps).toFixed(3).padStart(6, "0").replace(".", ",")}`;
  const cues = [];
  const notes = Object.entries(s.marks).filter(([, m]) => sameVersion(s, m));
  for (const f of frames) {
    const text = [];
    if (s.caseIndex) {
      if (f === 0 || f === 95)
        text.push(s.caseIndex === 1 ? "缺帧 · 仅有 F0 和 F95" : "画幅不一致 · 竖版待核验");
    } else {
      if (measure(f, s.peak).over)
        text.push(`竖版「${s.layout.caption.text}」越界，峰值超出 ${s.peak - 800} px`);
      else if (s.peak <= 800 && f === 48) text.push(`竖版 F48 左界 ${s.peak} px，96 帧无越界`);
      for (const [key, m] of notes) if (m.frame === f) text.push(key + " · " + rhythm[m.note]);
    }
    const line = text.join("\n");
    if (!line) continue;
    const previous = cues.at(-1);
    if (previous?.line === line && previous.end === f) previous.end++;
    else cues.push({ start: f, end: f + 1, line });
  }
  return {
    name: "aura-review.srt",
    text: cues
      .map(({ start, end, line }, i) => `${i + 1}\n${stamp(start)} --> ${stamp(end)}\n${line}\n`)
      .join("\n"),
    help: "在 Premiere 中导入此 SRT，拖到 24 fps 序列起点。审片轨包含当前竖版越界区间及该版和横版的手动标记。其他试改的标记保留在交接单。",
  };
}
export default {
  title: "动效与字幕审片",
  question: "横转竖后，「计时」字幕从哪一帧开始越界？",
  source: "原创短片 / 本地素材",
  instruction:
    "打开「字幕剪辑」修复重叠和越过片尾的字幕，或导入自己的字幕轨。在「图层动效」中将竖版 F48 左界改为 800 px，再检查安全区。",
  material:
    "点击「字幕剪辑」试用示例，或导入 UTF-8 纯文本 SRT 或 WebVTT（1 MiB 以内，最多 5,000 段）。可关联自己有权使用的本机 MP4、MOV 或 WebM，具体取决于浏览器解码支持。时间按毫秒记录，帧率手动设置。导出文本轨与时序报告，视频保留在本机，重开后需重新关联。「图层动效」用于核对合成版本、字幕边界和安全区。",
  cases,
  interval: 1000 / fps,
  setup(body, s, send) {
    if (s.editing) bindCaptions(body, s, send);
    else dragLayers(body, s, send);
  },
  readFiles: readMedia,
  materialName: (s) => (s.editing ? s.track.name : cases[s.caseIndex]),
  resume: restore,
  leave: disconnect,
  outputs: (s) => (s.editing ? [tracks(s.track, "vtt"), auditExport(s.track)] : []),
  export(s) {
    if (s.editing) return tracks(s.track);
    if (s.format !== "svg" || s.caseIndex) return subtitles(s);
    return {
      name: `aura-${s.wide ? "wide" : "tall"}-f${s.frame}.svg`,
      text: artwork(s, s.wide, measure(s.frame, s.peak), false, true),
      help: "矢量画面保留当前图层位置和显隐，已去除编辑框与安全线。可用浏览器或矢量软件打开。",
    };
  },
  dirty: (s) => Object.keys(s.marks).length > 0 || changed(s) || s.peak !== 820 || !!s.track?.dirty,
  init(caseIndex = 0) {
    return {
      caseIndex,
      frame: caseIndex ? 0 : 48,
      playing: false,
      wide: caseIndex === 2,
      guides: true,
      peak: 820,
      note: 0,
      pair: false,
      layer: "caption",
      layout: layout(),
      format: "srt",
      marks: {},
    };
  },
  act(s, key, value) {
    if (s.editing || key.startsWith("cut-")) return movieAction(s, key, value);
    if (key === "guide") {
      s.guides = !s.guides;
      s.playing = false;
      return;
    }
    if (s.caseIndex !== 0) {
      if (key === "frame" && [0, 95].includes(+value)) s.frame = +value;
      return;
    }
    if (key === "tick") {
      if (s.playing)
        s.frame = Math.min(
          95,
          Math.max(s.frame + 1, Math.floor(((performance.now() - s.started) * fps) / 1000)),
        );
      if (s.frame === 95) s.playing = false;
      return;
    }
    if (key === "play") {
      if (s.frame === 95) s.frame = 0;
      s.playing = !s.playing;
      s.started = performance.now() - (s.frame * 1000) / fps;
      return;
    }
    s.playing = false;
    if (key === "pair") s.pair = !s.pair;
    editLayer(s, key, value);
    if (key === "keyframe" && [36, 48, 60].includes(+value)) {
      s.frame = +value;
      s.layer = "caption";
      s.wide = false;
    }
    if (key === "mark") {
      const name = markKey(s);
      if (s.marks[name]) delete s.marks[name];
      else
        s.marks[name] = {
          frame: s.frame,
          wide: s.wide,
          note: s.note,
          ...(s.wide ? {} : { peak: s.peak, layout: structuredClone(s.layout) }),
        };
    }
    if (key === "seek" && Object.hasOwn(s.marks, value))
      Object.assign(s, structuredClone(s.marks[value]));
    scrub(s, key, value);
  },
  view(s) {
    if (s.editing) return captions(s, (frame) => artwork({ ...s, frame }, true, null, false, true));
    const incomplete = s.caseIndex !== 0;
    const mismatch = s.caseIndex === 2;
    const samples = (incomplete ? [0, 95] : frames).map((f) => measure(f, s.peak));
    const box = samples.find((item) => item.f === s.frame);
    const hits = samples.filter((item) => item.over > 0);
    const original = "F45–F51 · 7 帧越界";
    const missing =
      s.caseIndex === 1
        ? "只提供 F0 和 F95，中间 94 帧未核验"
        : "同名图层来自横版，画幅不一致，不能用于竖版";
    const summary = incomplete ? missing : extent(samples);
    const version = s.peak === 820 && !changed(s) ? "竖版 V1" : "竖版试改";
    const html = cutTools() + preview(s, box, summary, hits, original);
    const advice = nextAction(incomplete, hits);
    const tone = hits.length ? "bad" : "ok";
    const note = mismatch
      ? "H1 的画幅与目标不符，不能把横版记录映射到竖版。"
      : "仅提供两个静帧，不推测中间帧。";
    const evidence = `<p>《刻度之间》· 4 秒无声的原创矢量计时器 · 字幕图层「${escapeText(s.layout.caption.text)}」。按零起点编号。每帧 1/24 秒。</p>
    <p>${incomplete ? note : `竖版字幕宽度 200 px。F36、F48、F60 的左边界分别为 760、${s.peak}、760 px，两段线性插值，其余保持 760 px。仅当右边界大于 1000 px 才算越界。表内读数保留两位小数，实际按未舍入值核对。`}</p>
    <p>${summary}。${advice}</p>
    ${mismatch ? "" : `<table><thead><tr><th>帧号</th><th>左界 px</th><th>右界 px</th><th>超出 px</th></tr></thead><tbody>${samples.map((v) => `<tr class="${v.over ? "bad" : ""}"><td>F${v.f}</td><td>${+v.left.toFixed(2)}</td><td>${+v.right.toFixed(2)}</td><td>${+v.over.toFixed(2)}</td></tr>`).join("")}</tbody></table>`}`;
    const handoff = `《刻度之间》/ 图层「${s.layout.caption.text}」· 24 fps / ${incomplete ? "待核对" : version}\n目标 1080 × 1920 px。${summary}。\n${incomplete ? "" : `原批注　${original}，F48 超出 20 px。\n试算　F48 左界 ${s.peak} px，峰值超出 ${Math.max(0, s.peak - 800)} px。横版 H1 保持原值。\n`}${
      changed(s)
        ? Object.entries(s.layout)
            .map(
              ([k, a]) =>
                `${layers[k][0]} ${a.hidden ? "隐藏" : "显示"} · ${k === "studio" ? a.opacity + "%" : `X ${a.x ?? s.peak} Y ${a.y}${a.scale ? " 缩放 " + a.scale + "%" : ""}${a.text ? "「" + a.text + "」" : ""}`}`,
            )
            .join("\n") + "\n"
        : ""
    }参考画面　${s.wide ? "横版 H1" : "竖版"} F${s.frame}。\n${advice}\n审片意见　${rhythm[s.note]}。${Object.entries(
      s.marks,
    )
      .map(([label, m]) => `\n标记　${label} · ${rhythm[m.note]}`)
      .join("")}`;
    return {
      html,
      left: tree(s),
      right: inspector(s, box, version),
      verdict: incomplete
        ? summary
        : `${version} · ${summary}，F48 峰值超出 ${Math.max(0, s.peak - 800)} px`,
      tone: incomplete ? "warn" : tone,
      facts: [
        ["竖版 F48 左界", incomplete ? "未核验" : s.peak + " px"],
        ["越界帧数", incomplete ? "未知" : hits.length + " 帧"],
        ["峰值超出", incomplete ? "未知" : Math.max(0, s.peak - 800) + " px"],
      ],
      handoff,
      evidence,
    };
  },
};

export const styles = () =>
  captionStyles +
  `
 .r10 .r10-layout{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;font-size:13px}
 .r10 .r10-transport{grid-column:1/-1;grid-row:2}
 .r10 .r10-player{display:grid;grid-template-rows:auto 1fr auto;gap:8px}
 .r10-bar{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;font-size:13px}
 .r10-bar code{font-size:12px}
 .r10 .r10-player .r10-bar>:first-child{margin-right:auto}
 .r10 .r10-player .wb-player>:first-child{margin-right:0}
 .r10 .wb-player code,.r10 .r10-head span{margin-left:auto}
 .r10 .r10-stage{display:grid;gap:12px;position:relative;min-height:clamp(245px,100dvh - 368px,844px);background:#222326;border-radius:5px;overflow:hidden;padding:14px}
 .r10 .paired{grid-template-columns:1fr 2fr}
 .r10 .r10-stage>div{position:relative}
 .r10 .r10-stage svg{position:absolute;height:100%;width:100%}
 .r10 .r10-reference span{position:absolute;bottom:0;left:0;color:#eee;background:#222326cc;font-size:12px;padding:2px 5px}

 .r10-layer{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:3px;margin-block:1px}
 .r10-layer button[data-act="eye"]{width:32px;display:grid;place-items:center;border:none;padding:0;background:transparent;color:var(--ink)}
 .r10-layer button[data-act="eye"]:hover{background:var(--tint)}
 .r10-layer button[data-act="eye"][aria-pressed=false]{color:var(--muted)}
 .r10-layer:has([aria-pressed=false][data-act=eye]) .ed-row{color:var(--muted)}
 .r10 .r10-stage{user-select:none}
 .r10-canvas[tabindex]{touch-action:none}
 .r10-canvas [data-object]{cursor:move}
 .r10-canvas [data-object="studio"]{cursor:pointer}
 .r10-canvas:focus-visible{outline:2px solid #fff;outline-offset:5px}
 .r10-props .ed-line label{display:flex;gap:5px;align-items:center;flex:1}
 .r10-props .ed-line input{width:100%}
 .r10-props button[data-act=resetLayer]{padding-inline:6px;font-size:12px}
 .r10-props .wb-segment button{flex:1;padding-inline:3px}
 .r10-inset{border-radius:4px;overflow:hidden}
 .r10-right select{max-width:100%;text-overflow:ellipsis}
 .r10 .r10-head{margin:0 0 8px;justify-content:start;gap:10px}
 .r10 .r10-track{position:relative;background:var(--soft);height:78px;border-radius:5px}
 .r10 .r10-track:focus-within{outline:2px solid var(--ink);outline-offset:1px}
 .r10 .r10-rail{position:absolute;inset:3px 9px 6px;background:repeating-linear-gradient(90deg,var(--line) 0 1px,transparent 1px 2.1053%) left bottom/100% 65% no-repeat}
 .r10 .r10-track input{position:absolute;inset:0;opacity:0;width:100%;height:100%}
 .r10 .r10-track svg,.r10 .r10-track i{position:absolute;bottom:0;height:65%;width:100%}
 .r10 .r10-track .r10-hits{background:color-mix(in srgb,var(--bad) 16%,transparent);border-top:2px solid var(--bad)}
 .r10 .r10-track .r10-flag{top:20px;height:8px;width:8px;background:var(--ink);transform:translateX(-4px) rotate(45deg)}
 .r10 .r10-track .r10-playhead{height:65%;background:var(--blue);width:2px}
 .r10 .r10-playhead:before{content:"";position:absolute;left:-4px;width:10px;height:9px;background:inherit;clip-path:polygon(0 0,100% 0,100% 55%,50% 100%,0 55%)}

 @container work (max-width:550px){.r10 .paired{grid-template-columns:1fr;grid-template-rows:3fr 2fr;min-height:435px}.r10 .r10-head span{margin-left:0}.r10 .r10-bar button{padding-inline:5px}.r10 .r10-bar code{font-size:12px;letter-spacing:-.3px}.r10 .r10-rail .sub{font-size:11px}.r10 .r10-transport .r10-bar{gap:4px}}
 @media(max-height:585px){
  .r10 .r10-layout{gap:7px}
  .r10 .r10-stage{min-height:clamp(170px,100dvh - 254px,330px);padding:6px}
  .r10 .r10-stage.paired{grid-template-columns:1fr 2fr;grid-template-rows:auto}
  .r10 .r10-player{gap:4px}
  .r10 .r10-head{gap:6px;margin-bottom:4px}
  .r10 .r10-track{height:57px}
  .r10 .r10-reference span{bottom:0}
 }
`;
