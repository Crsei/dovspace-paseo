import { icon } from "./shell.mjs";
import { html } from "./catalog.mjs";
import { csvText } from "./csv.mjs";
import {
  dataState,
  dataTools,
  importAction,
  numeric,
  opsStyles,
  readLabel,
  readNumber,
  readUpload,
  selectField,
  stats,
  table,
  validNumber,
} from "./r4-r7-r9-data.mjs";

const fields = ["operation", "version", "environment", "duration_ms", "status"];
const example = [
  fields.join(","),
  "检索,v1,cpu-a,100,PASS",
  "检索,v2,cpu-a,40,PASS",
  "检索,v1,cpu-a,120,PASS",
  "检索,v2,cpu-a,60,PASS",
  "推送,v1,cpu-a,10,PASS",
  "推送,v2,cpu-a,150,PASS",
  "推送,v2,cpu-a,251,504",
].join("\n");
const guide =
  "必填 operation、duration_ms。可加 version 版本、environment 环境、status 状态（PASS、FAIL 或 HTTP 码）和 reason 原因。每行一次独立计时，环境名应含硬件、线程和配置。";
const metrics = { p95: "P95", p50: "中位数", sum: "累计耗时" };
function ms(n) {
  if (n == null) return "—";
  if (n > 0 && n < 0.001) return "<0.001";
  return Number(n.toFixed(3)).toLocaleString("en-US", { maximumFractionDigits: 3 });
}
const statusNames = ["失败", "通过", "未核对"];
const label = (n) => (n == null ? "—" : ms(n) + " ms");

export function parseProfile(text) {
  const csv = table(text, {
    operation: ["op", "name", "操作", "接口", "函数"],
    version: ["版本", "build", "revision"],
    environment: ["环境", "env", "host"],
    duration_ms: ["耗时ms", "耗时毫秒", "ms", "latency_ms", "elapsed_ms"],
    status: ["状态", "ok", "result"],
    excluded: ["已排除"],
    reason: ["原因", "失败原因", "error", "error_message"],
  });
  csv.require("operation", "duration_ms");
  if (csv.rows.length > 50000) throw Error("本次分析请控制在 50,000 条记录以内，可按环境拆分。");
  const records = csv.rows.map((r) => {
    const id = readLabel(r, "operation", 110);
    const version = csv.has("version") ? readLabel(r, "version", 64) : "未标版本";
    const env = csv.has("environment") ? readLabel(r, "environment") : "未标环境";
    const t = readNumber(r, "duration_ms", 0, 86400000, false);
    if (t > 0 && t < 1e-6) throw Error(`第 ${r.line} 行小于百万分之一毫秒，请核对时间单位。`);
    const raw = r.status?.toUpperCase();
    let status = 2;
    if (["1", "OK", "PASS", "TRUE", "通过"].includes(raw) || /^[23]\d\d$/.test(raw)) status = 1;
    else if (
      ["0", "FAIL", "ERROR", "FALSE", "TIMEOUT", "失败"].includes(raw) ||
      /^[45]\d\d$/.test(raw)
    )
      status = 0;
    else if (raw && !["UNKNOWN", "未核对"].includes(raw))
      throw Error(`第 ${r.line} 行 status 无法识别，使用 PASS、FAIL 或 2xx 至 5xx 状态码。`);
    if (csv.has("excluded") && !["0", "1"].includes(r.excluded))
      throw Error(`第 ${r.line} 行 excluded 需为 0 或 1。`);
    const reason = r.reason ? readLabel(r, "reason", 240) : "";
    return [id, version, env, t, status, r.excluded === "1", r.status, reason];
  });
  return { ...pack(records), omitted: records.flatMap((r, i) => (r[5] ? [i] : [])) };
}

// Repeated labels shared across samples are stored once in the project's snapshot.
function pack(records) {
  const ops = [],
    versions = [],
    envs = [];
  function code(list, name, cap) {
    let index = list.indexOf(name);
    if (index < 0) index = list.push(name) - 1;
    if (index >= cap) throw Error("同一文件支持 300 个操作、80 个版本和 80 种环境，请拆分后导入。");
    return index;
  }
  const data = records.map(([op, ver, env, time, status]) => [
    code(ops, op, 300),
    code(versions, ver, 80),
    code(envs, env, 80),
    time,
    status,
  ]);
  const notes = {};
  records.forEach((row, i) => {
    const [, , , , , , raw, reason] = row;
    if (reason || (raw && !["PASS", "FAIL", "UNKNOWN"].includes(raw)))
      notes[i] = [raw || "", reason || ""];
  });
  return { ops, versions, envs, data, notes };
}
function demo() {
  const requests = ["订单检索", "库存查询", "折扣计算", "地址校验", "确认支付", "同步账单"];
  const base = [127, 109, 47, 36, 96, 72],
    next = [65, 149, 33, 39, 92, 82];
  const data = [];
  for (let i = 0; i < 24; i++) {
    requests.forEach((op, id) => {
      for (const version of [0, 1]) {
        const factor = 0.82 + ((i * 17 + id * 5 + version * 11) % 19) / 50;
        const spike = i % 11 === 6 && id === 1 && version === 1 ? 88 : 0;
        const failed = i === 13 && id === 4 && version === 1;
        const t = (version ? next : base)[id] * factor + spike;
        data.push([
          op,
          version ? "v2" : "v1",
          "同机样例",
          +t.toFixed(2),
          failed ? 0 : 1,
          false,
          failed ? "504" : "",
          failed ? "支付网关超时" : "",
        ]);
      }
    });
  }
  return pack(data);
}

function releases(input, environment) {
  const versions = new Set();
  for (const [, v, e] of input.data) if (e === environment) versions.add(v);
  return [...versions];
}
function chooseEnvironment(s, env) {
  const versions = releases(s.profile, env);
  s.env = env;
  s.baseline = versions[0];
  s.candidate = versions.at(-1);
  s.picked = null;
  s.filtered = "all";
  s.samplePage = 0;
}
function replace(s, profile, source) {
  s.source = source;
  s.profile = profile;
  s.excluded = profile.omitted ?? [];
  delete profile.omitted;
  s.playing = false;
  s.bench = null;
  s.own = true;
  s.issue = "";
  chooseEnvironment(s, 0);
}

export function profileState() {
  const s = {
    caseIndex: 3,
    ...dataState("订单 API · 合成采样"),
    budget: 2500,
    limit: 120,
    metric: "p95",
    repeats: 5,
    volume: 10000,
    rounds: 5,
  };
  replace(s, demo(), s.source);
  s.own = false;
  return s;
}
export function percentile(sorted, p) {
  if (!sorted.length) return null;
  const at = (sorted.length - 1) * p,
    lower = Math.floor(at),
    rest = at - lower;
  return sorted[lower] * (1 - rest) + sorted[Math.ceil(at)] * rest;
}
function summary(samples) {
  const active = samples.filter((r) => !r.skip);
  const ok = active.filter((r) => r.status !== 0);
  const times = ok.map((r) => r.t).sort((x, y) => x - y);
  const count = times.length,
    failed = active.length - count;
  const unknown = ok.filter((r) => r.status === 2).length;
  return {
    samples,
    count,
    failed,
    unknown,
    skipped: samples.length - active.length,
    p50: percentile(times, 0.5),
    p95: percentile(times, 0.95),
    sum: count ? times.reduce((x, y) => x + y, 0) : null,
    max: times.at(-1) ?? null,
  };
}

// p50 and p95 use linear interpolation between neighbouring observations.
// See NumPy percentile(method="linear"). Percentiles of different groups
// are never averaged into a whole-population percentile.
function blocker(s, current, reference) {
  if (s.baseline === s.candidate) return "仅单版";
  if (s.profile.envs[s.env] === "未标环境") return "环境未知";
  if (!current.samples.length || !reference.samples.length) return "缺同组记录";
  if (current.failed || reference.failed) return "存在失败";
  if (current.unknown || reference.unknown) return "状态未知";
  if (current.skipped || reference.skipped) return "存在排除";
  if (!reference.p50 || !current.p50) return "中位数为零";
  if (!Number.isFinite(reference.p50 / current.p50)) return "精度不足";
  return "";
}
export function analyze(s) {
  const { data, ops } = s.profile;
  const selected = new Set(s.excluded);
  const groups = new Map(),
    totals = [];
  data.forEach(([id, v, env, t, status], index) => {
    if (env !== s.env || (v !== s.candidate && v !== s.baseline)) return;
    if (!groups.has(id)) groups.set(id, { id, name: ops[id], next: [], base: [] });
    const point = { index, t, status, skip: selected.has(index) };
    if (v === s.candidate) {
      groups.get(id).next.push(point);
      totals.push(point);
    } else groups.get(id).base.push(point);
  });
  const all = summary(totals);
  const list = [...groups.values()]
    .map(({ id, name, next, base }) => {
      const current = summary(next),
        reference = summary(base);
      const problem = blocker(s, current, reference);
      const speed = problem ? null : reference.p50 / current.p50;
      return { id, name, current, reference, problem, speed };
    })
    .sort((a, b) => (b.current[s.metric] ?? -1) - (a.current[s.metric] ?? -1) || a.id - b.id);
  const focus = list.find((row) => row.id === s.picked) ?? list[0];
  const over = list.filter((row) => row.current.p95 != null && row.current.p95 > s.limit);
  const requestCost =
    list.reduce((total, { current }) => total + (current.p50 ?? 0), 0) * s.repeats;
  return { all, list, focus, over, requestCost };
}

// Microbenchmark two implementations of the same read-only order filter.
// Measure the whole operation (including creation of the lookup Set) and
// use repeated invocations to reduce sensitivity to the browser clock step.
const byArray = (ids, blocked) => ids.filter((id) => !blocked.includes(id));
const bySet = (ids, blocked) => {
  const lookup = new Set(blocked);
  return ids.filter((id) => !lookup.has(id));
};
function measure(run, ids, blocked) {
  const then = performance.now();
  let spent = 0,
    result,
    cycles = 0;
  do {
    result = run(ids, blocked);
    cycles++;
    spent = performance.now() - then;
  } while (spent < 3 && cycles < 300);
  return { spent: spent / cycles, result };
}
function measurePair(batch) {
  const sizes = [32, 128, 512];
  const step = batch.data.length / 2;
  const width = sizes[step % sizes.length];
  const ids = Array.from({ length: batch.volume }, (_, n) => (859 * n + 71) % 4093);
  const blocked = Array.from({ length: width }, (_, i) => (5 + 31 * i) % 4093);
  const order = step % 2 ? [bySet, byArray] : [byArray, bySet];
  if (step < sizes.length) for (const fn of order) fn(ids, blocked);
  const measured = order.map((fn) => measure(fn, ids, blocked));
  if (step % 2) measured.reverse();
  const [a, b] = measured.map((r) => r.result);
  const same = a.length === b.length && a.every((x, i) => x === b[i]);
  measured.forEach(({ spent }, i) =>
    batch.data.push([
      `过滤 ${width} 个 ID`,
      i ? "Set" : "Array",
      "同页实测",
      Number(spent.toFixed(6)),
      Number(same),
    ]),
  );
}

export function changeProfile(s, k, v) {
  if (k === "tick" && s.bench && s.playing) {
    measurePair(s.bench);
    if (s.bench.data.length === s.bench.rounds * 6) {
      const { volume, rounds, data } = s.bench;
      replace(s, pack(data), `浏览器实测 · ${volume} 条 × ${rounds} 轮`);
    }
    return;
  }
  if (k === "bench") {
    if (!s.bench) s.bench = { data: [], rounds: s.rounds, volume: s.volume };
    s.playing = !s.playing;
    return;
  }
  if (k === "abort-bench") {
    s.playing = false;
    s.bench = null;
    return;
  }
  if (s.bench) return;
  if (
    importAction(s, k, v, example, (text) =>
      replace(s, parseProfile(text), k === "op-import" ? "本地 CSV" : "粘贴记录"),
    )
  )
    return;
  const n = Number(v);
  if (["repeats", "limit", "budget", "volume", "rounds"].includes(k)) {
    const [min, max] = {
      repeats: [1, 1000],
      limit: [0, 86400000],
      budget: [1, 1e9],
      volume: [1000, 30000],
      rounds: [1, 60],
    }[k];
    if (!validNumber(v, min, max, k !== "limit"))
      s.issue = `输入范围 ${min} 至 ${max}，请重新填写。`;
    else s[k] = n;
    return;
  }
  if (["env", "baseline", "candidate", "metric", "pick", "hottest"].includes(k))
    selectScope(s, k, v, n);
  else browse(s, k, v, n);
}
function selectScope(s, k, v, n) {
  if (k === "env" && s.profile.envs[n] !== undefined) chooseEnvironment(s, n);
  if ((k === "baseline" || k === "candidate") && releases(s.profile, s.env).includes(n)) {
    const other = k === "baseline" ? "candidate" : "baseline";
    if (s[other] === n) s[other] = s[k];
    s[k] = n;
  }
  if (k === "metric" && Object.hasOwn(metrics, v)) s.metric = v;
  if (k === "pick" && Number.isInteger(n) && s.profile.ops[n] !== undefined) s.picked = n;
  if (k === "hottest") s.picked = null;
  if (k !== "metric") s.filtered = "all";
  s.samplePage = 0;
}
function browse(s, k, v, n) {
  if (k === "overrun") {
    s.picked = analyze(s).over[0]?.id ?? null;
    s.filtered = "slow";
  }
  if (k === "failures") {
    s.picked = analyze(s).list.find((g) => g.current.failed)?.id ?? null;
    s.filtered = "failed";
  }
  if (k === "filtered" && ["all", "failed", "slow", "skipped"].includes(v)) s.filtered = v;
  if (k === "page" && validNumber(v, 0, 50000)) {
    s.samplePage = n;
    return;
  }
  if (k === "exclude" && s.profile.data[n]) {
    const i = s.excluded.indexOf(n);
    if (i === -1) s.excluded.push(n);
    else s.excluded.splice(i, 1);
    return;
  }
  if (k === "undo-exclude") s.excluded = [];

  s.samplePage = 0;
}

const statusText = (r) => (r.skip ? "已排除" : statusNames[r.status]);
const speedText = (g) => g.problem || g.speed.toFixed(2) + "×";
function limitResult(g, limit) {
  if (g.current.p95 == null) return "待补";
  return g.current.p95 > limit ? "超线" : "线内";
}
export function profileCsv(s) {
  const model = analyze(s);
  const { versions, envs } = s.profile;
  const data = model.list.map((g) =>
    [
      envs[s.env],
      versions[s.candidate],
      s.baseline === s.candidate ? "" : versions[s.baseline],
      g.name,
      g.current.count,
      g.current.failed,
      g.current.skipped,
      g.current.unknown,
      g.current.p50,
      g.current.p95,
      g.current.max,
      g.current.sum,
      g.reference.p50,
      g.reference.p95,
      g.speed,
      g.problem,
      s.limit,
      limitResult(g, s.limit),
      s.repeats,
      g.current.p50 == null ? null : g.current.p50 * s.repeats,
      s.budget,
      s.budget - model.requestCost,
    ].map((x) => (typeof x === "number" ? Number(x.toFixed(6)) : x)),
  );
  return {
    name: "profile-report.csv",
    text: csvText([
      [
        "环境",
        "候选",
        "基线",
        "操作",
        "纳入次数",
        "失败次数",
        "已排除次数",
        "状态未知次数",
        "P50_ms",
        "P95_ms",
        "最大_ms",
        "累计_ms",
        "基线P50_ms",
        "基线P95_ms",
        "P50倍率",
        "比较限制",
        "阈值_ms",
        "P95状态",
        "重测轮数",
        "重测估计_ms",
        "预算_ms",
        "整组剩余_ms",
      ],
      ...data,
    ]),
    help: "当前环境下基线及候选的汇总。失败与排除项单列。复测估计为候选中位数乘重测轮数。",
  };
}
function diagnostics(s, r) {
  const [code, reason] = s.profile.notes[r.index] ?? [];
  return (
    html(statusText(r) + (code ? " · " + code : "")) +
    (reason ? `<small class="p4-reason">${html(reason)}</small>` : "")
  );
}
export function rawCsv(s) {
  const { ops, versions, envs, data, notes } = s.profile;
  const excluded = new Set(s.excluded);
  const hasReasons = Object.values(notes).some(([, reason]) => reason);
  const head = [...fields, "excluded"];
  if (hasReasons) head.push("reason");
  const failures = [];
  const rows = data.map(([op, v, e, t, status], i) => {
    const [code, reason] = notes[i] ?? [];
    const row = [
      ops[op],
      versions[v],
      envs[e],
      t,
      code || ["FAIL", "PASS", "UNKNOWN"][status],
      Number(excluded.has(i)),
    ];
    if (hasReasons) row.push(reason || "");
    if (status === 0) failures.push([i + 1, ...row]);
    return row;
  });
  const files = [
    {
      name: "profile-samples.csv",
      label: "逐次采样 CSV",
      text: csvText([head, ...rows]),
      help: "保留各版原始计时和状态码。excluded 为 1 表示在本次分析中排除。",
    },
  ];
  if (failures.length)
    files.push({
      name: "profile-failures.csv",
      label: "失败明细 CSV",
      text: csvText([["sample", ...head], ...failures]),
      help: "全批次失败记录，含排除项。sample 为原批次中的计时序号。",
    });
  return files;
}

export const profileUpload = (files, key, s) => {
  if (key !== "profile" || s.bench || s.caseIndex !== 3) throw Error("请先结束计时。");
  return readUpload(files, parseProfile, "op-import", "已读取本地耗时数据");
};

function comparePanel(s) {
  const { versions, envs } = s.profile;
  const opts = releases(s.profile, s.env).map((i) => [i, versions[i]]);
  return `<section class="ed-group"><h3>比较范围</h3>
  ${selectField(
    "env",
    "测量环境",
    s.env,
    envs.map((n, i) => [i, n]),
  )}
  ${opts.length > 1 ? selectField("baseline", "基线", s.baseline, opts) : ""}
  ${selectField("candidate", opts.length > 1 ? "候选" : "单版分析", s.candidate, opts)}
  <p class="sub">${opts.length > 1 ? "仅同一环境配对。" : "缺同环境的另一版，仅看本组。"}${envs.length > 1 ? `共 ${envs.length} 种环境。` : ""}</p></section>`;
}
function controls(s, { over, list, all, requestCost }) {
  const left =
    comparePanel(s) +
    `<section class="ed-group"><h3>快速定位</h3>
  <button data-act="hottest" class="ed-row">${metrics[s.metric]}最高</button>
  <button data-act="overrun" class="ed-row" ${over.length ? "" : "disabled"}>超线操作<small>${over.length}</small></button>
  <button data-act="failures" class="ed-row" ${all.failed ? "" : "disabled"}>失败记录<small>${all.failed}</small></button>
  <p class="sub">当前 ${list.length} 个操作 · ${all.samples.length} 次候选计时</p>
  ${s.excluded.length ? `<button data-act="undo-exclude">恢复 ${s.excluded.length} 条排除记录</button>` : ""}
 </section>`;
  const complete = list.every((g) => g.current.p50 != null);
  const delta = s.budget - requestCost;
  const right = `<section class="ed-group">
   <h3>延迟目标</h3>${numeric("limit", "P95 上限 (ms)", s.limit, 0, 86400000, "any")}
   <span class="${over.length ? "warn" : "sub"}">${over.length} 个操作超线</span></section>
   <section class="ed-group"><h3>复测预算</h3>
   ${numeric("repeats", "每项重测次数", s.repeats, 1, 1000)}
   ${numeric("budget", "总预算 (ms)", s.budget, 1, 1e9)}
   <p>计时估计 ${label(requestCost)}</p><span class="${delta < 0 ? "bad" : "good"}">${delta < 0 ? "超出" : "剩余"} ${label(Math.abs(delta))}</span>
   <span class="sub">已知中位数 × 次数。${complete ? "只估计被测代码时间。" : "缺测项未计入。"}</span></section>`;
  return { left, right };
}
function timeTest(s) {
  const active = s.bench;
  const state = s.playing ? "暂停" : "继续";
  return `<section class="p4-test"><div class="op-grip">
 <span><strong>本机计时</strong> <span class="sub">Array 与 Set · 订单过滤</span></span>
 <button class="primary" data-act="bench">${icon(s.playing ? "pause" : "play")}${active ? state : "运行实测"}</button>
 </div>
 ${
   active
     ? `<div class="op-row"><progress max="${active.rounds * 6}" value="${active.data.length}"></progress>
 <span aria-live="polite">${active.data.length / 2} / ${active.rounds * 3} 组</span><button data-act="abort-bench">取消实测</button></div>
 <p class="sub">${s.playing ? "交错运行中" : "计时已暂停"} · 下方保留上一批结果。</p>`
     : ""
 }
 <details><summary>${s.volume.toLocaleString("en-US")} 条订单 · 三档名单 · 各 ${s.rounds} 轮</summary>
 <fieldset class="op-grid" ${active ? "disabled" : ""}>${numeric("volume", "每轮订单数", s.volume, 1000, 30000)}${numeric("rounds", "每档轮数", s.rounds, 1, 60)}</fieldset>
 <p>对同一组合成编号分别用 includes 和 Set.has 过滤。轮换先后顺序，预热后用 performance.now 计时，含建表。短调用重复至累计至少 3 ms 或 300 次，取单次均值。逐项比对输出。</p>
 <p>完成后会替换当前数据，可撤销。浏览器负载会影响结果。</p></details></section>`;
}
function groupsPlot(s, { list, focus }) {
  const high = Math.max(
    0.001,
    ...list.flatMap((row) => [row.current[s.metric] ?? 0, row.reference[s.metric] ?? 0]),
  );
  const bars = list
    .map((g) => {
      const value = g.current[s.metric],
        ref = g.reference[s.metric];
      const scaled = (num) => (100 * num) / high;
      const color = g.speed != null && g.speed < 1 ? "warn" : "sub";
      return `<button class="p4-op" data-act="pick" data-val="${g.id}" aria-pressed="${focus.id === g.id}">
    <span>${html(g.name)}</span><span class="p4-track" aria-hidden="true">
    <i style="width:${scaled(value)}%"></i>${s.metric !== "sum" && ref !== null && s.profile.envs[s.env] !== "未标环境" ? `<b style="left:${scaled(ref)}%"></b>` : ""}</span>
    <span class="${s.metric === "p95" && value > s.limit ? "bad" : ""}">${ms(value)}</span>
    <span class="${g.current.failed ? "bad" : color}">${speedText(g)}</span>
   </button>`;
    })
    .join("");
  return `<div class="op-grip"><h3>耗时分布</h3><div class="wb-segment" role="group" aria-label="排序指标">
    ${Object.entries(metrics)
      .map(
        ([k, n]) =>
          `<button data-act="metric" data-val="${k}" aria-pressed="${s.metric === k}">${n}</button>`,
      )
      .join("")}
 </div></div>
 <div class="p4-hist"><div class="p4-op sub"><span>操作</span><span>候选${s.metric === "sum" || s.baseline === s.candidate || s.profile.envs[s.env] === "未标环境" ? "" : " · 竖线为基线"}</span><span>ms</span><span>P50 倍率</span></div>
 <div class="op-scroll">${bars}</div></div>`;
}
function rowsPanel(s, { focus: g }) {
  const list = g.current.samples.filter(
    (r) =>
      s.filtered === "all" ||
      (s.filtered === "skipped"
        ? r.skip
        : !r.skip && (s.filtered === "failed" ? r.status === 0 : r.status !== 0 && r.t > s.limit)),
  );
  const pages = Math.max(1, Math.ceil(list.length / 8));
  const page = Math.min(s.samplePage, pages - 1);
  const main = list.slice(8 * page, 8 * page + 8);
  const lines = main
    .map(
      (r) => `<tr><td>#${r.index + 1}</td><td class="${r.t > s.limit ? "warn" : ""}">${ms(r.t)}</td>
  <td class="${!r.skip && r.status === 0 ? "bad" : ""}">${diagnostics(s, r)}</td>
  <td><button data-act="exclude" data-val="${r.index}" aria-label="${r.skip ? "恢复" : "排除"}第 ${r.index + 1} 次计时">${r.skip ? "恢复" : "排除"}</button></td></tr>`,
    )
    .join("");
  return `<section class="stack p4-detail">
 <div class="op-grip"><b>${html(g.name)} · ${g.current.samples.length} 次</b>
 <select data-act="filtered" aria-label="筛选计时">${[
   ["all", "全部候选"],
   ["failed", "失败"],
   ["slow", "超过阈值"],
   ["skipped", "已排除"],
 ]
   .map(([k, n]) => `<option value="${k}" ${s.filtered === k ? "selected" : ""}>${n}</option>`)
   .join("")}</select></div>
 <div class="sub">基线 P95 ${label(g.reference.p95)} · 候选 ${label(g.current.p95)} · 峰值 ${label(g.current.max)} · 排除 ${g.current.skipped} 次</div>
 ${lines ? `<div class="op-scroll"><table><thead><tr><th>序号</th><th>耗时 ms</th><th>状态</th><th>分析</th></tr></thead><tbody>${lines}</tbody></table></div>` : `<p class="sub">没有匹配的计时。</p>`}
 ${pages > 1 ? `<div class="op-grip"><button data-act="page" data-val="${page - 1}" ${page ? "" : "disabled"}>上一页</button><span class="sub">${page + 1} / ${pages}</span><button data-act="page" data-val="${page + 1}" ${page + 1 === pages ? "disabled" : ""}>下一页</button></div>` : ""}
 </section>`;
}
function severity({ all, over }, priority) {
  if (all.failed || !priority) return "bad";
  return over.length || all.unknown ? "warn" : "info";
}
export function profileView(s) {
  const model = analyze(s),
    { all, over, list, focus: g, requestCost } = model;
  const { envs, versions } = s.profile;
  const ref = versions[s.baseline],
    next = versions[s.candidate],
    env = envs[s.env];
  const priority = list.find((entry) => entry.current.count > 0);
  const verdict = `${next} · ${priority ? priority.name + " 的 " + metrics[s.metric] + " 最高，" + label(priority.current[s.metric]) : "没有可计时的有效记录"}。${all.failed ? "另有 " + all.failed + " 次失败。" : ""}${s.excluded.length ? "整批已排除 " + s.excluded.length + " 次。" : ""}${all.unknown ? "有未核对记录。" : ""}`;
  const collect = `${g.name} · 基线中位数 ${label(g.reference.p50)}，候选 ${label(g.current.p50)}。${g.problem || "P50 倍率 " + speedText(g)}。`;
  const conditions = `${s.source} · ${env} · ${ref === next ? next : ref + " → " + next}`;
  const { left, right } = controls(s, model);
  return {
    html: `<div class="stack p4-main">${s.bench ? "" : dataTools(s, "profile", example, guide)}${timeTest(s)}
   <fieldset class="p4-analysis stack" ${s.bench ? "disabled" : ""}>
   ${stats([
     ["有效计时", all.count + " / " + all.samples.length],
     ["整体 P95", label(all.p95)],
     ["超线操作", over.length + " / " + list.length, over.length ? "warn" : ""],
     ["失败", all.failed + " 次", all.failed ? "bad" : ""],
   ])}
   ${groupsPlot(s, model)}${rowsPanel(s, model)}</fieldset></div>`,
    left: s.bench
      ? `<div class="ed-group"><h3>测量中</h3><p class="sub">运行结束后可查看本次计时。</p></div>`
      : left,
    right: s.bench
      ? `<div class="ed-group"><h3>测量范围</h3><p>每轮 ${s.volume} 条编号，分别过滤 32、128、512 个 ID。</p></div>`
      : right,
    verdict,
    tone: severity(model, priority),
    facts: [
      ["当前操作", g.name],
      ["P95 延迟", label(g.current.p95)],
      ["P50 倍率", speedText(g)],
      [
        "复测预算差",
        requestCost > s.budget
          ? "超出 " + label(requestCost - s.budget)
          : "剩余 " + label(s.budget - requestCost),
      ],
    ],
    evidence: `<div class="stack"><b>${html(conditions)}</b>
    <p>${html(collect)}</p><p>失败与手动排除记录不参加耗时统计。缺状态时仍显示耗时，倍率留空。P95 为排序后第 (n−1) × 0.95 位的线性插值，从 0 起计。小样本的高分位易受单次测量影响。</p>
    <p>倍率 = 基线 P50 ÷ 候选 P50。要求操作名和已知环境相同，两版均通过检查且没有排除记录。HTTP 状态码不验证响应内容。累计耗时为各次计时之和，可能包含并行重叠。</p>
    <p>${html(guide)}</p>
    ${s.excluded.length ? `<p>手动排除的计时序号：${s.excluded.map((i) => i + 1).join("、")}</p>` : ""}</div>`,
    handoff: [
      conditions,
      verdict,
      collect,
      `延迟阈值 ${s.limit} ms。${over.length ? "优先排查 " + over.map((r) => r.name).join("、") : "当前没有超线操作"}。`,
      `每项复测 ${s.repeats} 次，已知候选计时估计 ${label(requestCost)}，预算 ${label(s.budget)}。${requestCost > s.budget ? "需要调整轮数或预算。" : ""}`,
      "请保留逐次采样，核对失败项和排除项。",
    ].join("\n"),
  };
}

export const profileStyles =
  opsStyles(4) +
  `
 .p4-main .p4-test{border:1px solid var(--line);border-radius:9px;padding:10px 12px;display:grid;gap:6px}
 .p4-main .p4-test details{font-size:12px;color:var(--muted);padding:0;border:none}
 .p4-test p{margin:6px 0 0}.p4-test progress{flex:1;min-width:70px}
 .p4-detail .op-scroll {max-height:none}
 .p4-reason{display:block;white-space:normal;max-width:210px;overflow-wrap:anywhere;font-size:12px}
 .p4-main .p4-hist .op-scroll{max-height:395px}
 .p4-analysis,.p4-main .op-grid {padding:0;border:none;min-width:0;margin:0}
 .p4-main .p4-op {display:grid;align-items:center;gap:10px;grid-template-columns:minmax(78px,1fr) minmax(82px,2.1fr) minmax(67px,0.8fr) minmax(72px,0.8fr);text-align:left;
 width:100%;padding:9px 7px;border:0;border-radius:6px;min-height:33px}
 .p4-op span:nth-last-child(-n+2){text-align:right;font-variant-numeric:tabular-nums}
 .p4-track{height:7px;background:var(--soft);border-radius:3px;position:relative}
 .p4-track i,.p4-track b{position:absolute;top:0;left:0;width:2px;height:100%;border-radius:3px;background:var(--muted)}
 .p4-main .p4-op[aria-pressed="true"]{background:var(--blue-tint)}
 .p4-main .p4-op[aria-pressed="true"] .p4-track i{background:var(--blue)}
 .p4-track b{top:-4px;height:15px;background:var(--ink);transform:translateX(-1px)}
 .p4-detail{border-top:1px solid var(--line);padding:13px 0 0}
 .p4-detail td:last-child,.p4-detail th:last-child{text-align:right}
 @container work (max-width:395px){
   .p4-main .p4-op{grid-template-columns:minmax(60px,1fr) minmax(52px,1fr) minmax(60px,1fr);font-size:12px;gap:5px}
   .p4-op .p4-track{grid-row:2;grid-column:1/-1;margin:4px 0 2px}
   .p4-main .p4-op.sub span:nth-child(2){display:none}
 }
`;
