import { code, parts, stages } from "./director.mjs";
import { sheet } from "./sheet.mjs";

const icons = {
  view: '<path d="M3 6h18v12H3zM7 10l2-2m6 8 2-2"/>',
  eye: '<path d="M2 12c5-9 15-9 20 0-5 9-15 9-20 0Z"/><circle cx="12" cy="12" r="3"/>',
  hide: '<path d="M3 3l18 18M8 6.1C13 4 19 6 22 12l-3 4M5 8l-3 4c2 4 7 8 13 6M10 10a3 3 0 0 0 4 4"/>',
  layers: '<path d="m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5"/>',
  box: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
  close: '<path d="m5 5 14 14M19 5 5 19"/>',
  reset: '<path d="M3 12a9 9 0 1 1 2.8 6.4M3 4v8h8"/>',
  prop: '<path d="M5 4v5m0 5v6M12 4v9m0 5v2M19 4v2m0 5v9"/><circle cx="5" cy="11.5" r="2.5"/><circle cx="12" cy="15.5" r="2.5"/><circle cx="19" cy="8.5" r="2.5"/>',
  play: '<path d="M6 4l13 8-13 8z" fill="currentColor"/>',
  pause: '<path d="M8 5v14m8-14v14" stroke-width="3.4"/>',
  prev: '<path d="M5 5v14M19 5 9 12l10 7z"/>',
  next: '<path d="M19 5v14M5 5l10 7-10 7z"/>',
  repeat: '<path d="M3 10V8q0-3 3-3h13l-3-3m3 3-3 3M21 14v2q0 3-3 3H5l3 3m-3-3 3-3"/>',
  expand: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  collapse: '<path d="M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5"/>',
  undo: '<path d="M4 10h10a6 6 0 0 1 0 12h-4M9 5l-5 5 5 5"/>',
  redo: '<path d="M20 10H10a6 6 0 0 0 0 12h4M15 5l5 5-5 5"/>',
  center: '<circle cx="12" cy="12" r="7"/><path d="M12 2v6m0 8v6M2 12h6m8 0h6"/>',
  save: '<path d="M12 2v13m-5-4 5 5 5-5M4 16v5h16v-5"/>',
  load: '<path d="M12 16V3M7 8l5-5 5 5M4 16v5h16v-5"/>',
};
export const icon = (name) =>
  `<svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
function action(name, text, visible = false) {
  return `<button class="ctl" type="button" data-action="${name}" aria-label="${text}" title="${text}">${icon(name)}${visible ? text : ""}</button>`;
}
const slider = (id, label, min, max, value, step = 1) =>
  `<label class="dial"><span>${label}</span><input aria-label="${label}" id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${value}"><output for="${id}">${value}</output></label>`;
function group(s, i) {
  return `<details class="folder" open><summary>${icon("right")}<span>${code(i + 1)}</span>${s.cn}　<span>${s.name}</span></summary>
  ${parts
    .filter((f) => f.stage === i)
    .map(
      (
        f,
      ) => `<div class="layer" data-item="${f.id}"><button data-focus="${f.id}">${icon("box")}<span>${f.label}</span><small>U${f.id}</small></button>
    <button data-eye="${f.id}" aria-label="隐藏${f.label}" title="隐藏${f.label}">${icon("eye")}</button></div>`,
    )
    .join("")}</details>`;
}
function left() {
  return `<aside id="layers" class="dock" aria-label="图层">
    <header>${icon("layers")}场景<span class="space"></span><button class="plain" id="show-all">全部显示</button>${action("close", "关闭图层")}</header>
    <div class="scroll">${stages.slice(0, 5).map(group).join("")}</div>
    <footer><span id="visible-count">20 / 20 可见</span><span class="space"></span>${action("undo", "撤销")}${action("redo", "重做")}</footer>
    </aside>`;
}
function right() {
  return `<aside id="properties" class="dock" aria-label="编辑属性">
    <header>${icon("prop")}属性<span class="space"></span>${action("reset", "复位所有部件", true)}${action("close", "关闭属性")}</header>
    <div class="scroll">
    <section><p><span class="overline" id="part-id">U1</span><b id="part-name">接线端子</b></p>
      <span class="slug" id="slug">KiCad</span>
      <div class="tool-row"><button id="isolate" aria-pressed="false">独显</button>${action("center", "聚焦", true)}<button id="reveal">隐藏</button></div>
    </section>
    <section>
      <h2>位置 <small>mm</small><span class="space"></span><button id="reset-one" class="plain">归位</button></h2>
      <div id="axes">${"XYZ"
        .split("")
        .map(
          (a, i) =>
            `<label><span>${a}</span><input type="number" data-axis="${i}" aria-label="${a} 坐标" min="-100" max="100" step="0.1" value="0"></label>`,
        )
        .join("")}</div>
    </section>
    <section><h2>分解视图</h2>${slider("amount", "间距", 0, 100, 0)}
      <div class="tool-row"><button id="flat">装配</button><button id="exploded">全分解</button></div>
    </section>
    <section><h2>相机<span class="space"></span><button class="plain" id="frame">适合画面</button></h2>
      ${slider("orbit", "方位", -180, 180, -19)}${slider("tilt", "仰角", 12, 90, 46)}${slider("scale", "缩放", 0.6, 4, 1, 0.01)}
    </section>
    <section class="hints"><h2>视口操作</h2><p><span>旋转</span>拖动</p><p><span>缩放</span>滚轮或双指</p><p><span>平移</span>Shift + 拖动</p><p><span>聚焦</span>双击部件</p><p><span>播放或暂停</span>空格</p></section>
    </div>
    <footer id="files">${action("load", "打开", true)}<input type="file" id="file" hidden accept=".json,application/json"><span class="space"></span>${action("save", "保存场景", true)}</footer>
  </aside>`;
}
export function studio() {
  return `<main id="workspace">
    ${left()}
    <div id="viewer"><div id="page">${sheet()}</div></div>
    ${right()}
    <div id="shade" hidden></div>
    <div id="transport" aria-label="播放与演示模式">
      ${action("layers", "图层", true)}
      ${action("prev", "上一阶段")}
      ${action("play", "播放")}
      ${action("next", "下一阶段")}
      <output for="time" id="elapsed">00.00</output>
      <input type="range" min="0" max="20" value="0" step=".01" aria-label="时间轴" id="time">
      <span>20 s</span>
      ${action("repeat", "循环播放")}${action("view", "切换控制板与数据表")}${action("expand", "只看演示")}
      ${action("prop", "属性", true)}
    </div>
    <output id="status" role="status" hidden></output>
    <button id="exit" class="ctl" data-action="expand" aria-label="退出演示">${icon("collapse")} 编辑</button>
    <dialog id="exchange"><header><b>场景文件</b>${action("close", "关闭")}</header><p id="help"></p><textarea id="serialized" spellcheck="false" aria-label="场景数据"></textarea><button id="confirm-file"></button></dialog>
    </main>`;
}
