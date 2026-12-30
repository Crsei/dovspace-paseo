import {
  base as stationStyle,
  clamp,
  scenarios,
  settings,
  station,
  timeCursor,
} from "./station.mjs";
import { icon } from "./shell.mjs";

import { blender } from "./r2-r6-blender.mjs";
import { armature, robot } from "./r2-r6-scene.mjs";
import {
  arranged,
  customized,
  editPart,
  editor,
  editorCSS,
  geometryChanged,
  panels,
  transforms,
} from "./r2-r6-editor.mjs";
import { camera, changeView, controls, show, thumbnail, viewport } from "./r2-r6-view.mjs";

import { step } from "./r6-solver.mjs";
import {
  initialStudy,
  studyChanged,
  pending,
  readFiles,
  runOutputs,
  isStudy,
  studyMotion,
  inspectRun,
  actStudy,
  resetStudy,
  studyReport,
  studyNotes,
  toolbar,
  diagnostic,
  labStyles,
  localLabel,
} from "./r6-lab.mjs";
const threshold = 1;
const configs = {
  A: "A<span> · G1</span>",
  B: "B<span> · P0</span>",
  C: "C<span> · T0</span>",
  D: "D<span> · T1</span>",
};
const ms = (t) => t.toLocaleString("en-US") + " ms";
const round = (x) => Math.round(x * 10000) / 10000;
const coord = (x, y, z) => [x, y, z].map(round);
const deg = (n) => ((n * 180) / Math.PI).toFixed(2) + "°";
const range = (a, b) => Math.max(0, Math.min(1, a / b));
const ease = (k) => k * k * (3 - 2 * k);

// Both cycles use the same geometric path. D spends an extra 80 ms on
// the rounded corner. Phase coordinates are in ms of the C trajectory.
function phaseAt(time, slow) {
  return slow && time > 600 ? Math.max(time - 80, 600 + ((time - 600) * 2) / 3) : time;
}
function clockAt(phase, slow) {
  const time = slow && phase > 600 ? Math.min(phase + 80, 600 + (phase - 600) * 1.5) : phase;
  return Math.round(time / step) * step;
}

function desired(p) {
  const k = range(p - 160, 440);
  const bend = range(p - 600, 160);
  const drop = range(p - 760, 176);
  // Tangents of the two cubic segments match the quadratic bend.
  const x = 48 + 111 * ease(k) + 132 * k * k * (k - 1) + 24 * bend * (2 - bend);
  const y = 127 - 24 * bend * bend - 56 * ease(drop) - 52.8 * drop * (1 - drop) ** 2;
  const z = 22 + 78 * (ease(range(p, 160)) - ease(range(p - 850, 150)));
  return [x, y, z];
}

// Planar SCARA links plus vertical travel, expressed in the BASE frame.
function joints([x, y, z]) {
  const a = 128,
    b = 118;
  const q2 = -Math.acos((x * x + y * y - a * a - b * b) / (2 * a * b));
  const q1 = Math.atan2(y, x) - Math.atan2(b * Math.sin(q2), a + b * Math.cos(q2));
  const elbow = [a * Math.cos(q1), a * Math.sin(q1)];
  const tcp = coord(elbow[0] + b * Math.cos(q1 + q2), elbow[1] + b * Math.sin(q1 + q2), z);
  return { q1, q2, elbow, tcp };
}

function simulate(slow, archive = false) {
  const duration = slow ? 1080 : 1000;
  let peak = slow ? 0.7 : 1.6;
  if (archive) peak = 0.85;
  return Array.from({ length: duration / step + 1 }, (_, i) => {
    const time = i * step;
    const p = phaseAt(time, slow);
    const path = desired(p);
    const reference = joints(path);
    const delta = p - 680;
    const pulse = (at, width) => Math.exp(-(((p - at) / width) ** 2));
    const dist =
      peak * (0.025 + 0.975 * pulse(680, 48) + 0.18 * pulse(210, 67) + 0.11 * pulse(910, 41));
    const angle = 2.35 - 0.84 * Math.tanh(delta / 52) + 0.12 * Math.sin(p / 50);
    const tilt = 0.32 * Math.sin(delta / 33);
    const measured = joints([
      path[0] + dist * Math.cos(angle) * Math.cos(tilt),
      path[1] + dist * Math.sin(angle) * Math.cos(tilt),
      path[2] + dist * Math.sin(tilt),
    ]);
    const diff = measured.tcp.map((v, j) => v - reference.tcp[j]);
    return { time, p, reference, measured, error: round(Math.hypot(...diff)) };
  });
}

const runs = { C: simulate(false), D: simulate(true), legacy: simulate(false, true) };
const missing = (row) => row.p >= 630 && row.p <= 730;
const format = (f) => f.map((v) => v.toFixed(3)).join(" · ");
const rad = Math.PI / 180;

// Each key stores three local offsets from this configuration's original
// cycle plus any global trim. Missing end keys anchor the offsets at zero.
function atTime(keys, t, duration) {
  let a = { time: 0, j1: 0, j2: 0, tool: 0 };
  let b = { ...a, time: duration };
  for (const k of keys) {
    if (k.time === t) return { ...k };
    if (k.time > t) {
      b = k;
      break;
    }
    a = k;
  }
  const alpha = (t - a.time) / (b.time - a.time);
  const frame = { time: t };
  for (const name of ["j1", "j2", "tool"]) frame[name] = a[name] + (b[name] - a[name]) * alpha;
  return frame;
}
function keyedJoint(s, key) {
  if (key.startsWith("joint-")) return key.slice(6);
  if (key === "turn" && (s.part === "j1" || s.part === "j2")) return s.part;
  if (s.part === "tool" && (key === "move-z" || key === "place-z")) return "tool";
}
function updateJoint(s, k, key, joint, value) {
  const scene = arranged(sceneFor(motion(s)), s);
  const group = scene.groups.find((g) => g.id === joint);
  if (joint !== "tool") {
    k[joint] += Math.max(-360, Math.min(360, value)) - group.angle / rad;
    return;
  }
  const worldZ = key === "move-z" || (key === "place-z" && s.space === "world");
  const delta = worldZ
    ? (value - group.world.z) / scene.groups[group.parent].world.scale
    : value - group.z;
  k.tool = Math.min(1000, Math.max(-1000, k.tool + delta));
}
function keyEdit(s, key, value) {
  const points = s.keys[s.config];
  if (s.caseIndex || s.lab.model || !points) return false;
  if (key === "keys") {
    s.playing = false;
    s.keyMode = !s.keyMode;
    return true;
  }
  if (key === "jump-key") {
    s.playing = false;
    if (points.some((k) => k.time === Number(value))) s.time = Number(value);
    return true;
  }
  if (!s.keyMode) return false;
  const joint = keyedJoint(s, key);
  if (!joint && key !== "put-key" && key !== "delete-key") return false;
  s.playing = false;
  const keep = points.filter((k) => k.time !== s.time);
  if (key !== "delete-key") {
    const k = atTime(points, s.time, runs[s.config].at(-1).time);
    if (joint) {
      if (value === "" || !Number.isFinite(+value)) return true;
      updateJoint(s, k, key, joint, +value);
    }
    keep.push(k);
  }
  s.keys[s.config] = keep.sort((a, b) => a.time - b.time);
  return true;
}

// Only transform the four kinematic groups to recalculate a whole cycle.
// Preserve the unmodified sample for the viewport's original joint rig.
const studies = new WeakMap();
function trialRows(s, source, keys) {
  const key = JSON.stringify([s.config, s.edits, keys]);
  const cached = studies.get(s);
  if (cached?.key === key && cached.source === source) return cached.rows;
  const rows = source.map(({ time, p, reference, measured }) => {
    const k = atTime(keys, time, source.at(-1).time);
    const pose = {
      q1: measured.q1 + k.j1 * rad,
      q2: measured.q2 + k.j2 * rad,
      tcp: [0, 0, measured.tcp[2] + k.tool],
    };
    const [, j1, j2, tool] = transforms(armature(pose), s.edits);
    const { x, y, z } = tool.world;
    const tcp = coord(x, y, z);
    const error = round(Math.hypot(...tcp.map((v, i) => v - reference.tcp[i])));
    return { time, p, reference, pose, measured: { q1: j1.angle, q2: j2.angle, tcp }, error };
  });
  studies.set(s, { key, rows, source });
  return rows;
}

function motion(s) {
  if (isStudy(s)) return studyMotion(s, runs, trialRows);
  return inspectRun(presetMotion(s), s);
}
function presetMotion(s) {
  const { config, caseIndex } = s;
  const gap = caseIndex === 1;
  const old = caseIndex === 2;
  const frameLost = caseIndex === 3;
  const slow = !old && config === "D";
  const absent = !old && (config === "A" || config === "B");
  const source = absent ? [] : runs[old ? "legacy" : config];
  const keys = s.keys[s.config] ?? [];
  const trial =
    !absent && !caseIndex && (keys.length > 0 || geometryChanged(s, ["base", "j1", "j2", "tool"]));
  const rows = trial ? trialRows(s, source, keys) : source;
  const duration = rows.at(-1)?.time ?? 0;
  const rec = rows[s.time / step];
  const row = rec && gap && missing(rec) ? null : rec;
  const usable = !absent && !gap && !frameLost;
  const peak = usable ? rows.reduce((a, b) => (a.error > b.error ? a : b)) : null;
  const from = clockAt(630, slow),
    to = clockAt(730, slow);
  const segment = `${from}–${to} ms`;
  const identity = old ? "归档 X0 · G1 · 185 g · T0" : `工况 ${config} · ${settings(config)}`;
  const data = {
    keys,
    trial,
    rows,
    rec,
    row,
    peak,
    config,
    from,
    to,
    segment,
    gap,
    old,
    frameLost,
    absent,
    usable,
    identity,
    duration,
  };
  return { ...data, ...assess(data) };
}

function assess({ config, peak, duration, old, absent, frameLost, gap, segment, usable, trial }) {
  const exceeded = peak && (peak.error > threshold || duration > 1100);
  let verdict;
  if (old) verdict = "归档负载 185 g，不能用来验证 205 g 的新夹爪。";
  else if (absent) verdict = `工况 ${config} 未提供轨迹，请选 C 或 D。`;
  else if (frameLost) verdict = "缺少坐标变换，暂不叠加反馈或计算跟踪误差。";
  else if (gap) verdict = `${config} · ${segment} 反馈缺段，无法判断全周期峰值。`;
  else
    verdict = `${config} · 峰值 ${peak.error.toFixed(1)} mm · 节拍 ${ms(duration)} · ${exceeded ? "拐角误差超限" : "两项达标，仍缺同次整机联测"}。`;
  let tone = exceeded ? "bad" : "ok";
  if (!usable || old) tone = "warn";
  return { verdict: trial ? "试调 · " + verdict.replace("拐角误差", "峰值误差") : verdict, tone };
}

function line(points) {
  return points.map(([x, y], i) => (i ? "L" : "M") + x.toFixed(2) + " " + y.toFixed(2)).join("");
}
function segments(trace, toPoint) {
  if (trace.frameLost) return "";
  if (!trace.gap) return line(trace.rows.map(toPoint));
  return [
    trace.rows.filter((r) => r.time < trace.from),
    trace.rows.filter((r) => r.time > trace.to),
  ]
    .map((a) => line(a.map(toPoint)))
    .join("");
}
function overlay(trace) {
  return (ctx, project, ratio, dark) => {
    function stroke(feedback) {
      ctx.beginPath();
      let move = true;
      for (const row of trace.rows) {
        if (feedback && trace.gap && missing(row)) {
          move = true;
          continue;
        }
        const [x, y] = project(...(feedback ? row.measured : row.reference).tcp);
        if (move) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        move = false;
      }
      ctx.lineWidth = (feedback ? 1.8 : 2.4) * ratio;
      ctx.setLineDash(feedback ? [] : [5 * ratio, 4 * ratio]);
      const colors = dark ? ["#eee", "#7fc5ff"] : ["#555b61", "#2169af"];
      ctx.strokeStyle = colors[Number(feedback)];
      ctx.stroke();
    }
    if (!trace.frameLost) stroke(true);
    stroke(false);
    const actual = !trace.frameLost && trace.row;
    const [x, y] = project(...(actual ? actual.measured : trace.rec.reference).tcp);
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(x, y, 4 * ratio, 0, Math.PI * 2);
    const errorColor = actual?.error > (trace.limit ?? threshold) ? "#b43523" : "#2461ad";
    ctx.fillStyle = actual ? errorColor : "#777";
    ctx.fill();
    ctx.strokeStyle = "white";
    ctx.lineWidth = 1.5 * ratio;
    ctx.stroke();
  };
}

function chart(trace) {
  const { duration, row, rec, from, to, gap } = trace;
  const tx = (t) => (1000 * t) / duration;
  const ceiling = trace.limit ?? threshold;
  const ty = (d) => 70 - (d * 70) / Math.max(ceiling * 2, (trace.peak?.error ?? 0) * 1.12);
  const path = segments(trace, (r) => [tx(r.time), ty(r.error)]);
  const color = row?.error > ceiling ? "var(--bad)" : "var(--blue)";
  return `<div class="rt-chart">
   <svg class="motion-error" viewBox="0 0 1000 72" preserveAspectRatio="none" role="img" aria-label="跟踪误差，限值 ${ceiling} mm，点击跳转到采样点">
     <rect x="${tx(from)}" width="${tx(to) - tx(from)}" height="72" fill="${gap ? "var(--warn)" : "var(--blue)"}" opacity=".1"/>
     <path d="${Array.from({ length: 19 }, (_, i) => "M" + (i + 1) * 50 + " 0V72").join("")}" stroke="var(--line)" opacity=".6"/>
     <path d="M0 ${ty(ceiling)}H1000" stroke="var(--bad)" stroke-dasharray="5 5" opacity=".7"/>
     <path d="${path}" stroke="var(--blue)" stroke-width="1.8" vector-effect="non-scaling-stroke" stroke-linejoin="round" fill="none"/>
     <path d="M${tx(rec.time)} 0V72" stroke="${color}" vector-effect="non-scaling-stroke"/>
   </svg>
   <span class="rt-limit" style="top:calc(${(ty(ceiling) * 100) / 72}% - 19px)">${ceiling} mm</span>
   ${row ? `<i class="rt-tip" style="left:${tx(row.time) / 10}%;top:${(ty(row.error) * 100) / 72}%;background:${color}"></i>` : ""}
   ${trace.keys.map(({ time }) => `<button class="rt-key" style="left:${tx(time) / 10}%" data-act="jump-key" data-val="${time}" aria-pressed="${rec.time === time}" title="跳到 ${time} ms" aria-label="跳到 ${time} 毫秒关键帧"></button>`).join("")}
   </div>`;
}
function values(r) {
  if (!r) return "—";
  return `${deg(r.q1)}　${deg(r.q2)}　${r.tcp[2].toFixed(2)} mm`;
}
function deviation({ measured, reference }, limit = threshold) {
  const [x, y, z] = measured.tcp.map((value, i) => value - reference.tcp[i]);
  const scale = Math.min(16 / limit, 29 / Math.max(Number.EPSILON, Math.hypot(x, y)));
  return `<div class="row sub">
    <svg class="rt-xy" width="68" height="68" viewBox="-34 -34 68 68" role="img" aria-label="XY 偏差方向">
      <circle r="${limit * scale}" stroke="currentColor" stroke-dasharray="3 3" fill="none"/>
      <path d="M-33 0H33M0 -33V33" stroke="var(--line)"/>
      <path d="M0 0L${x * scale} ${-y * scale}" stroke="var(--blue)" stroke-width="2"/>
      <circle cx="${x * scale}" cy="${-y * scale}" r="3.2" fill="var(--blue)"/>
    </svg>
    <span>XY 偏差 · 虚线半径 ${limit} mm<br>X ${x.toFixed(3)}　Y ${y.toFixed(3)}　Z ${z.toFixed(3)} mm</span></div>`;
}
const follow =
  "请用 D（G2 / 205 g / P1 / T1）同步补采 TP3 电压、曝光及完整周期轨迹。C 的电压记录不能用于 D。";
function request(m) {
  if (m.study)
    return `${m.category} · 峰值 ${m.peak.time} ms。游标 ${m.rec.time} ms，BASE 目标 ${format(m.rec.reference.tcp)} mm，回放 ${format(m.row.measured.tcp)} mm。请独立核对负载、标定、碰撞与限位。`;
  const { rec, row, segment, peak } = m;
  if (m.absent) return "请补完整轨迹。";
  if (m.old) return "请补 G2 / 205 g 对应记录，保留 X0 作参考。";
  if (m.frameLost) return "请补 BASE ← SENSOR 的标定变换与采样时间。";
  if (m.gap) return `请补齐 ${segment} 的参考及反馈原始采样。`;
  return `复核同一拐角阶段 C 630–730 ms 与 D 645–795 ms。当前峰值 ${peak.time} ms。
游标 ${rec.time} ms · BASE / mm · 参考 ${format(rec.reference.tcp)} · ${m.trial ? "试调" : "反馈"} ${format(row.measured.tcp)}。
${follow}`;
}
function playback(s, { duration, peak, segment, usable, old, study }) {
  if (pending(s))
    return `<div class="row wb-player"><b>${s.lab.scan.rows.length} / ${s.lab.params.count}</b><span>速度扫描</span>${s.lab.open === "results" ? "" : `<button data-act="play" class="primary">${s.playing ? "暂停" : "继续"}</button><button data-act="lab-stop">停止</button>`}</div>`;
  return `<div class="row wb-player">
     <button data-act="prev" aria-label="上一帧" title="上一帧" ${s.time === 0 ? "disabled" : ""}>${icon("prevFrame")}</button>
     <button class="primary" data-act="play" aria-pressed="${s.playing}">${icon(s.playing ? "pause" : "play")}${s.playing ? "暂停" : "播放"}</button>
     <button data-act="next" aria-label="下一帧" title="下一帧" ${s.time === duration ? "disabled" : ""}>${icon("nextFrame")}</button>
     <b>${s.time} ms</b><span class="sub">/ ${ms(duration)}　×0.2</span>
     <span class="sub rt-section">${study ? "峰值附近" : "拐角"} ${segment}</span>
     ${usable && !old && !study ? `<button data-act="keys" aria-pressed="${s.keyMode}" title="开启或关闭关节关键帧编辑">◇ 关键帧</button>` : ""}
     <button data-act="peak" ${peak ? "" : "disabled"}>最大偏差</button>
    </div>`;
}
function readings(m) {
  const { old, frameLost, duration } = m;
  const unavailable = frameLost ? "未对齐" : "缺记录";
  const error = m.study ? +m.peak.error.toFixed(5) : m.peak?.error.toFixed(1);
  return [
    ["工况", old ? "旧负载 X0" : (m.category ?? m.config)],
    ["误差峰值", m.peak ? error + " mm" : unavailable],
    ["节拍", m.absent ? "缺记录" : ms(duration)],
  ];
}
function jointsPanel(scene, active) {
  const [, j1, j2, tool] = scene.groups;
  const control = (name, label, value, low, high, unit = "°") => {
    const n = +value.toFixed(2);
    return `<label><span class="ed-line">${label}<output>${n}${unit}</output></span><input type="range" data-act="joint-${name}" value="${n}" min="${Math.min(low, n)}" max="${Math.max(high, n)}" step="0.1" aria-label="${label}" aria-valuetext="${n}${unit}"></label>`;
  };
  return `<div class="ed-group me-joint"><h3>关节驱动 · ${active ? "关键帧" : "全程"}</h3>
    ${control("j1", "J1 大臂", (j1.angle * 180) / Math.PI, -180, 180)}
    ${control("j2", "J2 小臂", (j2.angle * 180) / Math.PI, -180, 180)}
    ${control("tool", "Z 升降", tool.z, 0, 160, " mm")}
    <span class="sub">${active ? "调整滑块自动写入当前时刻" : "偏移应用于整个周期"}</span>
  </div>`;
}
function frameTools(s, m) {
  if (!m.usable || m.old || m.study || (!s.keyMode && !m.keys.length)) return "";
  const current = m.keys.some((k) => k.time === s.time);
  return `<div class="ed-group me-keys">
    <h3>${m.config} · 关节关键帧　${m.keys.length}</h3>
    ${
      s.keyMode
        ? `<div class="ed-line"><button data-act="put-key" ${current ? "disabled" : ""}>添加帧</button><button data-act="delete-key" ${current ? "" : "disabled"}>删除帧</button></div>
      <span class="sub">三轴偏移线性插值。未设键的首尾偏移为零。</span>`
        : ""
    }
    <div class="me-key-list">${m.keys.map(({ time }) => `<button class="ed-row" data-act="jump-key" data-val="${time}" aria-pressed="${time === s.time}">◆　${ms(time)}<small>#${time / step + 1}</small></button>`).join("")}</div>
  </div>`;
}
function labelFor(m, s) {
  if (m.old) return '<b class="rt-archive">归档 X0 · G1 / 185 g / T0</b>';
  return localLabel(m) ?? station(s.config, configs);
}

function thresholds(s, m) {
  if (!m.study && !m.customLimits) return "误差 ≤ 1.0 mm · 节拍 ≤ 1,100 ms";
  const { errorLimit, cycleLimit } = s.lab.params;
  return `自定误差 ≤ ${errorLimit} mm · 节拍 ≤ ${ms(cycleLimit)}`;
}
function viewportCaption(m, s, available, missingStatus) {
  const row = m.row;
  const location = available ? row.error.toFixed(3) + " mm" : missingStatus;
  const actual = m.category ?? (m.trial ? "试调" : "反馈");
  const prefix = m.study || m.trial ? actual + " " : "TCP ";
  const caption = available ? prefix + "偏差" : "参考姿态";
  const selected = names[s.part] ? names[s.part] + " · " : "";
  return { actual, title: `${selected}${caption} ${location}` };
}
function view(s) {
  const m = motion(s);
  const { row, rec, duration, old, identity, frameLost, verdict, tone } = m;
  const label = labelFor(m, s);
  const facts = readings(m);
  const handoff = `运动复验 · ${identity} · ${m.source ?? "合成仿真"}
${verdict}
${request(m)}
${studyReport(s, m)}
${thresholds(s, m)}。仅供离线核对。`;
  if (m.absent)
    return {
      tone,
      verdict,
      handoff,
      facts,
      left: '<div class="ed-group"><h3>场景图层</h3><span>未提供轨迹</span></div>',
      right: '<div class="ed-group"><h3>关节驱动</h3><span>选择 C 或 D 载入场景</span></div>',
      html: `${label}<div class="stn-note">${verdict}</div>`,
      evidence: `<p>${identity}。仅有 C、D 两组运动记录。请勿套用其他工况。</p>`,
    };
  const missingStatus = frameLost ? "未对齐" : "缺段";
  const available = row && !frameLost;
  const { actual, title } = viewportCaption(m, s, available, missingStatus);
  const scene = arranged(sceneFor(m), s);
  const { left, right } = panels(s, scene);
  return {
    left: left + frameTools(s, m),
    right: right + (m.usable && !old ? jointsPanel(scene, s.keyMode && !m.study) : ""),
    tone,
    verdict,
    handoff,
    facts,
    evidence: evidencePanel(s, m, missingStatus) + studyNotes(s, m),
    html: `${toolbar(s, m, runs)}${!m.usable || old ? `<div class="stn-note">${verdict}</div>` : ""}
    <div class="rt-work">
      ${viewport(s, title, `<button data-act="trace" aria-pressed="${s.trace}" title="目标虚线，${actual}实线">轨迹</button>`, label)}
      <div class="me-under">
        ${playback(s, m)}
        ${frameLost ? "" : chart(m)}
        <input type="range" min="0" max="${duration}" step="5" data-act="time" value="${s.time}" aria-label="采样时刻" aria-valuetext="${s.time} 毫秒"/>
        <details>
          <summary>关节与坐标　<span class="sub">采样 #${s.time / step + 1} · 每 5 ms</span></summary>
          ${available ? deviation(row, m.limit) : ""}
          <div class="rt-poses">
           <div class="scroll"><table>
            <thead><tr><th>BASE</th><th>J1　J2　Z</th><th>TCP · X / Y / Z (mm)</th></tr></thead>
            <tbody><tr><td>参考</td><td>${values(rec.reference)}</td><td>${format(rec.reference.tcp)}</td></tr>
            <tr><td>${actual}</td><td>${values(row?.measured)}</td><td>${available ? format(row.measured.tcp) : missingStatus}</td></tr></tbody>
           </table></div>
          </div>
          <span class="sub">${m.study ? "峰值附近" : "拐角"} ${m.segment} · 目标虚线 · ${actual}实线　${thresholds(s, m)}</span>
        </details>
      </div>
    </div>${diagnostic(s, m)}`,
  };
}
const names = {
  base: "基座",
  j1: "J1 · 大臂",
  j2: "J2 · 小臂",
  tool: "Z · 工具",
  left: "左指",
  right: "右指",
  piece: "工件",
  station: "输送带",
};
function sceneFor(m) {
  const pose = m.row && !m.frameLost ? (m.row.pose ?? m.row.measured) : m.rec.reference;
  const scene = robot(pose, m.old ? "G1" : "G2");
  if (m.local) {
    // Local CSV describes the tool centre. Do not attach the preset conveyor
    // or workpiece to a path whose tooling and surroundings are unknown.
    scene.groups = scene.groups.filter((g) => !["piece", "station"].includes(g.id));
    scene.target = [0, 0, 142];
    scene.span = 585;
  }
  return scene;
}
function evidencePanel(s, m, missingStatus) {
  const { identity, verdict, frameLost, old } = m;
  const legend = m.category ?? (m.trial ? "试调" : "反馈");
  const origin = m.local
    ? "本地 BASE 坐标为工具中心位置。"
    : "原模型工具偏置 (0, 0, −35) mm，以下 Z 均为已换算的工具中心高度。";
  const preset = old
    ? "旧负载记录不得用作新夹爪的验证依据。"
    : "C / T0 的 600–760 ms 圆角过渡在 D / T1 中延长至 600–840 ms，阶段对应时选最近采样。" + follow;
  const footer = m.study ? "采用等间隔 5 ms 的轨迹样本。逆解采用负 J2 分支。" : preset;
  return `<p>${identity} · ${origin}平面两连杆 128 mm 与 118 mm。蓝线表示${legend}，虚线表示参考。俯视图可核对 XY 平面。坐标系 BASE。参考与${legend}同一时钟，误差为三轴差的欧氏距离。</p>
  <p>${verdict}　当前采样与相邻行，位置单位 mm。</p>
  <div class="scroll"><table><thead><tr><th>ms</th><th>参考 X · Y · Z</th><th>${legend} X · Y · Z</th><th>误差</th></tr></thead><tbody>${m.rows
    .slice(Math.max(0, s.time / step - 2), s.time / step + 3)
    .map((r) => {
      const incomplete = frameLost || (m.gap && missing(r));
      return `<tr ${s.time === r.time ? 'style="background:var(--tint)"' : ""}><td>${r.time}</td><td>${format(r.reference.tcp)}</td><td>${incomplete ? missingStatus : format(r.measured.tcp)}</td><td>${incomplete ? "—" : r.error.toFixed(3)}</td></tr>`;
    })
    .join("")}</tbody></table></div>
  <p>${footer}</p>
  <p>未连接真实控制器，不能据此直接放行设备。</p>`;
}
function switchMotion(s, value) {
  const slow = s.config === "D" && s.caseIndex !== 2;
  const limit = motion(s).duration;
  if (s.caseIndex === 4 || !Object.hasOwn(scenarios, value)) return;

  const duration = slow ? 1080 : 1000;
  const clock = s.lab.model ? (s.time * duration) / limit : s.time;
  s.playing = false;
  s.config = value;
  resetStudy(s);
  s.time = clockAt(phaseAt(clock, slow), value === "D" && s.caseIndex !== 2);
}

export default {
  title: "轨迹复核与调速",
  question: "换上 205 g 夹爪，轨迹和节拍都达标吗？",
  source: "预设合成 · 本地推演",
  instruction: "对比 C 与 D，或导入 XYZ 路径。点调速试算，按参考路径扫描多组节拍。",
  material:
    "表头 ms,x_mm,y_mm,z_mm。可追加 measured_x_mm,measured_y_mm,measured_z_mm 三列成对反馈。时间从 0 ms 开始，取 5 ms 整倍数，单周期 10 ms–10 s。反馈不可缺行。坐标为 BASE 下的 TCP，XY 半径 10–246 mm，Z 为 0–160 mm。文件上限 512 KiB，2–2,001 行。",
  cases: ["轨迹齐全", "拐角数据缺段", "旧负载记录", "缺坐标变换", "本地路径与反馈"],
  init(index = 0) {
    return {
      caseIndex: index,
      config: index === 4 ? null : "C",
      time: 680,
      lab: initialStudy(index === 4),
      playing: false,
      keys: { C: [], D: [] },
      keyMode: false,
      trace: true,
      ...editor("j2"),
      camera: camera(),
    };
  },
  view,
  dirty: (s) => customized(s) || s.keys.C.length > 0 || s.keys.D.length > 0 || studyChanged(s),
  readFiles,
  outputs: (s) => runOutputs(s, motion(s)),
  thumbnail(width, height) {
    return thumbnail(sceneFor(motion(this.init())), width, height);
  },
  export(s) {
    const m = motion(s);
    if (!m.usable || m.old) return { name: "", text: "", help: m.verdict + " " + request(m) };
    const frames = m.rows.map(({ pose, measured: { q1, q2, tcp } }) => [
      +q1.toFixed(9),
      +q2.toFixed(9),
      pose ? +(pose.tcp[2] + (s.edits.tool?.z ?? 0)).toFixed(9) : tcp[2],
    ]);
    return blender(
      m.local ? "SCARA-local" : `SCARA-${m.config}-${scenarios[m.config].path}`,
      arranged(sceneFor(m), s),
      `${m.identity}，${m.category ?? (m.trial ? "试调" : "反馈")}轨迹 ${ms(m.duration)}，定位 ${ms(s.time)}${customized(s) ? "，含场景编辑" : ""}${m.keys.length ? "，关节关键帧 " + m.keys.length + " 个" : ""}`,
      frames,
      s.time / step,
      m.keys.map((k) => k.time),
    );
  },
  interval: 6,
  act(s, key, value) {
    if (actStudy(s, key, value, runs, motion)) return;
    if (keyEdit(s, key, value)) return;
    if (
      editPart(s, key, value, () => {
        const m = motion(s);
        return m.absent ? { groups: [] } : arranged(sceneFor(m), s);
      })
    )
      return;
    if (key === "view") {
      changeView(s, value);
      return;
    }
    if (key === "trace") {
      s.trace = !s.trace;
      return;
    }
    if (key === "config") return switchMotion(s, value);
    const limit = motion(s).duration;
    if (key === "play") {
      s.playing = !s.playing;
      if (s.time === limit) s.time = 0;
      s.startedAt = performance.now() - s.time * 5;
      return;
    }
    if (key === "tick") {
      s.time = Math.min(step * Math.round((performance.now() - s.startedAt) / (5 * step)), limit);
      s.playing = s.time < limit;
      return;
    }
    s.playing = false;
    if (key === "time") s.time = step * clamp(Number(value) / step, 0, limit / step);
    if (key === "prev") s.time = Math.max(0, s.time - step);
    if (key === "next") s.time = Math.min(limit, s.time + step);
    if (key === "peak") s.time = motion(s).peak?.time ?? s.time;
  },
  setup(root, s, send) {
    const m = motion(s);
    if (m.absent) return;
    show(root, s, send, arranged(sceneFor(m), s), s.part, s.trace ? overlay(m) : null);
    timeCursor(root, ".motion-error", 1000, send, (px) => (px / 1000) * motion(s).duration);
  },
};

export const styles = () =>
  editorCSS +
  `.me-keys button{font-size:12px;padding-inline:6px}.me-key-list{max-height:240px;overflow:auto}` +
  stationStyle(
    controls +
      labStyles +
      `
  & .rt-work{overflow:hidden;min-width:0;border:1px solid var(--line);border-radius:8px;font-size:13px}
  & .me-view{min-height:clamp(249px,calc(100dvh - 313px),710px)}
  & .me-bar .stn-config,& .rt-archive{margin:0;flex:auto}
  & .me-bar .stn-config .sub{margin:0 12px}
  & .me-bar>span{margin-left:4px}
  & .me-bar>select{border-inline-start:1px solid var(--line);border-radius:0}
  @container work (max-width:795px){& .me-bar .stn-config .sub{display:none}}
  @container work (max-width:564px){
    & .me-bar .stn-config .wb-segment button{padding-inline:5px}
    & .me-bar>button,& .me-bar>span button,& .me-bar>select{padding-inline:5px}
    & .me-bar,& .me-bar>span{gap:2px}
  }
  @container work (max-width:510px){
    & .me-bar .stn-config button span{display:none}
    & .me-bar .stn-config button{min-width:27px}
  }
  @container work (max-width:420px){
    & .me-bar .stn-config{flex-basis:100%;margin-bottom:4px}
    & .me-bar>select{border-inline-start:0}
    & .me-bar>span{margin-left:auto}
  }
  @media(max-height:495px) and (min-width:576px) {
    & .rt-work{display:grid;grid-template-columns:minmax(0,1fr)}
    & .me-window,& .me-under{display:contents}
    & .me-bar{order:-2}
    & .wb-player{order:-1;padding:4px 8px;border-bottom:1px solid var(--line)}
    & .rt-work .me-view{min-height:clamp(175px,calc(100dvh - 260px),302px)}
    & details{padding-inline:10px}
    & .rt-work .rt-chart{margin-inline:16px;height:45px}
    & .rt-work input[data-act=time]{width:calc(100% - 18px);margin-inline:9px}
  }
  & .rt-chart{height:67px;margin-block:8px 0;margin-inline:7px;position:relative;font-size:12px}
  & .rt-chart .rt-key[aria-pressed]{position:absolute;bottom:0;transform:translateX(-50%);border:none;background:transparent;padding:0;min-width:24px;min-height:24px;display:grid;place-items:center;box-shadow:none}
  & .rt-key::before{content:"";width:9px;height:9px;transform:rotate(45deg);border:2px solid var(--blue);background:var(--paper)}
  & .rt-key[aria-pressed=true]::before,& .rt-key:hover::before{background:var(--blue)}
  & .motion-error{cursor:crosshair;height:100%;width:100%;display:block}
  & .rt-limit{position:absolute;left:0;color:var(--bad);pointer-events:none}
  & .rt-tip{position:absolute;transform:translate(-50%,-50%);width:9px;height:9px;border-radius:50%;border:1px solid var(--paper);pointer-events:none}
  & .wb-player .wb-icon{display:block}
  & .wb-player button{padding-inline:8px}
  & .wb-player b{min-width:58px;text-align:right}
  @media(pointer:coarse),(max-width:540px){
    & .wb-player button{min-width:44px}
  }
  & .rt-section{margin-left:auto}
  & .me-axis{top:8px;bottom:auto}
  & input[data-act=time]{width:100%;display:block}
  & .rt-poses table{white-space:nowrap;margin-bottom:8px}
  @container work (max-width:620px){
    & .wb-player{gap:4px}
    & .wb-player button{padding-inline:6px}
    & .rt-section{display:none}
    & .wb-player [data-act=keys]{margin-left:auto}
    & .me-view{min-height:clamp(240px,84cqw,350px)}
    & .rt-chart{height:54px}
  }
  @container work (max-width:495px){
    & .wb-player b+.sub{display:none}
  }
  @container work (max-width:420px){
    & .me-bar .stn-config button span{display:inline}
    & .me-caption{top:2px;left:3px}
  }
  @media(pointer:coarse),(max-width:540px){& .rt-chart .rt-key[aria-pressed]{min-height:44px}}
`,
    ".r6",
  );
