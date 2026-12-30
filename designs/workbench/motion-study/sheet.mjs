import { clamp, code, ease, parts, stages } from "./director.mjs";

const traces = ["USB", "SPI", "MIPI CAM", "PWM MOTOR", "REWARD"];
const groupParts = (i) => parts.filter((p) => p.stage === i);
const wire = (i, y) =>
  `<path class="bus b${i}" d="M${121 + i * 133.6} ${y} h29"/><rect class="pulse p${i}" x="${118 + i * 133.6}" y="${y - 1.7}" width="3.4" height="3.4"/><path d="M${121 + i * 133.6} ${y - 2}h4v4h-4z M${146 + i * 133.6} ${y - 2}h4v4h-4z" fill="#baaa70" stroke="none"/>`;
function schema() {
  return `<section class="circuit" aria-label="开源项目与控制板部件">
    <header><span>O56 / ENGINEERING LOOP · SCHEMATIC</span><b id="step">STAGE 1 OF 5</b></header>
    <svg viewBox="0 0 672 158" width="672" height="158" aria-hidden="true">
    <g stroke="#aab5b0" stroke-width=".9" fill="none">
    ${[0, 1, 2, 3].map((i) => [56, 73, 90, 107].map((y) => wire(i, y)).join("")).join("")}
    <path id="return-wire" d="M650 107 H667 V140 H5 V107 H21"/>
    <use id="return-active" href="#return-wire" fill="none" stroke="#d46246" stroke-width="1.7"/>
    </g>
    <g fill="#9da59f">${[80, 207, 466, 591].map((x) => `<path d="M${x} 140l5 -3v6z"/>`).join("")}</g>
    <circle id="runner" r="3.5" fill="#ce573e" opacity="0"/>
    <path id="test-box" d="M309 140 336 126 363 140 336 154Z" stroke="#141914" stroke-width="1.25" fill="#fff"/>
    <text id="test-text" x="336" y="143.5" fill="#111510" text-anchor="middle">TEST</text>
    <text x="142" y="137">NEXT REVISION</text><text x="395" y="137">FEEDBACK</text>
    </svg>
    <div class="schema-row">
     ${stages
       .slice(0, 5)
       .map(
         (
           s,
           i,
         ) => `<section class="module"><button data-stage="${i}" class="module-title"><small>${code(i + 1)}</small>${s.name}<i></i></button>
     ${groupParts(i)
       .map(
         (p) =>
           `<button class="repo" data-focus="${p.id}" title="定位 ${p.label}">${p.repo}<i></i></button>`,
       )
       .join("")}</section>`,
       )
       .join("")}
    </div>
  </section>`;
}
export function sheet() {
  return `<article class="sheet" aria-label="机器人控制板演示">
    <header class="mast"><b>DOVSPACE</b><i></i><span class="terminal-icon">›_</span>Claude Code<em>Doc. O56-RC1</em><i></i><span>Dec 2026</span></header>
    <section class="caption"><div class="headline">
      <strong>ROBOTICS · ENGINEERING DATA SHEET</strong>
      <h1>Opus 5.6 — <span>Robotics Engineering.</span></h1>
      <p><b>Inside a robot controller.</b> 20 modules across 5 open-source stages.</p>
    </div>
    <dl><dt>BOARD</dt><dd>O56-RC1 controller</dd><dt>REPOS</dt><dd id="count">0 of 20 linked</dd>
    <dt>LOOP</dt><dd>5 phases + feedback</dd><dt>STATUS</dt><dd>Design study</dd></dl></section>
    <nav class="chapters" aria-label="演示章节">
      ${stages.map((s, i) => `<button data-stage="${i}"><span></span><small>${code(i + 1)}</small>${s.name}</button>`).join("")}
    </nav>
    <figure class="stage">
      <canvas id="pcb" width="1008" height="573" tabindex="0" aria-label="三维控制板。拖动旋转，滚轮缩放，点选部件，双击放大，方向键旋转。"></canvas>
      <svg id="overlay" viewBox="0 0 672 382" aria-hidden="true">
        <path d="M8 20V8H20M652 8H664V20M8 362V374H20M652 374H664V362" stroke="#9aada3" fill="none" stroke-width=".7"/>
        ${[0, 1, 2, 3].map(() => '<g class="leader"><path fill="none" stroke="#172820" stroke-width="1.02"/><circle r="6.2" fill="#00825d" opacity=".25"/><circle r="3.25" stroke-width="1.55" stroke="#00815b" fill="white"/></g>').join("")}
        <g class="locator"><circle r="12" fill="#12bf9960" stroke="#fff" stroke-width="1.8"/><circle r="4.7" fill="white" stroke="#087958" stroke-width="2"/></g>
      </svg>
      ${[0, 1, 2, 3].map(() => '<button class="flag" hidden><b></b><span><strong></strong><small></small></span></button>').join("")}
      <figcaption><small id="fig">FIG. 1A</small><b id="shot">Build · 4 components</b></figcaption>
      <div class="camera">AZ <span id="az">341°</span>　EL <span id="el">46°</span>　ZOOM <span id="zoom">1.0×</span></div>
    </figure>
    ${schema()}
    <section class="telemetry">
      <section class="record">
      <header><span id="record-key">ACTIVE PROJECT</span><b id="record-id">U1</b></header>
      <b id="record-title">KiCad</b>
      <div>Part<b id="record-part">Power input</b></div><div>Task<b id="record-job">Lay out the power bus</b></div>
      <span id="repo-path">KiCad/kicad-source-mirror</span>
      <span class="meter"><i></i></span>
      </section>
      <section class="terminal"><header>CLAUDE CODE<b>opus-5.6</b></header>
      <div>&gt; <span id="cmd"></span><i></i></div>
      <p></p><p></p><p></p>
      <span id="up-next">stage 1/5 · boot</span>
      </section>
      <section class="signals">
      <header>SIGNALS<b>SIMULATED</b></header>
      ${traces.map((name, i) => `<button data-stage="${i}" title="转到 ${stages[i].name} 阶段"><span>${name}</span><svg viewBox="0 0 132 18"><path d="" stroke="currentColor" stroke-linejoin="round" fill="none"/></svg></button>`).join("")}
      </section>
    </section>
    <footer><span>O56 · Robotics controller · Rev A</span><span>Independent visual study · Not an official product</span></footer>
  </article>`;
}
function wave(stage, time) {
  let points = "";
  const t = time * 24;
  const pulse = (x, period, threshold) => ((x + t) % period) / period < threshold;
  for (let x = 0; x <= 132; x += stage === 2 ? 0.95 : 1) {
    const u = x + t;
    const sample = () => {
      if (stage === 0) return pulse(x, 22, 0.55) !== pulse(x, 48, 0.2) ? 4.9 : -4.9;
      if (stage === 1) return pulse(x, 10, 0.5) ? 5.3 : -5.3;
      if (stage === 2) return Math.sin(u * 1.57) * (pulse(x, 37, 0.54) ? 5.7 : 2.1);
      if (stage === 3) return pulse(x, 19, 0.36 + 0.26 * Math.sin(u / 11)) ? 5.2 : -5.2;
      return Math.sin(u / 8.8) * 4 + Math.sin(u / 3.1) * 1.3;
    };
    const y = (9 + sample()).toFixed(1);
    if (!x) points += "M0 " + y;
    else if (stage === 2 || stage === 4) points += "L" + x.toFixed(1) + " " + y;
    else points += "H" + x + "V" + y;
  }
  return points;
}
function callouts(root) {
  const flags = Array.from(root.querySelectorAll("button.flag"));
  const groups = Array.from(root.querySelectorAll(".leader"));
  const target = root.querySelector(".locator");
  return (scene, hidden) => {
    const { id, stage, p, n, labels, points, focus } = scene;
    for (let i = 0; i < 4; i++) {
      const f = flags[i],
        g = groups[i];
      const part = parts[n * 4 + i];
      const opacity =
        part && labels && !focus && !hidden.has(part.id)
          ? labels * ease(p, 0.31 + i * 0.105, 0.57 + i * 0.105)
          : 0;
      f.hidden = opacity < 0.02;
      g.style.display = f.hidden ? "none" : "";
      if (f.hidden) continue;
      if (f.dataset.focus !== String(part.id)) {
        f.firstChild.textContent = "U" + part.id;
        f.dataset.focus = part.id;
        f.querySelector("strong").textContent = part.repo;
        f.querySelector("small").textContent = part.part;
        f.style.left = stage.labels[i] + "px";
        f.title = "查看" + part.label;
      }
      const [x, y] = points[part.id - 1],
        w = f.offsetWidth / 2 - 11;
      const a = clamp(x, stage.labels[i] - w, stage.labels[i] + w);
      g.firstChild.setAttribute(
        "d",
        `M${a} 49V${Math.min(66, y - 5)}L${x.toFixed(2)} ${y.toFixed(2)}`,
      );
      for (const dot of g.querySelectorAll("circle"))
        dot.setAttribute("transform", `translate(${x} ${y})`);
      g.style.opacity = f.style.opacity = opacity;
      f.toggleAttribute("data-live", part.id === id);
    }
    const spot = focus && !hidden.has(focus) ? points[focus - 1] : null;
    target.style.display = spot ? "" : "none";
    if (spot) target.setAttribute("transform", `translate(${spot[0]} ${spot[1]})`);
  };
}

function sceneCaption(scene, part) {
  if (scene.focus) return part.part + " · " + part.repo;
  if (scene.n === 5) return "Full board · 20 components";
  const hero = parts[scene.stage.hero - 1];
  if (scene.macro > 0.16) return hero.part + " · " + hero.repo;
  return scene.stage.name + " · 4 components";
}
export function painter(root) {
  const $ = (selector) => root.querySelector(selector);
  const group = (selector) => Array.from(root.querySelectorAll(selector));
  const content = (id, value) => {
    const field = $("#" + id);
    if (field.textContent !== value) field.textContent = value;
  };
  function updateRecord(part) {
    content("record-key", part ? "ACTIVE PROJECT" : "ASSEMBLY");
    content("record-id", part ? "U" + part.id : "REV A");
    content("record-title", part ? part.repo : "Loop complete");
    content("record-part", part ? part.part : "20 components");
    content("record-job", part ? part.job : "Check the integration");
    content("repo-path", part ? part.slug : "20 open-source projects");
  }
  const labels = callouts(root);
  const tabs = group(".chapters button");
  const modules = group(".module");
  const repos = group(".repo");
  const buses = group(".bus");
  const pulses = group(".pulse");
  const ret = $("#return-wire"),
    wireLen = ret.getTotalLength();
  const runner = $("#runner"),
    line = $("#return-active");
  const commands = group(".terminal p"),
    signal = group(".signals button");
  return (scene, hidden) => {
    const { n, p, time, id, view, focus, count, stage, reset } = scene;
    const part = parts[(focus || id) - 1];
    const show = n === 5;
    const codeSuffix = scene.macro > 0.16 ? "B" : "A";
    const chapter = show ? "6" : n + 1 + codeSuffix;
    content("shot", sceneCaption(scene, part));
    content("count", count + " of 20 linked");
    content("fig", "FIG. " + chapter);
    content("az", String(((Math.round(view.yaw) % 360) + 360) % 360).padStart(3, "0") + "°");
    content("el", String(Math.round(view.tilt)).padStart(2, "0") + "°");
    content("zoom", view.zoom.toFixed(1) + "×");
    content("step", show ? "FEEDBACK" : "STAGE " + (n + 1) + " OF 5");
    tabs.forEach((node, i) => {
      node.toggleAttribute("data-on", n === i);
      node.firstChild.style.transform = `scaleX(${(1 - reset) * clamp(i === n ? scene.progress : Number(i < n))})`;
    });
    labels(scene, hidden);
    modules.forEach((node, i) => {
      node.toggleAttribute("data-live", n === i && count > i * 4);
      node.toggleAttribute("data-on", count > i * 4);
    });
    repos.forEach((node, i) => {
      node.toggleAttribute("data-linked", i < count);
      node.toggleAttribute("data-on", focus ? focus === i + 1 : i === id - 1 && count > n * 4);
      node.toggleAttribute("data-hidden", hidden.has(i + 1));
    });
    buses.forEach((node, i) => {
      const linked = count > 4 * (1 + Math.floor(i / 4));
      node.toggleAttribute("data-live", linked);
      pulses[i].style.opacity = linked ? "1" : "0";
      pulses[i].setAttribute("transform", `translate(${((time * 26 + i * 7) % 29).toFixed(1)},0)`);
    });
    const progress = ease(p, 0.46, 2.33);
    const done = show && progress >= 0.5 && reset < 0.64;
    const point = ret.getPointAtLength(progress * wireLen);
    line.style.opacity = runner.style.opacity = show && progress > 0 ? 1 - reset : 0;
    runner.setAttribute("transform", `translate(${point.x} ${point.y})`);
    line.setAttribute("stroke-dasharray", `${progress * wireLen} ${wireLen}`);
    $("#test-box").setAttribute("fill", done ? "#00734f" : "white");
    $("#test-text").setAttribute("fill", done ? "white" : "#111510");
    content("test-text", done ? "PASS" : "TEST");
    updateRecord(part);
    $(".meter i").style.transform = `scaleX(${show ? 1 - reset : Math.min(1, time / 16)})`;
    const [cmd, ...steps] = stage.commands;
    content("cmd", cmd.slice(0, Math.floor(p * 21)));
    $(".terminal i").style.opacity = p % 1 < 0.66 ? 1 : 0;
    commands.forEach((node, i) => {
      const at = (i + 1) * 0.65;
      const visible = p >= at;
      const finished = p >= at + 0.48;
      if (node.textContent !== steps[i]) node.textContent = steps[i];
      node.style.opacity = visible ? 1 : 0;
      node.toggleAttribute("data-done", finished);
    });
    content(
      "up-next",
      show
        ? "cycle complete · restart"
        : "stage " + (n + 1) + "/5 → " + stages[n + 1].name.toLowerCase(),
    );
    signal.forEach((node, i) => {
      node.toggleAttribute("data-on", show || n === i);
      node.querySelector("path").setAttribute("d", wave(i, time));
    });
  };
}
