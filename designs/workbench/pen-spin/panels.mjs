import { el, escapeHTML, icon, localForm, save, toast } from "./dom.mjs";
import { breakdown } from "./breakdown.mjs";
import { pythonPolicy } from "./python.mjs";
import { labels, reasons, formatHands, STRIDE, HZ, play } from "./policy.mjs";
import {
  maxSeed,
  key,
  jobs,
  seconds,
  ordered,
  faults,
  totals,
  title,
  pairs,
  duration,
  validSettings,
  summaryCsv,
  trajectoryCsv,
} from "./records.mjs";

const chip = (r) => `<span class="tag ${r.passed ? "ok" : "bad"}">${reasons[r.reason]}</span>`;
const link = (href, label) =>
  `<a href="${href}" rel="noopener noreferrer" target="_blank">${label}${icon("arrowout")}</a>`;
const line = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
const action = (id, name, symbol) =>
  `<button class="outline" data-panel="${id}">${symbol ? icon(symbol) : ""}${name}</button>`;
const spanCount = (batch) => batch.modes.length * batch.count;
const withUnit = (value, unit) => (value == null ? "—" : value + unit);
const describe = (c) =>
  [
    c.mm + " mm",
    c.height != null ? "高度 " + c.height + " cm" : "随机高度",
    c.yaw != null ? "偏航 " + c.yaw + "°" : "",
    c.pitch != null ? "俯仰 " + c.pitch + "°" : "",
    c.push ? "2 秒侧推 " + c.push + " N" : "",
  ]
    .filter(Boolean)
    .join(" · ");

function conditions(config) {
  return `<form id="settings" class="stack">
  <div class="block">
    <h3>落笔条件</h3>
    <p>相同种子使用同一组落点、姿态和观测噪声。连续试验每次将种子加一。</p>
    <div class="fields">
      <label>起始种子<input required type="number" name="seed" min="0" max="${maxSeed}" step="1" inputmode="numeric" value="${config.seed}"></label>
      <label>笔杆直径<select name="mm"><option value="16">16 mm · 标准</option><option value="17.6" ${config.mm === 17.6 ? "selected" : ""}>17.6 mm · 加粗 10%</option></select></label>
    </div>
  </div>
  <div class="block">
    <h3>指定初始姿态</h3><p>留空时按原始分布随机落笔。只修改你想固定的变量，单位为厘米或度。</p>
    <div class="fields three">
      <label>高度 · cm<input type="number" name="height" min="35" max="65" step="1" placeholder="35 – 65" value="${config.height ?? ""}"></label>
      <label>偏航 · °<input type="number" name="yaw" min="-180" max="180" step="1" placeholder="−180 – 180" value="${config.yaw ?? ""}"></label>
      <label>俯仰 · °<input type="number" name="pitch" min="-10" max="10" step="1" placeholder="−10 – 10" value="${config.pitch ?? ""}"></label>
    </div>
    <p class="tiny">笔长 23 cm，质量 35 g。落点在掌心上方 3 × 3 cm 的区域内随机抽取。</p>
  </div>
  <div class="block">
    <label class="line"><h3>侧向扰动</h3>
      <select name="push" aria-label="侧向扰动">${[0, 0.5, 1.5, 3.5].map((v) => `<option value="${v}" ${config.push === v ? "selected" : ""}>${v ? v + " N" : "关闭"}</option>`).join("")}</select>
    </label>
    <p>开启后，在第 2 秒向笔的质心沿世界坐标 +Y 方向施力 10 ms。该扩展只用于观察受扰后的结果。</p>
  </div>
  <div class="actions">
    <button type="button" class="light" id="defaults">恢复原始条件</button><button type="submit" class="primary">应用并试转</button>
  </div>
  <p class="tiny">试转不计入统计。返回操作台点「开始仿真」才会生成新批次。</p>
  </form>`;
}

function history(state) {
  const rows = state.sessions.map((b, i) => {
    const { nSuccess, total } = {
      nSuccess: b.records.filter((r) => r.passed).length,
      total: b.records.length,
    };
    const status = b.id === 0 ? "预置样本" : b.state;
    const byMode = b.modes.map((mode) => labels[mode] + " " + totals(b, mode).ratio).join("　");
    return `<button data-batch="${i}" class="historyrow" aria-pressed="${b === state.batch}">
      <span><b>${title(b)}</b>　<small>${status}</small></span>
      <span>${nSuccess}/${total} 通过</span>
      <small>${describe(b.cfg)} · #${b.seed} 起</small><span>${byMode}</span>
      ${icon("next")}</button>`;
  });
  return `<div class="stack"><p>${state.stored ? "本机保留最近的批次摘要，最多 8 批。不同浏览器或文件位置之间不共享。" : "当前浏览器无法持久保存，请在关闭前导出结果。"}选择批次即可查看或复算其中的样本。</p><div class="historylist">${rows.join("")}</div>
    <p class="tiny">内置对照使用原始评估区间 845230 至 845357，每种策略 128 次。打开文件会在本机重新计算选中的样本。</p></div>`;
}

function filterRecords(batch, filter, needle) {
  const matched = pairs(batch);
  const changed = new Set([...matched.saved, ...matched.lost]);
  return ordered(batch).filter((r) => {
    if (needle && !String(r.seed).includes(needle.replace("#", ""))) return false;
    if (filter === "passed") return r.passed;
    if (filter === "failed") return !r.passed;
    if (filter === "changed") return changed.has(r.seed);
    if (filter === "added") return matched.lost.has(r.seed);
    if (filter === "saved") return matched.saved.has(r.seed);
    return true;
  });
}
function recordHeader(batch, initial) {
  return `<div class="stack">
    <div class="line"><div><h3>${title(batch)}</h3><p>${describe(batch.cfg)} · #${batch.seed} 起</p></div>${action("summary", "导出 CSV", "save")}</div>
    <div class="row filterbar">
    <select aria-label="筛选结果" id="filter">
      <option value="all">全部记录</option><option value="failed" ${initial === "failed" ? "selected" : ""}>失败记录</option><option value="passed">成功记录</option>
      ${batch.modes.length === 2 ? `<option value="changed">结果不同的配对</option><option value="saved">${labels[batch.modes[1]]} 挽回</option><option value="added">${labels[batch.modes[1]]} 新增失败</option>` : ""}
    </select>
    <input id="search" type="search" placeholder="输入种子筛选" aria-label="按种子筛选">
    </div>
    <p id="filtered" role="status"></p>
    <details id="breakdown" ${initial === "failed" ? "open" : ""}>
      <summary>按落笔条件分析失败率</summary>
      <div class="line conditions">
       <select id="strategy" aria-label="统计策略"></select>
       <select id="variable" aria-label="分析条件"></select>
      </div>
      <div id="bands"></div>
      <p class="tiny">失败次数 / 该区间全部次数。选择区间查看失败记录。边界值计入较高区间，分组差异不代表因果关系。</p>
    </details>
    <button id="clearBin" class="outline" hidden>清除区间筛选</button>
    <div id="table"></div><div class="line" id="pages"></div>
  </div>`;
}
function recordTable(batch, page, stats) {
  stats.draw();
  const list = filterRecords(batch, el("filter").value, el("search").value.trim()).filter(
    stats.include,
  );
  const last = Math.max(0, Math.ceil(list.length / 20) - 1);
  const pos = Math.min(Math.max(0, page), last);
  const fail = faults(batch);
  const reasonsText = Object.keys(reasons)
    .filter((k) => k !== "passed")
    .map((k) => {
      const count = fail.filter((r) => r.reason === k).length;
      return count ? reasons[k] + " " + count + " 次" : "";
    })
    .filter(Boolean);
  el("filtered").textContent =
    `已完成 ${batch.records.length} / ${spanCount(batch)} 次，失败 ${fail.length} 次。${reasonsText.join("，")}`;
  el("table").innerHTML = list.length
    ? list
        .slice(pos * 20, pos * 20 + 20)
        .map((r) => {
          const idx = batch.records.indexOf(r);
          return `<article class="record"><button data-detail="${idx}">
      <span class="recordname"><b>#${r.seed}</b><span>${labels[r.mode]}</span>${chip(r)}</span>
      <span class="recordinfo">高度 ${(r.center[2] * 100).toFixed(1)} cm · 偏航 ${r.initialYaw.toFixed(1)}° · 俯仰 ${r.initialPitch.toFixed(1)}°</span>
      <span class="recordinfo">${r.floor == null ? "仿真" : "落地"} ${duration(r)} s · 有效 ${r.turns.toFixed(2)} 圈</span>
      </button><button data-replay="${idx}" class="outline">${icon("play")}回放</button></article>`;
        })
        .join("")
    : '<p class="blank">没有符合筛选条件的记录。</p>';
  el("pages").innerHTML = `<span class="caption">共 ${list.length} 条</span><div class="buttons">
    <button data-page="${pos - 1}" aria-label="上一页" ${pos === 0 ? "disabled" : ""}>${icon("back")}</button><span>${pos + 1} / ${last + 1}</span>
    <button data-page="${pos + 1}" aria-label="下一页" ${pos >= last ? "disabled" : ""}>${icon("next")}</button></div>`;
  return pos;
}

function eventText(row) {
  if (row.warning) return "求解器发出告警，本次成绩无效，按原始判定记为失败。";
  if (row.first == null) return "第一次触地前没有检测到机械手与笔接触。";
  if (row.floor != null) {
    const delay = (row.floor - row.last) * 5;
    return `首次接触后 ${((row.floor - row.first) / HZ).toFixed(3)} 秒落地。最后一次接触在${formatHands(row.lastMask)}，又过了 ${delay} 毫秒触地。`;
  }
  if (!row.passed) return "保持了 60 秒，但有效净圈数不足 10 圈。反向运动会抵消先前的旋转。";
  return "机械手接触过笔，持续 60 秒未触地，最终有效圈数达到要求。";
}
function details(row, state, fromList) {
  const c = row.center;
  const other = state.batch.records.find(
    (r) => r.mode !== row.mode && key(jobs(row.mode, r.seed, r)) === key(row),
  );
  const marks = [
    [0, "落笔"],
    [row.first, "首次接触"],
    [row.threshold, "首次达到 10 圈"],
  ];
  if (row.floor != null) marks.push([row.last, "最后接触"], [row.floor, "笔触地"]);
  else marks.push([row.end, "仿真结束"]);
  return `<div class="stack">
    ${fromList ? action("return", "返回列表", "back") : ""}
    <div class="block">
      <div class="line"><h3>#${row.seed}　${labels[row.mode]}</h3>${chip(row)}</div>
      <p>${eventText(row)}</p>
      <dl>${line("有效净圈数", row.turns.toFixed(4))}
          ${line("首次接触", withUnit(row.first != null ? seconds(row.first) : null, " s"))}
          ${line("首次接触位置", formatHands(row.firstMask))}
          ${line("离地时长", duration(row) + " s")}</dl>
      <div class="marks">${marks
        .filter(([step]) => step != null)
        .map(
          ([step, label]) =>
            `<button class="outline" data-mark="${step}">${label}<small>${seconds(step)} s</small></button>`,
        )
        .join("")}</div>
      <p class="tiny">点击时间点逐帧检查。接触部位取自求解器的几何接触记录。</p>
    </div>
    <div class="block"><h3>本次落笔</h3><dl>
      ${line("笔杆直径", row.mm + " mm") + line("初始高度", (c[2] * 100).toFixed(2) + " cm")}
      ${line("X / Y 偏移", ((c[0] + 0.1) * 1000).toFixed(2) + " / " + (c[1] * 1000).toFixed(2) + " mm")}
      ${line("偏航 / 俯仰", row.initialYaw.toFixed(2) + "° / " + row.initialPitch.toFixed(2) + "°")}
      ${line("循环起点", row.phase.toFixed(3) + " / 48") + line("侧向扰动", row.push ? row.push + " N" : "关闭")}
    </dl>
    <details><summary>初始观测 · 掌心坐标</summary>
    <code>${row.eye.map((v) => v.toFixed(7)).join("　")}</code>
    <p>前三项是带噪声、经双曲正切压缩的坐标。后三项是笔轴方向。起点选定后不再读取笔的姿态。</p></details>
    ${other ? `<button class="outline counterpart" data-replay="${state.batch.records.indexOf(other)}">同一落点 · ${labels[other.mode]}　${other.turns.toFixed(2)} 圈 · ${reasons[other.reason]}${icon("play")}</button>` : ""}
    </div>
    <div class="actions">${state.running ? "" : action("repeat", "按原条件重算", "again")}<button class="primary" data-panel="watch">${icon("play")}${row.passed ? "播放本次" : "回放失败"}</button></div>
  </div>`;
}

function joints(state) {
  const f = state.player.position(),
    info = state.track.info ?? state.row;
  const { cycle, table } = play(info.eye, state.profile.params.programs, info.mode);
  const tick = Math.floor(Math.max(0, f - 1) / 4);
  const index = cycle[tick % 48];
  const groups = [
    ["食指", 4],
    ["小指", 5],
    ["中指", 4],
    ["无名指", 4],
    ["拇指", 5],
  ];
  let offset = 0;
  return `<div class="stack"><p>${seconds(f)} s · ${labels[info.mode]} · 第 ${(tick % 48) + 1} / 48 个控制周期</p>
    <div class="block"><h3>八个手势</h3><p>每格停留 120 ms。选择一个姿势，跳到当前循环中的对应时间。</p>
    <div class="poses">${table
      .map((v, i) => {
        const begin = cycle.indexOf(i);
        return `<button data-tick="${(Math.floor(tick / 48) * 48 + begin) * 4 + 1}" aria-pressed="${index === i}">${i + 1}</button>`;
      })
      .join("")}</div></div>
    <div class="joint-table">
      <div><span>关节</span><span>实际角</span><span>控制目标</span><span>偏差</span></div>
      ${groups
        .map(([label, count]) =>
          Array.from({ length: count }, (_, i) => {
            const j = offset++;
            const actual = state.track.frames[f * STRIDE + j],
              planned = f > 0 ? table[index][j] : 0;
            return `<div><b>${label} ${i + 1}</b><span>${actual.toFixed(3)}</span><span>${planned.toFixed(3)}</span><span>${(actual - planned).toFixed(3)}</span></div>`;
          }).join(""),
        )
        .join("")}
    </div><p class="tiny">单位为弧度。每个目标角保持 20 ms，对应 4 个物理步。每个手指按原模型的关节顺序列出。落笔时刻尚未执行控制。</p>
    </div>`;
}
function guide(state) {
  const repo =
    "https://github.com/Trinkle23897/beating-neural-nets/tree/bbf62bc062c414a93d293769867ca0a9adfae2ae/unitree";
  return `<div class="stack">
    <div class="block"><h3>从原版开始</h3>
    <p>用 #845230 看原版持续转笔。再看 #845241，原版接笔后滑落。切换到「相位 −40 ms」，同一个落点就能完成 60 秒。在其他落点中结果也可能反过来。</p>
    ${state.running ? "" : '<div class="row">' + action("baseline", "原版成功 · #845230", "play") + action("example", "原版失败 · #845241", "play") + "</div>"}</div>
    <div class="block"><h3>怎样算成功</h3>
    <p>手接触过笔、60 秒内没有触地、有效净圈数至少为 10，并且求解器没有告警。触地后停止累计圈数，回放在落地后停住。</p>
    <p>逐步累加笔轴在水平面上相邻方向的有向叉积，最后取绝对值并除以 2π。反向运动会抵消，接近竖直时贡献较小。</p>
    <p>未接住表示触地前无手部接触。首次碰笔后不到 1 秒触地归为接笔后滑落，其余触地归为旋转中落地。分类只描述观测到的过程。</p></div>
    <div class="block"><h3>如何做实验</h3>
    <p>「模拟次数」控制每种策略使用多少个连续种子。勾选同批对照，系统在相同条件下另跑一组原版。当前选原版时，对照组改用相位 −40 ms。</p>
    <p>每个已结束样本才计入分母。暂停计算保留排队进度，停止只保留已算完的记录。下方时间轴只控制回放速度。切换控制策略可对同一落点独立试转。</p>
    <p>鼠标拖动或单指划动可转动视角。滚轮或双指缩放。双击复位。空格播放或暂停，方向键前后移动 5 ms，Shift + 方向键旋转。碰撞体视图用橙色标出当前接触。</p></div>
    <div class="block"><h3>原始策略与实验策略</h3>
      <p>原版直接使用翁家翌 365 字节 Python 策略中的 176 个编码值。浏览器用同一公式解码 8 组 22 关节目标角，根据一次带噪观测选起始相位，按 0.96 秒循环。</p>
      <p>「相位 −40 ms」仅把循环起点往前移 2 个控制周期，是本工作台对示例说明的复现实验。粗笔适配使用作者发布的另一套角度，可搭配 17.6 mm 粗笔。</p>
      <p>笔是自由刚体。MuJoCo 3.15.0 WebAssembly 在本机以 200 Hz 求解，控制频率 50 Hz。画面使用 Unitree Dex5-S 独立显示网格。原始碰撞体、关节摩擦和计分规则保留。仿真结果不能代表真机表现。</p>
      <p>内置对照为同版引擎计算的 128 对样本。启动时先读取 #845241 前 10 秒的仿真数据，同时在本机从头复算。每次新实验都重新求解。浏览器与 Python 的浮点运算有微小差异，长时间接触后轨迹可能分叉。</p>
      <p class="tiny">当前渲染　${el("surface").dataset.backend === "CPU" ? "软件绘制" : "WebGL 2"} · 轻量显示网格　/　计算版本 ${state.profile.signature.slice(0, 12)}</p>
    </div>
    <div class="block links"><h3>来源与许可</h3>
    ${link("https://x.com/Trinkle23897/status/2137789994047852852", "Jiayi Weng · 原始推文")}
    ${link(repo, "原始程序、评分规则和场景")}
    ${link("https://x.com/junjie_fang_/status/2137805345745752381", "Junjie Fang · 操作台参考")}
    ${link("https://github.com/unitreerobotics/unitree_dex5s_pen_spin/tree/c94e1e8496f743f469d14475475166b14923747c", "Unitree · Dex5-S 模型")}
    ${link("https://github.com/google-deepmind/mujoco/tree/3.15.0/wasm", "Google DeepMind · MuJoCo WASM")}
    ${state.profile.sources.map(([name, content]) => `<details><summary>${escapeHTML(name)}</summary><pre>${escapeHTML(content)}</pre></details>`).join("")}
    </div>
  </div>`;
}
function downloads(state) {
  const b = state.batch;
  const { mode, seed, mm, height, pitch, yaw, push } = state.active;
  const file = "dex5s-" + mode + ".py";
  const custom = height != null || pitch != null || yaw != null || push;
  const saveable =
    state.track.last >= 0 && state.row && state.track.last >= (state.row.floor ?? state.row.end);
  return `<div class="stack"><div class="block"><h3>${title(b)} · ${b.records.length} 条已完成</h3>
    <p>包含每次的种子、握法、笔径、起始位姿、首次接触、触地时间、有效圈数与失败分类。</p>
    <div class="buttons">${action("summary", "导出记录 CSV", "save")}${action("json", "保存实验 JSON", "save")}</div>
    </div><div class="block"><h3>当前样本 #${state.active.seed} · ${labels[state.active.mode]}</h3>
    <p>按 5 ms 步进导出关节实际角、控制目标、笔位置与四元数、接触部位和有效圈数。首次落地后截止。</p>
    <button class="outline" data-panel="motion" ${saveable ? "" : "disabled"}>${icon("save")}导出轨迹 CSV</button>
    <p id="motionStatus" class="tiny">${saveable ? "文件在本地生成。" : "正在计算当前轨迹。准备好后即可导出。"}</p></div>
    <div class="block"><h3>控制器 · ${labels[mode]}</h3>
    <p>将 176 个关节参数展开为可编辑的 Python 数表，保留一次观测选相位的控制规则。适配作者的 <code class="inline">play(eye)</code> 接口。</p>
    <details id="source"><summary>查看 Python 代码</summary>
    <pre>${escapeHTML(pythonPolicy(mode, state.profile.params.programs))}</pre></details>
    ${action("python", "下载 " + file, "save")}
    <p>在${link("https://github.com/Trinkle23897/beating-neural-nets/tree/bbf62bc062c414a93d293769867ca0a9adfae2ae/unitree", "原始评估环境")}准备好 scene.npz 后，把脚本放入 unitree 目录，在该目录运行下方命令。</p>
    <code>python eval.py ${file} --seed ${seed} --trials 1${mm === 17.6 ? " --thick" : ""}</code>
    <p class="tiny">${custom ? "原评估器使用随机姿态且不施加侧推。上方命令只复跑同种子的标准落笔，指定参数和扰动请在此页面内重算。" : "建议使用 Python 3.12、NumPy 2.2.6 和 MuJoCo 3.15.0。只用于仿真。"}</p>
    </div></div>`;
}

export function panels(state, controls) {
  const modal = el("modal"),
    body = el("panel");
  let wasPlaying = false,
    page = 0,
    stats,
    chosen,
    filter = "all",
    query = "";
  function open(name, heading, html) {
    if (!modal.open) {
      wasPlaying = state.player.playing();
      state.player.pause();
    }
    modal.dataset.panel = name;
    el("panelTitle").textContent = heading;
    body.innerHTML = html;
    if (!modal.open) modal.showModal();
    body.scrollTop = 0;
  }
  function close(resume = true) {
    modal.close();
    if (resume && wasPlaying) state.player.resume();
  }
  function select(fn) {
    close(false);
    fn();
  }
  function showHistory() {
    open("history", "批次历史", history(state));
  }
  function renderRecords() {
    const y = body.scrollTop;
    page = recordTable(state.batch, page, stats);
    body.scrollTop = y;
  }
  function showRecords(initial = "all", reset = true) {
    if (reset) {
      page = 0;
      filter = initial;
      query = "";
    }
    const previous = !reset && stats?.snapshot();
    open("records", "实验记录", recordHeader(state.batch, filter));
    stats = breakdown(state.batch, previous);
    el("filter").value = filter;
    el("search").value = query;
    el("filter").addEventListener("change", () => {
      stats.clear();
      filter = el("filter").value;
      page = 0;
      renderRecords();
    });
    const resetBands = () => {
      stats.clear();
      page = 0;
      renderRecords();
    };
    stats.axis.addEventListener("change", resetBands);
    stats.dataset.addEventListener("change", resetBands);
    el("clearBin").addEventListener("click", resetBands);
    el("bands").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-bin]");
      if (!btn) return;
      stats.choose(Number(btn.dataset.bin));
      el("filter").value = filter = "failed";
      el("search").value = query = "";
      page = 0;
      renderRecords();
      el("bands")
        .querySelector('[data-bin="' + btn.dataset.bin + '"]')
        .focus({ preventScroll: true });
    });
    el("search").addEventListener("input", () => {
      query = el("search").value;
      page = 0;
      renderRecords();
    });
    renderRecords();
  }
  function showDetail(row, fromList = false) {
    if (!row) {
      toast("当前样本尚未计算完，请稍候。");
      return;
    }
    chosen = row;
    open("info", "轨迹数据", details(row, state, fromList));
  }
  function showSettings() {
    const reset = () => {
      const next = { seed: 845230, mm: 16, height: null, yaw: null, pitch: null, push: 0 };
      loadSettings(next);
    };
    function loadSettings(values) {
      open("settings", "实验设置", conditions(values));
      el("defaults").addEventListener("click", reset);
      localForm(el("settings"), (form) => {
        const cfg = Object.fromEntries(
          [...new FormData(form)].map(([k, v]) => [k, v === "" ? null : Number(v)]),
        );
        if (!validSettings(cfg)) return;
        select(() => controls.experiment(cfg));
      });
    }
    loadSettings(state.config);
  }
  function showJoints() {
    if (state.track.last < 0) {
      toast("请等待第一帧。");
      return;
    }
    open("joints", "关节控制 · rad", joints(state));
  }
  function replayOriginal(seed) {
    select(() => {
      const ref = state.sessions[0];
      state.batch = ref;
      state.config = { ...ref.cfg, seed };
      controls.openRow(
        ref.records.find((r) => r.seed === seed && r.mode === "base"),
        { play: true },
      );
    });
  }
  const acts = {
    python: () =>
      save(
        "dex5s-" + state.active.mode + ".py",
        pythonPolicy(state.active.mode, state.profile.params.programs),
        "text/x-python;charset=utf-8",
      ),
    dismiss: () => close(),
    return: () => showRecords(filter, false),
    watch: () => select(() => controls.openRow(chosen, { play: true })),
    repeat: () => select(() => controls.reproduce(chosen)),
    baseline: () => replayOriginal(845230),
    example: () => replayOriginal(845241),
    summary: () => save("dex5s-" + state.batch.seed + "-trials.csv", summaryCsv(state.batch)),
    json: () =>
      save(
        "dex5s-" + state.batch.seed + "-trials.json",
        JSON.stringify(
          { engine: "MuJoCo 3.15.0", signature: state.profile.signature, batch: state.batch },
          null,
          2,
        ),
        "application/json",
      ),
    motion: () => {
      if (!state.row) return;
      save(
        `dex5s-${state.row.seed}-${state.row.mode}-motion.csv`,
        trajectoryCsv(state.track, state.row, state.profile.params.programs),
      );
    },
  };
  body.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn || btn.disabled) return;
    const data = btn.dataset;
    if (data.panel) acts[data.panel]?.();
    else if (data.detail != null) showDetail(state.batch.records[+data.detail], true);
    else if (data.batch != null) select(() => controls.switchBatch(state.sessions[+data.batch]));
    else if (data.replay != null)
      select(() => controls.openRow(state.batch.records[+data.replay], { play: true }));
    else if (data.page != null) {
      page = +data.page;
      renderRecords();
      body.scrollTop = 0;
    } else if (data.mark != null)
      select(() => controls.openRow(chosen, { at: +data.mark, play: false }));
    else if (data.tick != null) select(() => state.player.seek(+data.tick));
  });
  modal.addEventListener("record", () => {
    if (!modal.open) return;
    if (modal.dataset.panel === "records") renderRecords();
    if (modal.dataset.panel === "export") {
      const sourceOpen = el("source").open;
      const y = body.scrollTop;
      body.innerHTML = downloads(state);
      el("source").open = sourceOpen;
      body.scrollTop = y;
    }
  });
  modal.addEventListener("cancel", (e) => {
    e.preventDefault();
    close();
  });
  modal.addEventListener("click", (e) => {
    if (e.target === modal && e.clientX < modal.getBoundingClientRect().left) close();
  });
  el("dismiss").addEventListener("click", () => close());
  el("setup").addEventListener("click", showSettings);
  el("sessions").addEventListener("click", showHistory);
  {
    const listen = () => showRecords();
    el("choose").addEventListener("click", listen);
    el("batchName").addEventListener("click", listen);
  }
  el("failed").addEventListener("click", () => showRecords("failed"));
  {
    const listen = () => showDetail(state.row);
    el("detail").addEventListener("click", listen);
    el("flag").addEventListener("click", listen);
  }
  el("joints").addEventListener("click", showJoints);
  el("guide").addEventListener("click", () => open("guide", "实验说明", guide(state)));
  el("download").addEventListener("click", () => open("export", "导出数据", downloads(state)));
}
