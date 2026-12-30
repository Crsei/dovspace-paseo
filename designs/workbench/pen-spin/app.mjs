import { asset, el, icons, icon, localForm, notice, text, toast } from "./dom.mjs";
import { labels, reasons, STRIDE, STEPS } from "./policy.mjs";
import { viewer } from "./view.mjs";
import { Engine, newTrack } from "./scheduler.mjs";
import { player } from "./player.mjs";
import {
  key,
  jobs,
  maxSeed,
  totals,
  faults,
  pairs,
  title,
  pairWith,
  historyStorage,
} from "./records.mjs";
import { panels } from "./panels.mjs";
import { connectHost } from "./host.mjs";

const base = () => ({ mm: 16, push: 0, height: null, yaw: null, pitch: null });
const decoded = (bytes) => new TextDecoder().decode(bytes);
const modes = el("modes");

function desk(state) {
  const { batch, config, active } = state;
  const mode = active.mode;
  for (const button of modes.querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
  }
  text("seed", "#" + active.seed);
  const params = [active.mm + " mm", "22 关节", "50 Hz 控制"];
  if (active.height != null) params.push(active.height + " cm");
  if (active.push) params.push("侧推 " + active.push + " N");
  if (active.yaw != null || active.pitch != null) params.push("指定姿态");
  text("params", params.join("  ·  "));
  const n = el("count").valueAsNumber;
  const count = Number.isInteger(n) && n > 0 && n <= 1024 ? n : 0;
  const paired = el("pair").checked;
  const error = count === 0 || config.seed + count - 1 > maxSeed;
  const pairLabel = paired
    ? labels[pairWith(mode)] + " + 当前策略，共 " + count * 2 + " 次"
    : "起始种子 " + config.seed;
  text("rangeLabel", error ? "请检查次数和种子范围" : pairLabel);
  el("rangeLabel").classList.toggle("fail", error);
  el("run").disabled = error || state.running || !state.ready;
  el("launch").hidden = state.running;
  el("busy").hidden = !state.running;
  el("setup").disabled = state.running;
  el("sessions").disabled = state.running;
  el("reduce").disabled = n <= 1;
  el("more").disabled = n >= 1024;
  el("batchName").innerHTML = title(batch) + " · " + batch.records.length + " 次" + icon("next");
  el("summary").innerHTML = batch.modes
    .map((m) => {
      const { wins, total, ratio } = totals(batch, m);
      return `<button class="score" data-mode="${m}" aria-pressed="${mode === m}" title="按相同落笔条件试用${labels[m]}">
      <span>${labels[m]}</span><span class="ratio">${wins} / ${total}</span><span class="pct">${ratio}</span><span class="bar"><i style="width:${total ? ratio : "0%"}"></i></span></button>`;
    })
    .join("");
  if (batch.modes.length === 2) {
    const { saved, lost, count: matched } = pairs(batch);
    text(
      "diff",
      matched
        ? `${matched} 对 · ${labels[batch.modes[1]]} 挽回 ${saved.size} 次，新增失败 ${lost.size} 次`
        : "两种策略使用同一批落笔条件",
    );
  } else {
    text("diff", `${batch.cfg.mm} mm · 起始 ${batch.seed} · ${batch.state}`);
  }
  const failures = faults(batch).toSorted(
    (a, b) => Number(b.seed === active.seed) - Number(a.seed === active.seed) || a.seed - b.seed,
  );
  text("failureCount", failures.length);
  const list = failures.slice(0, 3).map(
    (
      r,
    ) => `<button data-record="${batch.records.indexOf(r)}" title="回放${r.seed} 的${reasons[r.reason]}">
    <span class="caseid">#${r.seed}</span><span class="caption">${labels[r.mode]}</span><span class="fail">${reasons[r.reason]}</span>${icon("next")}</button>`,
  );
  el("recent").innerHTML =
    list.join("") ||
    `<p class="empty">${batch.records.length ? "已完成的模拟均通过。" : "还没有完成的模拟。"}</p>`;
}

function createWorkbench(profile, view, lead) {
  const builtIn = {
    id: 0,
    count: 128,
    modes: ["base", "early"],
    cfg: base(),
    seed: 845230,
    records: profile.records,
    state: "已结束",
  };
  const storage = historyStorage(profile.signature);
  const state = {
    config: { ...base(), seed: 845230 },
    active: jobs("early", 845241, base()),
    batch: builtIn,
    sessions: [builtIn, ...storage.read()],
    ready: false,
    running: false,
    stored: true,
    player: player(view),
    profile,
    engine: null,
    track: null,
    row: null,
    busy: new Map(),
  };
  const cache = new Map();
  function keep(options, track) {
    cache.delete(key(options));
    cache.set(key(options), track);
    if (cache.size > 12) cache.delete(cache.keys().next().value);
  }
  function problem(msg) {
    state.player.pause();
    notice("仿真中断 · " + msg);
    el("notice").setAttribute("role", "alert");
  }
  function updateFlag() {
    const { batch, active } = state;
    const inBatch =
      batch.modes.includes(active.mode) &&
      active.seed >= batch.seed &&
      active.seed < batch.seed + batch.count &&
      key(jobs(active.mode, active.seed, batch.cfg)) === key(active);
    el("choose").classList.toggle("preview", !inBatch);
    el("choose").title = inBatch ? "打开本批次实验记录" : "独立试转，未计入当前统计";
  }
  function preview(options, track) {
    if (!state.engine) return;
    state.engine.inspect(options, track, {
      progress: (t) => {
        if (t === state.track) state.player.refresh();
      },
      finish: (row, t) => {
        keep(options, t);
        if (t !== state.track) return;
        const recorded = state.row;
        state.row = row;
        state.player.refresh(row);
        if (el("modal").open) el("modal").dispatchEvent(new Event("record"));
        if (recorded && recorded.passed !== row.passed) {
          toast("本机复算结论与历史记录不同。原记录保留，画面显示本机结果。");
        }
      },
      error: problem,
    });
  }
  function show(options, prefs = {}, initial = null) {
    state.active = jobs(options.mode, options.seed, options);
    const id = key(options);
    const inQueue = state.busy.get(id);
    const calculated = cache.get(id);
    const expected = state.batch.records.find((r) => key(r) === id);
    const src = initial || inQueue || calculated || newTrack();
    state.track = src;
    // A previously cached seed can be submitted again. Only a replay may
    // read its previous outcome while a fresh computation is underway.
    state.row = src.last < 0 && (initial || inQueue) ? null : (calculated?.info ?? expected);
    if (!state.running)
      state.config = {
        ...state.config,
        mm: state.active.mm,
        push: state.active.push,
        height: state.active.height,
        yaw: state.active.yaw,
        pitch: state.active.pitch,
      };
    updateFlag();
    desk(state);
    state.player.load(src, state.row, prefs);
    if (!initial && !calculated && !inQueue) preview(state.active, src);
    if (calculated) keep(options, src);
  }
  function choose(mode) {
    if (!state.ready) return;
    const next = jobs(mode, state.active.seed, state.active);
    if (key(next) === key(state.active)) return;
    const record = state.batch.records.find((r) => key(r) === key(next));
    const at = state.player.position();
    const prefs = record?.floor != null ? { play: true } : { at: Math.min(11999, at), play: true };
    show(next, prefs);
  }
  function openRow(row, options = {}) {
    show(row, options);
    if (!el("viewport").classList.contains("wide"))
      el("viewport").scrollIntoView({ block: "nearest" });
  }
  function recordSession() {
    state.stored = storage.save(state.sessions);
    if (!state.stored) toast("浏览器未允许保存历史。关闭前请导出记录。");
  }
  function endBatch(status) {
    state.running = false;
    state.batch.state = status;
    state.busy.clear();
    state.progress.clear();
    el("pauseBatch").textContent = "暂停计算";
    recordSession();
    desk(state);
    document.title = "转笔工作台 · Unitree Dex5-S";
    if (status !== "已结束" && state.track.last < STEPS && !state.row) {
      state.player.pause();
      const last = state.batch.records.at(-1);
      if (last) show(last, { play: false });
      else {
        state.player.stopPartial();
        notice("本次计算已停止，未完成的样本未计入统计。");
      }
    }
  }
  function updateBatch() {
    const { batch, progress, paused } = state;
    const total = batch.count * batch.modes.length;
    const complete = batch.records.length;
    const steps = [...progress.values()].reduce((n, v) => n + v, 0);
    el("batchProgress").value = (steps / STEPS + complete) / total;
    text("worktext", `${paused ? "已暂停" : "模拟中"} · ${complete} / ${total}`);
    text(
      "queued",
      `${batch.cfg.mm} mm · ${batch.modes.map((m) => labels[m]).join(" / ")} · ${progress.size} 次计算中`,
    );
    document.title = `${complete}/${total} · 转笔工作台`;
  }
  function launch(config, count, policies) {
    if (!state.engine || state.running) return;
    const { seed, ...rest } = config;
    if (!Number.isInteger(count) || count < 1 || count > 1024 || seed + count - 1 > maxSeed) return;
    const cfg = jobs(policies[0], seed, rest);
    const batch = {
      id: Date.now(),
      cfg: { mm: cfg.mm, push: cfg.push, height: cfg.height, yaw: cfg.yaw, pitch: cfg.pitch },
      seed,
      count,
      modes: policies.toSorted((a, b) => Number(b === "base") - Number(a === "base")),
      state: "计算中",
      records: [],
    };
    const work = Array.from({ length: count }, (_, i) =>
      policies.map((m) => jobs(m, seed + i, cfg)),
    ).flat();
    state.config = { ...batch.cfg, seed };
    state.batch = batch;
    state.sessions = [builtIn, batch, ...state.sessions.slice(1, 8)];
    state.running = true;
    state.paused = false;
    state.progress = new Map();
    state.engine.cancelPreview();
    state.engine.run(work, {
      start(item, track) {
        state.busy.set(key(item), track);
        state.progress.set(key(item), 0);
        if (item === work[0]) show(item, { play: true }, track);
        updateBatch();
      },
      progress(item, track) {
        if (track === state.track) state.player.refresh();
        state.progress.set(key(item), track.last);
        updateBatch();
      },
      finish(item, result, track) {
        state.busy.delete(key(item));
        state.progress.delete(key(item));
        keep(item, track);
        batch.records.push(result);
        if (state.track === track) {
          state.row = result;
          state.player.refresh(result);
        }
        if (batch.records.length % 5 === 0) recordSession();
        updateBatch();
        desk(state);
        if (el("modal").open) el("modal").dispatchEvent(new Event("record"));
      },
      complete() {
        endBatch("已结束");
        toast("模拟完成 · " + batch.records.length + " 次，失败 " + faults(batch).length + " 次");
      },
      error(msg) {
        endBatch("已中断");
        problem(msg);
      },
    });
    if (window.innerWidth < 850) el("viewport").scrollIntoView({ block: "nearest" });
  }
  function appStart() {
    const mode = state.active.mode;
    const policyList = el("pair").checked ? ["base", mode === "base" ? "early" : mode] : [mode];
    if (mode !== "base" && policyList.length > 1) {
      // Schedule the selected policy first, but keep the original first in the comparison.
      const original = policyList[0];
      policyList[0] = mode;
      policyList[1] = original;
    }
    launch(state.config, el("count").valueAsNumber, policyList);
  }
  localForm(el("launch"), appStart);
  el("count").addEventListener("input", () => desk(state));
  el("reduce").addEventListener("click", () => {
    el("count").stepDown();
    desk(state);
  });
  el("more").addEventListener("click", () => {
    el("count").stepUp();
    desk(state);
  });
  el("pair").addEventListener("change", () => desk(state));
  for (const group of [modes, el("summary")])
    group.addEventListener("click", (e) => {
      const option = e.target.closest("button[data-mode]");
      if (!option) return;
      if (group === modes) choose(option.dataset.mode);
      else {
        const options = jobs(option.dataset.mode, state.active.seed, state.batch.cfg);
        const n =
          state.batch.records.find((row) => key(row) === key(options)) ||
          state.batch.records.find((row) => row.mode === option.dataset.mode);
        if (n) openRow(n);
      }
    });
  el("recent").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-record]");
    if (btn) openRow(state.batch.records[+btn.dataset.record], { play: true });
  });
  el("pauseBatch").addEventListener("click", () => {
    state.paused = state.engine.toggle();
    state.batch.state = state.paused ? "已暂停" : "计算中";
    text("pauseBatch", state.paused ? "继续计算" : "暂停计算");
    updateBatch();
  });
  el("stopBatch").addEventListener("click", () => {
    state.engine.stop();
    endBatch("已停止");
    toast("已停止，保留 " + state.batch.records.length + " 次完整结果。");
  });
  panels(state, {
    openRow,
    show,
    experiment(c) {
      state.config = c;
      show(jobs(state.active.mode, c.seed, c), { play: true });
    },
    switchBatch(b) {
      state.batch = b;
      state.config = { ...b.cfg, seed: b.seed };
      const first = b.id
        ? b.records[0]
        : b.records.find((r) => r.seed === 845241 && r.mode === "early");
      if (first) openRow(first);
      else desk(state);
    },
    reproduce(row) {
      launch(jobs(row.mode, row.seed, row), 1, [row.mode]);
    },
  });
  const clip = newTrack();
  clip.frames.set(new Float32Array(lead.buffer));
  clip.last = lead.byteLength / (STRIDE * 4) - 1;
  show(state.active, { at: 342, play: false }, clip);
  el("boot").hidden = true;
  window.addEventListener("pagehide", (e) => {
    if (e.persisted) return;
    if (state.running) storage.save(state.sessions);
    state.engine?.destroy();
  });
  return {
    state,
    ready(engine) {
      state.engine = engine;
      state.ready = true;
      desk(state);
      preview(state.active, state.track);
      if (
        !matchMedia("(prefers-reduced-motion: reduce)").matches &&
        !el("modal").open &&
        state.track === clip
      )
        state.player.resume();
      document.body.dataset.ready = "yes";
    },
  };
}

async function boot() {
  icons();
  if (!window.DecompressionStream || !window.WebAssembly)
    throw Error("请用支持 WebAssembly 和 gzip 解压的新版浏览器打开。");
  let deskApp;
  const [profileBytes, hand, lead] = await Promise.all([
    ...["profile", "hand", "lead"].map(asset),
    connectHost((reason) => {
      if (reason === "export") return toast("保存请求未获许可，请重新点击导出。");
      if (deskApp) deskApp.state.stored = false;
      toast("批次未保存，请在关闭前导出记录。");
    }),
  ]);
  const profile = JSON.parse(decoded(profileBytes));
  const view = viewer(el("surface"), profile.layout, hand, () =>
    deskApp?.state.player.invalidate(),
  );
  deskApp = createWorkbench(profile, view, lead);
  const [worker, wasm, scene, delta] = await Promise.all([
    asset("worker").then(decoded),
    asset("engine").then((b) => WebAssembly.compile(b)),
    asset("scene"),
    asset("delta"),
  ]);
  deskApp.ready(new Engine(worker, { wasm, scene, delta, params: profile.params }));
}
boot().catch((err) => {
  document.body.dataset.ready = "error";
  console.error(err);
  el("boot").hidden = true;
  notice("无法启动仿真 · " + err.message);
});
