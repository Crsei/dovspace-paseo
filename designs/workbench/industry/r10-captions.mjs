import { html } from "./catalog.mjs";
import { icon } from "./shell.mjs";
import {
  timestamp,
  frameAt,
  duration,
  film,
  selected,
  visible,
  review,
  rateOptions,
} from "./r10-track.mjs";
import { connected, syncMovie } from "./r10-video.mjs";

const button = (action, label, value = "", attrs = "") =>
  `<button data-act="cut-${action}" data-val="${value}" ${attrs}>${label}</button>`;
const pressed = (state) => `aria-pressed="${!!state}"`;
const disabled = (state) => (state ? "disabled" : "");
const short = (ms) => timestamp(ms).replace(/^00:/, "");
const pct = (number, span) => Math.min(100, Math.max(0, (100 * number) / span));
const rateMenu = (t) =>
  `<select aria-label="时间线帧率" data-act="cut-rate">${rateOptions.map((rate) => `<option value="${rate}" ${t.fps === rate ? "selected" : ""}>${rate} fps</option>`).join("")}</select>`;
function file(key, label, accept) {
  return `<label class="cut-load">${label}<input type="file" accept="${accept}" aria-label="${label}" data-import="${key}"></label>`;
}
export function cutTools(edit = false) {
  return `<div class="cut-top">
    <div class="wb-segment" role="group" aria-label="编辑方式">
    ${button("mode", "图层动效", "layers", pressed(!edit))}
    ${button("mode", "字幕剪辑", "subtitles", pressed(edit))}
    </div>
    <div class="cut-row">
      ${file("captions", "导入字幕", ".srt,.vtt")}
      ${file("movie", "关联视频", ".mp4,.mov,.webm,.m4v")}
    </div>
  </div>`;
}

function source(t) {
  if (!t.video) return t.demo ? "《刻度之间》 · 4 秒" : "纯字幕预览";
  return `${html(t.video.name)} · ${t.video.width} × ${t.video.height} · ${short(t.video.duration)}`;
}

function overlays(t) {
  const labels = visible(t);
  const active = labels.find((row) => row.id === t.active);
  const lines = labels.slice(0, 3);
  if (active && !lines.includes(active)) lines[2] = active;
  const extra = labels.length > 3 ? `<small>同时显示 ${labels.length} 段，预览 3 段</small>` : "";
  return extra + lines.map((row) => `<span>${html(row.text)}</span>`).join("");
}
function slate(s, art) {
  const t = s.track;
  const movie = connected(t);
  const end = film(t);
  const over = end && t.position >= end;
  let stage = '<span class="cut-topline">字幕预览</span>';
  if (t.demo) stage = art(Math.max(0, Math.min(95, Math.floor((t.position * 24) / 1000))));
  if (t.video)
    stage = movie
      ? '<video data-managed="cut-player" muted playsinline preload="auto"></video>'
      : "<p>底片保留在本地<br>请用「关联视频」重新选择素材</p>";
  return `<div class="cut-monitor" tabindex="0" role="group" aria-label="字幕预览，按空格播放，方向键步进">
      ${stage}
      ${over ? '<span class="cut-end">已到片尾</span>' : ""}
      <div class="cut-caption">${overlays(t)}</div>
    </div>
    <div class="cut-row wb-player">
      ${button("step", icon("prevFrame"), "-1", `aria-label="上帧" ${disabled(t.position === 0)}`)}
      <button data-act="play" ${pressed(s.playing)}>${s.playing ? icon("pause") + "暂停" : icon("play") + "播放"}</button>
      ${button("step", icon("nextFrame"), "1", `aria-label="下帧" ${disabled(t.position >= duration(t))}`)}
      ${movie ? button("mute", t.muted ? "开启声音" : "静音", "", pressed(!t.muted)) : ""}
      <code class="cut-clock">${timestamp(t.position)}　F${frameAt(t)}</code>
    </div>`;
}
function windowAt(t) {
  const end = duration(t);
  const span = Math.min(end, 16000);
  const start = Math.max(0, Math.min(end - span, Math.round(t.position - span * 0.38)));
  return { span, start, end: start + span };
}
function lane(t, report) {
  const view = windowAt(t);
  const at = (ms) => pct(ms - view.start, view.span);
  const list = report.rows.filter(({ cue }) => cue.end > view.start && cue.start < view.end);
  // Very dense or malformed tracks can stack thousands of equal cues.
  // Keep all rows in the inspector and export, but bound the moving DOM.
  const dense = list.length > 96;
  const active = dense ? list.find((row) => row.cue.id === t.active) : null;
  const rows = dense ? list.slice(0, 96) : list;
  if (active && !rows.includes(active)) rows[95] = active;
  const hint = dense ? `片段过密，仅示 ${rows.length} / ${list.length} 段` : "拖动片段或左右边界";
  const clips = rows
    .map(({ cue, messages }, i) => {
      const left = at(cue.start),
        width = at(cue.end) - left;
      const picked = cue.id === t.active;
      return `<div class="cut-block" data-clip="${cue.id}" data-picked="${picked}" data-issue="${!!messages.length}"
        title="${timestamp(cue.start)}　${html(cue.text)}"
        style="left:${left}%;width:${width}%;top:${i % 2 ? 35 : 4}px">
      <i data-edge="left"></i><span>${html(cue.text.slice(0, 60))}</span><i data-edge="right"></i>
      </div>`;
    })
    .join("");
  const cursor = pct(t.position, duration(t));
  return `<div class="cut-band">
    <div class="cut-row sub"><code>${short(view.start)}</code><span>${hint}</span><code>${short(view.end)}</code></div>
    <div class="cut-lane">${clips}<i class="cut-cursor" style="left:${at(t.position)}%"></i></div>
    <input type="range" min="0" max="${duration(t)}" value="${t.position}" data-act="cut-pos" aria-label="全片时间轴" aria-valuetext="${timestamp(t.position)}">
    <div class="cut-row sub"><span>全片 ${short(duration(t))}</span><span>${Math.round(cursor)}%</span></div>
  </div>`;
}
function inspector(t, report) {
  const flags = report.problems;
  const stop = film(t);
  const rows = flags
    .slice(0, 12)
    .map(({ cue, messages }) =>
      button(
        "cue",
        `<code>${short(cue.start)}</code><span>${messages.join(" · ")}</span>`,
        cue.id,
        `class="ed-row cut-flag" ${pressed(cue.id === t.active)}`,
      ),
    )
    .join("");
  const number = (label, field, max) =>
    `<label>${label}<input type="number" data-act="cut-${field}" aria-label="${label}" value="${t[field]}" min="1" max="${max}"></label>`;
  return `<div class="ed-group">
    <div class="cut-row"><h3>时序检查</h3><span class="${flags.length ? "warn" : "good"}">${flags.length} 段待查</span></div>
    ${rows ? `<div class="cut-issues">${rows}</div>` : ""}
    ${flags.length > 12 ? '<p class="sub">列出前 12 段，可用左侧筛选查看全部。</p>' : ""}
    ${button("trim", "收紧重叠与片尾", "", disabled(!report.overlaps && !report.beyond))}
    <p class="sub">缩短前一段出点，超过片长时截至片尾。多人对白可保留重叠。</p>
    <details><summary>提示条件</summary>
       <div class="cut-stack">
        ${number("最短时长 / ms", "min", 60000)}${number("单行字数", "limit", 500)}${number("每秒字数", "cps", 500)}
        <p class="sub">按非空白字符计字速，超过两行单独提示。均为本项目试审值。</p>
       </div>
    </details>
    </div>
    <div class="ed-group"><h3>整体校时</h3>
      <label>偏移 / ms<input aria-label="整轨偏移毫秒" type="number" step="1" data-act="cut-offset" value="${t.offset}"></label>
      ${button("offset-all", "平移全部字幕", "", disabled(!t.cues.length))}
    </div>
    <div class="ed-group">
      <div class="cut-row"><h3>底片</h3>${stop ? `<code>${short(stop)}</code>` : ""}</div>
      <p class="sub">${source(t)}</p>
      ${rateMenu(t)}
      <p class="sub">按所选帧率换算步长。可变帧率视频按时间定位。${t.video ? "重开文件后请重新关联视频。" : ""}</p>
      ${t.video ? button("detach", "解除关联") : ""}
    </div>`;
}

function editor(t, report) {
  const cue = selected(t);
  if (!cue)
    return `<div class="cut-row">${button("add", "在播放头添加字幕", "", "class=primary")}</div>`;
  const row = report.rows.find((item) => item.cue === cue);
  const field = (
    key,
    value,
    label,
    shoot,
  ) => `<label>${label}<input aria-label="字幕${label}" data-act="cut-${key}" type="text" inputmode="text" spellcheck="false" value="${timestamp(value)}">
    ${button(shoot, "取当前帧", "", `aria-label="取当前帧为${label}"`)}</label>`;
  return `<div class="cut-stack">
    <div class="cut-row"><b>字幕 ${t.cues.indexOf(cue) + 1} / ${t.cues.length}</b>
      <span class="sub">${cue.end - cue.start} ms　${row.cps.toFixed(1)} 字/秒</span>
      <span class="warn">${row.messages.join(" · ")}</span>
    </div>
    <textarea data-act="cut-text" data-entry="live" rows="2" placeholder="在此输入字幕" aria-label="当前字幕内容">${html(cue.text)}</textarea>
    <div class="cut-times">${field("start", cue.start, "入点", "in")}${field("end", cue.end, "出点", "out")}</div>
    <div class="cut-row cut-actions">
      ${button("add", "新增")}${button("split", "在此拆分", "", disabled(t.position <= cue.start || t.position >= cue.end))}
      ${button("merge", "合并下段", "", disabled(cue === t.cues.at(-1)))}${button("delete", "删除此段")}
    </div>
  </div>`;
}

function sequence(t, report) {
  const query = t.query.toLocaleLowerCase();
  const items = report.rows.filter(
    (entry) =>
      (!t.filter || entry.messages.length) &&
      (!query || entry.cue.text.toLocaleLowerCase().includes(query)),
  );
  const current = items.findIndex((entry) => entry.cue.id === t.active);
  const page = Math.max(0, Math.floor(current / 60));
  const choices = items
    .slice(page * 60, page * 60 + 60)
    .map(({ cue, messages }) =>
      button(
        "cue",
        `<code>${short(cue.start)} ${messages.length ? '<i class="warn">!</i>' : ""}</code><span>${html(cue.text.slice(0, 120) || "空字幕")}</span>`,
        cue.id,
        `class="ed-row cut-choice" ${pressed(t.active === cue.id)}`,
      ),
    )
    .join("");
  const pager =
    items.length > 60
      ? `<div class="cut-row">
    ${button("cue", "上页", items[(page - 1) * 60]?.cue.id ?? "", disabled(page === 0))}
    ${button("cue", "下页", items[(page + 1) * 60]?.cue.id ?? "", disabled(!items[(page + 1) * 60]))}
    </div>`
      : "";
  return `<div class="ed-group">
      <div class="cut-row"><h3>字幕段</h3><span class="sub">${items.length} / ${t.cues.length}</span></div>
      <input aria-label="搜索字幕" type="search" placeholder="搜索字幕" data-act="cut-search" data-entry="live" value="${html(t.query)}">
      ${button("filter", "只看问题 " + report.problems.length, "", pressed(t.filter))}
      <div class="cut-list">${choices || '<span class="sub">没有符合条件的字幕。</span>'}</div>
      ${pager}
  </div>`;
}

export function captions(s, art) {
  const t = s.track;
  const report = review(t);
  const validVideo = !t.video || connected(t);
  const summary =
    `${t.cues.length} 段字幕，${report.overlaps} 段重叠` +
    (film(t) ? `，${report.beyond} 段越过片尾` : "");
  const limits = `时长至少 ${t.min} ms，单行最多 ${t.limit} 字，字速提示 ${t.cps} 字/秒。`;
  const events = report.problems.slice(0, 40);
  const footage = t.video?.name ?? (t.demo ? "原创计时器" : "未关联视频");
  const issue = validVideo ? "" : "请重新关联底片。";
  return {
    left: sequence(t, report),
    right: inspector(t, report),
    html: `<section class="cut-view">
      ${cutTools(true)}
      <div class="cut-row">
        <b class="cut-name" title="${html(t.name)}">${html(t.name)}</b>
        <span class="sub">${t.cues.length} 段 · ${t.fps} fps</span>
        ${button("next", `下一处问题 · ${report.problems.length}`, "", 'class="primary" ' + disabled(!report.problems.length))}
      </div>
      ${slate(s, art)}
      ${lane(t, report)}
      <span role="status" class="warn" ${t.message || !validVideo ? "" : "hidden"}>${html(t.message || issue)}</span>
      ${editor(t, report)}
      <p class="sub">导入字幕会替换当前轨道，可撤销。选择本机视频后请确认底片与字幕版本，视频仅在本页播放。</p>
    </section>`,
    verdict: issue + summary + (film(t) ? "。" : "。纯字幕模式未核对片长。"),
    facts: [
      ["字幕总数", t.cues.length + " 段"],
      ["重叠 / 超片尾", report.overlaps + " / " + (film(t) ? report.beyond : "—")],
      ["待复核", report.problems.length + " 段"],
    ],
    tone: report.problems.length || !validVideo || !film(t) || !t.cues.length ? "warn" : "ok",
    evidence: `<p>${source(t)}　/　${html(t.name)}</p><p>${summary}。${limits}按入点排序，出点不计入显示区间。重叠时长按前面所有字幕的最晚出点计算。分段单列，超片尾仅在已知片长时检查。</p>
      ${events.length ? `<div class="scroll"><table><thead><tr><th>入点</th><th>出点</th><th>待复核</th></tr></thead><tbody>${events.map(({ cue, messages }) => `<tr><td>${timestamp(cue.start)}</td><td>${timestamp(cue.end)}</td><td>${messages.join(" · ")}</td></tr>`).join("")}</tbody></table></div>` : ""}
      <p>${report.problems.length > events.length ? "这里只列前 40 个问题段，完整明细请导出时序检查 CSV。" : "视觉位置和对白内容仍需人工审阅。"}</p>`,
    handoff: `字幕校时 · ${t.name} / ${footage} / ${t.fps} fps 时间线\n${summary}。${issue}${limits}\n${events.map(({ cue, messages }) => `${timestamp(cue.start)} — ${timestamp(cue.end)}　${messages.join(" · ")}`).join("\n")}\n完整时序见导出 CSV。对照原始底片复核口型、断句和字幕位置。`,
  };
}

const wired = new WeakMap();
export function bindCaptions(body, s, send) {
  syncMovie(body, s, send);
  const monitor = body.querySelector(".cut-monitor");
  if (!monitor) return;
  if (innerWidth < 650 && document.activeElement?.matches("[data-act=cut-cue]"))
    body.querySelector(".cut-band").scrollIntoView({ block: "center" });
  if (wired.has(monitor)) {
    wired.get(monitor).state = s;
    return;
  }
  const local = { state: s };
  wired.set(monitor, local);
  monitor.addEventListener("keydown", (e) => {
    if (e.key === " ") {
      e.preventDefault();
      if (!e.repeat) send("play");
    }
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      send("cut-step", e.key === "ArrowLeft" ? -1 : 1);
    }
  });
  const rail = body.querySelector(".cut-lane");
  rail.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    if (local.state.playing) send("play");
    const track = local.state.track;
    const clip = e.target.closest("[data-clip]");
    const view = windowAt(track);
    const rect = rail.getBoundingClientRect();
    const at = (x) => Math.round(view.start + (view.span * (x - rect.left)) / rect.width);
    if (!clip) {
      send("cut-pos", at(e.clientX));
      return;
    }
    const row = track.cues.find((r) => r.id === Number(clip.dataset.clip));
    const start = at(e.clientX),
      edge = e.target.dataset.edge;
    const controller = new AbortController();
    const initial = clip.style.cssText;
    let finished = false;
    rail.setPointerCapture(e.pointerId);
    const limits = (x) => {
      const delta = at(x) - start;
      if (edge === "left") return [Math.max(0, Math.min(row.end - 1, row.start + delta)), row.end];
      if (edge === "right") return [row.start, Math.max(row.start + 1, row.end + delta)];
      const shift = Math.max(-row.start, delta);
      return [row.start + shift, row.end + shift];
    };
    const move = (ev) => {
      const [a, b] = limits(ev.clientX);
      const left = pct(a - view.start, view.span);
      clip.style.left = left + "%";
      clip.style.width = Math.max(0, pct(b - view.start, view.span) - left) + "%";
    };
    rail.addEventListener("pointermove", move, { signal: controller.signal });
    rail.addEventListener(
      "pointerup",
      (ev) => {
        const span = limits(ev.clientX);
        finished = true;
        send("cut-cue", row.id);
        if (Math.abs(ev.clientX - e.clientX) > 2) send("cut-drag", span);
      },
      { signal: controller.signal },
    );
    rail.addEventListener(
      "lostpointercapture",
      () => {
        controller.abort();
        if (!finished && clip.isConnected) clip.style.cssText = initial;
      },
      { once: true },
    );
  });
}

export const captionStyles = `
.cut-top,.cut-row,.cut-stack,.cut-view{min-width:0;font-size:13px}
.cut-top,.cut-row{display:flex;align-items:center;flex-wrap:wrap;gap:6px}
.cut-top{margin-bottom:10px;justify-content:space-between}
.cut-view .cut-top{margin:0}
.cut-top .wb-segment button,.cut-view button{padding-inline:9px}
.cut-load{display:inline-flex;align-items:center;justify-content:center;position:relative;cursor:pointer;color:var(--ink);font-size:13px;font-weight:550;min-height:33px;padding:4px 10px;border-radius:6px;border:1px solid var(--line);background:var(--paper);overflow:hidden}
.cut-load:hover{background:var(--soft)}
.cut-load:focus-within{outline:2px solid var(--accent);outline-offset:1px}
.cut-load input[type=file]{position:absolute;opacity:0;inset:0;width:100%;height:100%;cursor:pointer;padding:0;min-height:0}
.cut-load input[type=file]::file-selector-button{cursor:pointer}
.cut-view,.cut-stack{display:grid;grid-template-columns:minmax(0,1fr);gap:8px}
.cut-row h3,.cut-row b,.cut-band .cut-row>:first-child{margin-right:auto}
.cut-clock,.cut-band .cut-row>:last-child{margin-left:auto}
.cut-name{min-width:0;max-width:60%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cut-monitor{display:grid;align-items:center;justify-items:center;position:relative;overflow:hidden;min-height:clamp(195px,min(53cqw,100dvh - 495px),660px);background:#17191d;border-radius:6px;color:#eaecf0;text-align:center}
.cut-monitor :is(svg,video){position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.cut-caption{position:absolute;bottom:8%;inset-inline:7%;display:grid;gap:2px;justify-items:center;font-size:clamp(13px,2.3cqw,27px);line-height:1.45;white-space:pre-wrap}
.cut-caption small{color:#fff;background:#151823dc;padding:3px 7px;font-size:12px}
.cut-caption span{max-height:4.4em;max-width:100%;overflow:hidden;color:white;background:rgba(10,12,14,.8);padding:1px .55em;border-radius:3px;overflow-wrap:anywhere}
.cut-topline,.cut-end{position:absolute;top:8px;font-size:12px;left:8px;color:white;background:#151823dc;padding:4px 7px;border-radius:4px}
.cut-clock{font-size:12px}
.cut-band{padding:5px 8px;border:1px solid var(--line);border-radius:6px}
.cut-band .cut-row{font-size:11.5px}
.cut-band input[type=range]{display:block;width:100%;min-height:23px}
.cut-lane{position:relative;background:repeating-linear-gradient(90deg,var(--line) 0 1px,transparent 1px 5%),var(--ground);height:67px;overflow:hidden;margin-block:4px;border-radius:3px;touch-action:none;user-select:none;cursor:pointer}
.cut-block{position:absolute;display:flex;align-items:center;min-width:2px;height:27px;overflow:hidden;font-size:12px;white-space:nowrap;color:var(--blue);background:var(--blue-tint);border:1px solid color-mix(in srgb,var(--blue) 27%,var(--paper));border-radius:4px;cursor:grab}
.cut-block[data-issue=true]{color:var(--warn);background:color-mix(in srgb,var(--warn) 10%,var(--paper));border-color:color-mix(in srgb,var(--warn) 48%,var(--paper))}
.cut-block[data-picked=true]{outline:1px solid currentColor;outline-offset:-2px;z-index:1}
.cut-block span{white-space:nowrap;text-overflow:ellipsis;overflow:hidden;min-width:0;flex:1;pointer-events:none}
.cut-block i{flex:0 0 min(10px,18%);height:100%;cursor:ew-resize}
.cut-block i:hover,.cut-block:active i{background:currentColor;opacity:.45}
.cut-cursor{pointer-events:none;position:absolute;top:0;bottom:0;width:2px;background:var(--ink);transform:translateX(-1px);z-index:2}
.cut-cursor:before{content:"";position:absolute;left:-4px;width:10px;height:9px;clip-path:polygon(0 0,100% 0,100% 60%,50% 100%,0 60%);background:inherit}
.cut-times{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.cut-times label{display:flex;align-items:center;gap:6px;color:var(--muted);font-size:12px}
.cut-times label input,.cut-times label button{min-width:0;padding-inline:5px;font-size:12px}
.cut-times input{font-family:var(--mono);flex:1}
.cut-list,.cut-issues{display:grid;grid-template-columns:minmax(0,1fr);gap:3px}
.ed-row.cut-choice,.ed-row.cut-flag{display:grid;grid-template-columns:minmax(0,1fr);justify-items:start;gap:2px;min-width:0}
.ed-row.cut-choice code,.ed-row.cut-flag code{font-size:11px;color:var(--muted)}
.cut-choice i{font-style:normal;color:var(--bad)}
.cut-choice span,.cut-flag span{max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wb-grid[data-editor="10"] .ed-group label:has([data-act^=cut-]){display:grid;gap:4px;grid-template-columns:minmax(0,1fr);color:var(--muted)}
@container work (max-width:560px){
  .cut-times{grid-template-columns:minmax(0,1fr)}
  .cut-top .wb-segment button,.cut-top .cut-load,.cut-view button{padding-inline:6px}
  .cut-actions{gap:4px}
  .cut-band .cut-row{font-size:11px}
  .cut-name{max-width:45%}
}
@container work (max-width:365px){
  .cut-band .cut-row:first-child span{display:none}
  .cut-row.wb-player .cut-clock{font-size:11px}
}
`;
