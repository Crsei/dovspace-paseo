import { icon } from "./shell.mjs";
import { csvText } from "./csv.mjs";
import {
  dataState,
  dataTools,
  importAction,
  numeric,
  opsStyles,
  readUpload,
  selectField,
  stats,
  table,
  validNumber,
} from "./r4-r7-r9-data.mjs";

const example = `date,open,close,signal
2025-04-14,100,101,1
2025-04-15,102,104,1
2025-04-16,104,107,0
2025-04-17,106,109,1
2025-04-18,110,98,0
2025-04-21,99,102,1`;
const guide =
  "单标的日线按日期升序。date、open、close 为交易日、开盘价、收盘价，至少 0.01，最多四位小数。可选 signal 表示收盘后目标，1 持仓、0 空仓。";
const strategies = { sma: "双均线", signal: "外部信号", hold: "持有对照" };
const labels = { buy: "买入", sell: "卖出", reject: "资金不足", none: "无成交" };
const fmt = (amount) =>
  (amount / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const quote = (ticks) => String(ticks / 10000);
const amount = (n) => (n == null ? "" : (n / 100).toFixed(2));
const pct = (v) => (v * 100).toFixed(2) + "%";
const signed = (n) => (n > 0 ? "+" + fmt(n) : fmt(n));

const allFees = (r) => r.totalFee + r.totalSlip;
const signalText = (target) => (target === null ? "预热" : ["空仓", "持仓"][target]);

function parseDate(text, line) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(
    text
      .replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3")
      .replace(/^(\d{4})\/(\d{2})\/(\d{2})$/, "$1-$2-$3"),
  );
  if (match) {
    const value = match.slice(1).join("-");
    const date = new Date(value + "T00:00:00Z");
    if (Number.isFinite(date.getTime()) && date.toISOString().startsWith(value)) return value;
  }
  throw Error(`第 ${line} 行日期无效，请用 YYYY-MM-DD。`);
}
function parseQuote(text, line) {
  const trimmed = text.replace(/(\.\d*?)0+$/, "$1");
  if (!/^\d{1,6}(\.\d{0,4})?$/.test(trimmed) || !(Number(trimmed) >= 0.01))
    throw Error(`第 ${line} 行价格支持 0.01 至 999999.9999，最多四位小数。`);
  return Math.round(Number(trimmed) * 10000);
}
export function parseBars(source) {
  const csv = table(source, {
    date: ["交易日", "日期", "trade_date"],
    open: ["开盘", "开盘价"],
    close: ["收盘", "收盘价"],
    signal: ["信号", "目标仓位"],
  });
  csv.require("date", "open", "close");
  if (csv.rows.length < 2 || csv.rows.length > 12000)
    throw Error("单次回测需要 2 至 12,000 条日线。");
  let previous = "";
  return csv.rows.map((row) => {
    const date = parseDate(row.date, row.line);
    if (date <= previous) throw Error(`第 ${row.line} 行日期重复或倒序，请按日期升序排列。`);
    previous = date;
    if (csv.has("signal") && !["0", "1"].includes(row.signal))
      throw Error(`第 ${row.line} 行 signal 需为 0 或 1，缺失时请补齐或去掉整列。`);
    return [
      date,
      parseQuote(row.open, row.line),
      parseQuote(row.close, row.line),
      csv.has("signal") ? Number(row.signal) : null,
    ];
  });
}

// Synthetic sessions, with no quotes fetched or orders routed to a broker.
function demo() {
  const bars = [];
  let prior = 960000;
  for (let i = 0; bars.length < 80; i++) {
    const day = new Date(Date.UTC(2025, 0, i + 6));
    if (day.getUTCDay() % 6 === 0) continue;
    const n = bars.length;
    const open = prior + Math.round(19000 * Math.sin(n * 1.3));
    const close = Math.round(
      (96 + n * 0.07 + 6 * Math.sin(n * 0.36) + 2.2 * Math.sin(n * 0.91) + 3 * Math.cos(n * 0.15)) *
        10000,
    );
    bars.push([day.toISOString().slice(0, 10), open, close, null]);
    prior = close;
  }
  return bars;
}
export function seriesState() {
  const bars = demo();
  return {
    ...dataState("合成日线 · 80 日"),
    caseIndex: 4,
    bars,
    edits: {},
    stride: 1,
    strategy: "sma",
    capital: 10000,
    units: 50,
    fast: 3,
    slow: 8,
    commission: 5,
    slippage: 2,
    from: 0,
    until: bars.length - 1,
    step: bars.length - 1,
    playing: false,
    compare: true,
    filter: "all",
    ledgerPage: 0,
  };
}

function tradeValue(ticks, units) {
  return Math.round((ticks * units) / 100);
}
function charge(gross, basisPoints) {
  // Use hundredths of a basis point, then round each charge to whole cents.
  const rate = Math.round(basisPoints * 100),
    product = gross * rate;
  if (Number.isSafeInteger(product)) return Math.round(product / 1000000);
  return Number((BigInt(gross) * BigInt(rate) + 500000n) / 1000000n);
}

function orderSide(target, entry) {
  if (target === null || Number(!!entry) === target) return "none";
  return target === 1 ? "buy" : "sell";
}
function targetAtClose(strategy, signal, fast, slow) {
  if (strategy === "hold") return 1;
  if (strategy === "signal") return signal;
  return slow == null ? null : Number(fast > slow);
}
function executeOpen(s, account, open, i, next) {
  const gross = tradeValue(open, s.units);
  const intended = orderSide(next, account.entry);
  const fee = charge(gross, s.commission);
  const slip = charge(gross, s.slippage);
  const paid = gross + fee + slip;
  const log = { fee: 0, slip: 0, net: null, pair: null, trade: intended, rejection: 0 };
  if (intended === "none") return log;
  if (intended === "buy") {
    if (paid > account.cash) {
      account.rejected++;
      return { ...log, trade: "reject", rejection: paid - account.cash };
    }
    account.entry = { i, paid };
    account.cash -= paid;
  } else {
    log.pair = account.entry.i;
    const proceeds = gross - fee - slip;
    const net = proceeds - account.entry.paid;
    log.net = net;
    account.cash += proceeds;
    account.realized += net;
    if (net > 0) account.wins++;
    if (net < 0 && (!account.worstLoss || net < account.worstLoss.net))
      account.worstLoss = { i, net };
    account.closed++;
    account.entry = null;
  }
  account.totalFee += fee;
  account.totalSlip += slip;
  return { ...log, fee, slip };
}
export function runSeries(s, through = s.until) {
  const bars = s.bars;
  const seed = s.capital * 100;
  const account = {
    cash: seed,
    entry: null,
    totalFee: 0,
    totalSlip: 0,
    realized: 0,
    wins: 0,
    closed: 0,
    rejected: 0,
    worstLoss: null,
  };
  let peak = seed,
    peakAt = s.from,
    drawdownMax = 0,
    worst = s.from;
  let shortSum = 0,
    longSum = 0,
    next = null;
  const rows = [],
    orders = [];
  for (let i = 0; i <= through; i++) {
    const [date, open, close, signal] = bars[i];
    // At the opening auction only yesterday's target and today's open are known.
    const fill = executeOpen(s, account, open, i, next);
    const { cash, entry, totalFee, totalSlip, closed, realized, wins, rejected, worstLoss } =
      account;
    // Moving averages are updated only after handling the current opening fill.
    shortSum += close - (i >= s.fast ? bars[i - s.fast][2] : 0);
    longSum += close - (i >= s.slow ? bars[i - s.slow][2] : 0);
    if (i < s.from) continue;
    const fast = i >= s.fast - 1 ? shortSum / s.fast : null;
    const slow = i >= s.slow - 1 ? longSum / s.slow : null;
    const target = targetAtClose(s.strategy, signal, fast, slow);
    const value = entry ? tradeValue(close, s.units) : 0;
    const equity = cash + value;
    if (equity >= peak) {
      peak = equity;
      peakAt = i;
    }
    const dd = (peak - equity) / peak;
    if (dd > drawdownMax) {
      drawdownMax = dd;
      worst = i;
    }
    const row = {
      date,
      i,
      ...fill,
      cash,
      equity,
      open,
      close,
      totalFee,
      totalSlip,
      closed,
      realized,
      position: entry ? s.units : 0,
      unrealized: entry ? value - entry.paid : 0,
      dd,
      worst,
      drawdownMax,
      peakAt,
      wins,
      rejected,
      loss: worstLoss?.i ?? null,
      fast,
      slow,
      target,
      prior: next,
      pending: orderSide(target, entry),
    };
    rows.push(row);
    if (fill.trade !== "none") orders.push(row);
    next = target;
  }
  return { rows, orders, seed };
}

function applyData(s, text, k) {
  const bars = parseBars(text);
  s.bars = bars;
  s.edits = {};
  s.stride = 1;
  s.source = (k === "op-import" ? "本地 CSV" : "粘贴日线") + " · " + bars.length + " 日";
  s.strategy = bars[0][3] === null ? "sma" : "signal";
  s.from = 0;
  s.step = s.until = bars.length - 1;
  s.filter = "all";
  s.ledgerPage = 0;
}
const configs = {
  capital: [1, 1000000000],
  units: [1, 10000],
  commission: [0, 1000, 0.01],
  slippage: [0, 1000, 0.01],
  fast: [1, 499],
  slow: [2, 500],
};
const settings = {
  capital: "期初资金",
  units: "下单份数",
  commission: "单边费率",
  slippage: "单边滑点",
  fast: "短均线",
  slow: "长均线",
};
function correctBar(s, field, value) {
  const i = s.step,
    bar = s.bars[i];
  if (field === "bar-restore") {
    if (s.edits[i]) s.bars[i] = s.edits[i];
    delete s.edits[i];
    return;
  }
  const column = { "bar-open": 1, "bar-close": 2, "bar-signal": 3 }[field];
  if (!column) return;
  let input;
  if (column === 3) {
    if (bar[3] === null || !["0", "1"].includes(value)) return;
    input = Number(value);
  } else {
    try {
      input = parseQuote(value, i + 2);
    } catch (e) {
      s.issue = e.message;
      return;
    }
  }
  s.edits[i] ??= [...bar];
  bar[column] = input;
  if (bar.every((v, j) => s.edits[i][j] === v)) delete s.edits[i];
  s.ledgerPage = 0;
}
function revisions(s) {
  return Object.keys(s.edits)
    .map(Number)
    .filter((i) => i <= s.step);
}
function editor(s) {
  const [day, open, close, signal] = s.bars[s.step];
  const original = s.edits[s.step];
  const prefix = revisions(s).length;
  return `<details class="q7-edit">
 <summary>修订 ${day}${prefix ? " · 已改 " + prefix + " 日" : ""}</summary>
 <div class="op-grid">
 ${numeric("bar-open", "当日开盘", quote(open), 0.01, 999999.9999, 0.0001)}
 ${numeric("bar-close", "当日收盘", quote(close), 0.01, 999999.9999, 0.0001)}
 ${
   signal === null
     ? ""
     : selectField("bar-signal", "外部信号", signal, [
         [0, "0 空仓"],
         [1, "1 持仓"],
       ])
 }
 </div>
 ${original ? `<div class="op-grip"><span class="sub">原开盘 ${quote(original[1])} · 原收盘 ${quote(original[2])}${original[3] === null ? "" : " · 信号 " + original[3]}</span><button data-act="bar-restore" aria-label="恢复该日原值">恢复该日</button></div>` : ""}
 <p class="sub">修改将按当前设置重新计算。可在导出中核对修订记录。</p>
 </details>`;
}
export function changeSeries(s, k, v) {
  const n = Number(v);
  const move = (i) => {
    s.step = Math.min(s.until, Math.max(s.from, i));
    s.ledgerPage = 0;
  };
  if (k === "play") {
    s.playing = !s.playing;
    if (s.playing && s.step === s.until) move(s.from);
    return;
  }
  if (k !== "tick") s.playing = false;
  if (importAction(s, k, v, example, (text) => applyData(s, text, k))) return;
  if (k.startsWith("bar-")) return correctBar(s, k, v);
  if (k === "stride" && [1, 5, 20].includes(n)) s.stride = n;
  if (Object.hasOwn(configs, k) || k === "strategy") updateConfig(s, k, v, n);
  else if (["from", "until", "whole"].includes(k)) selectInterval(s, k, v, move);
  else browseSeries(s, k, v, n, move);
}
function updateConfig(s, k, v, n) {
  if (Object.hasOwn(configs, k)) {
    const [min, max, step] = configs[k];
    const fraction = step === 0.01;
    if (
      !validNumber(v, min, max, !fraction) ||
      (fraction && Math.abs(Math.round(n * 100) - n * 100) > 1e-7)
    )
      s.issue = `${settings[k]}需为 ${min} 至 ${max}，${fraction ? "最多两位小数" : "仅限整数"}。`;
    else if ((k === "slow" && n <= s.fast) || (k === "fast" && n >= s.slow))
      s.issue = "短均线天数应小于长均线。";
    else {
      s[k] = n;
      s.ledgerPage = 0;
    }
  }
  if (
    k === "strategy" &&
    Object.hasOwn(strategies, v) &&
    !(v === "signal" && s.bars[0][3] === null)
  ) {
    s.strategy = v;
    s.ledgerPage = 0;
  }
}
function selectInterval(s, k, v, move) {
  if (k === "from" || k === "until") {
    const ix = s.bars.findIndex((b) => b[0] === v);
    if (ix < 0) s.issue = "所选日期没有记录，请选择已有交易日。";
    else if ((k === "from" && ix >= s.until) || (k === "until" && ix <= s.from))
      s.issue = "结束日期必须晚于起始日期。";
    else {
      s[k] = ix;
      move(s.until);
    }
  }
  if (k === "whole") {
    s.from = 0;
    s.until = s.bars.length - 1;
    move(s.until);
  }
}
function browseSeries(s, k, v, n, move) {
  if (k === "compare") s.compare = !s.compare;
  if (k === "next-day" || k === "tick") {
    move(s.step + (k === "tick" ? s.stride : 1));
    if (s.step === s.until) s.playing = false;
  }
  if (k === "last-day") move(s.step - 1);
  if (k === "cursor" && validNumber(v, 0, s.bars.length - 1)) move(n);
  if (k === "end") move(s.until);
  if (["worst", "drawdown", "rejection"].includes(k)) {
    const { rows, orders } = runSeries(s, s.step);
    const r = rows[s.step - s.from];
    if (k === "drawdown") move(r.worst);
    else if (k === "worst") move(r.loss ?? s.step);
    else move(orders.find((x) => x.i <= s.step && x.trade === "reject")?.i ?? s.step);
  }
  if (k === "record-type" && ["all", "loss", "reject"].includes(v)) {
    s.filter = v;
    s.ledgerPage = 0;
  }
  if (k === "page" && validNumber(v, 0, 12000)) s.ledgerPage = n;
}
export function readBars(files, key, s) {
  if (key !== "bars" || s.caseIndex !== 4) throw Error("请选择日线回测。");
  return readUpload(files, parseBars, "op-import", "已载入日线，按所选策略重新计算。");
}
function replayRows(s) {
  const { rows: shown, orders: fills, seed } = runSeries(s, s.step);
  return { row: shown.at(-1), shown, fills, seed };
}
const perDay = (s, r) => [
  r.date,
  quote(r.open),
  quote(r.close),
  r.trade === "none" ? "" : s.bars[r.i - 1][0],
  labels[r.trade],
  r.position,
  amount(r.fee),
  amount(r.slip),
  amount(r.net),
  amount(r.cash),
  amount(r.equity),
  amount(r.totalFee),
  amount(r.totalSlip),
  amount(r.realized),
  amount(r.unrealized),
  Number((100 * r.dd).toFixed(5)),
  Number((100 * r.drawdownMax).toFixed(5)),
  signalText(r.target),
  r.pending === "none" ? "" : labels[r.pending],
  strategies[s.strategy],
  s.capital,
  s.units,
  s.commission,
  s.slippage,
  s.strategy === "sma" ? s.fast : "",
  s.strategy === "sma" ? s.slow : "",
  s.edits[r.i] ? "是" : "否",
];
const dailyHead = [
  "日期",
  "开盘",
  "收盘",
  "触发信号日",
  "开盘执行",
  "收盘持仓",
  "单边费用",
  "滑点支出",
  "当笔平仓净额",
  "现金",
  "收盘权益",
  "累计费用",
  "累计滑点",
  "已实现",
  "未实现",
  "回撤_pct",
  "最大回撤_pct",
  "收盘目标",
  "待下次开盘执行",
  "模型",
  "初始资金",
  "下单份数",
  "费率_bp",
  "滑点_bp",
  "快线日",
  "慢线日",
  "当日已修订",
];
export function seriesCsv(s) {
  const { shown, row } = replayRows(s);
  return {
    name: "daily-equity.csv",
    text: csvText([dailyHead, ...shown.map((r) => perDay(s, r))]),
    help: `按当前参数计算，截到回放日 ${row.date}。未平仓按当日收盘估值。`,
  };
}
function revisionFiles(s) {
  const days = revisions(s);
  if (!days.length) return [];
  const rows = days.map((i) => {
    const [, o, c, x] = s.edits[i];
    const [date, open, close, signal] = s.bars[i];
    return [date, quote(o), quote(open), quote(c), quote(close), x, signal];
  });
  return [
    {
      name: "bar-edits.csv",
      label: "修订记录 CSV",
      text: csvText([
        ["交易日", "原开盘", "现开盘", "原收盘", "现收盘", "原信号", "现信号"],
        ...rows,
      ]),
      help: "记录截至回放日的修改，对照导入时或内置样例的原值。",
    },
  ];
}
export function tradeFiles(s) {
  const { fills, row } = replayRows(s);
  return [
    {
      name: "fill-log.csv",
      label: "逐笔明细 CSV",
      text: csvText([dailyHead, ...fills.map((r) => perDay(s, r))]),
      help: "只列开盘成交及拒单。未发生交易时只有表头。",
    },
    {
      name: "bars.csv",
      label: "回放日线 CSV",
      text: csvText(
        [
          ["date", "open", "close", "signal"],
          ...s.bars.slice(0, row.i + 1).map(([date, o, c, x]) => [date, quote(o), quote(c), x]),
        ].map((cols) => (s.bars[0][3] === null ? cols.slice(0, 3) : cols)),
      ),
      help: "含预热期，保留到当前回放日。",
    },
    ...revisionFiles(s),
  ];
}

// Keep both extremes from each pixel group so a short drawdown remains visible.
function envelope(rows, read) {
  const points = [];
  const bucket = Math.ceil(rows.length / 320);
  for (let first = 0; first < rows.length; first += bucket) {
    let min = rows[first],
      max = min;
    for (let i = first + 1; i < Math.min(first + bucket, rows.length); i++) {
      if (read(rows[i]) < read(min)) min = rows[i];
      if (read(rows[i]) > read(max)) max = rows[i];
    }
    if (min.i === max.i) points.push(min);
    else if (min.i < max.i) points.push(min, max);
    else points.push(max, min);
  }
  if (points[0] !== rows[0]) points.unshift(rows[0]);
  if (points.at(-1) !== rows.at(-1)) points.push(rows.at(-1));
  return points;
}

function curve(s, { shown, row, fills, seed }) {
  const net = (r) => r.equity,
    gross = (r) => r.equity + allFees(r);
  const points = envelope(shown, net),
    raw = envelope(shown, gross);
  const values = [seed, ...points.map(net), ...(s.compare ? raw.map(gross) : [])];
  const top = Math.max(...values),
    bottom = Math.min(...values);
  const pad = Math.max(1, Math.round((top - bottom) * 0.1));
  const x = (r) => (((r.i - s.from) * 720) / (s.until - s.from)).toFixed(2);
  const marker = (r) => {
    const ratio = (r.i - s.from) / (s.until - s.from);
    return `calc(${ratio * 100}% + ${(1 - 2 * ratio) * 5}px)`;
  };
  const y = (n) => ((158 * (top + pad - n)) / (top - bottom + 2 * pad)).toFixed(2);
  const line = (data, read) => data.map((r) => x(r) + "," + y(read(r))).join(" ");
  const path = (data, read) =>
    `<polyline points="${line(data, read)}" vector-effect="non-scaling-stroke" fill="none"/>`;
  const hits = fills.filter((r) => r.trade !== "reject");
  const extent = Math.max(0.01, row.drawdownMax);
  const drawdown = envelope(shown, (r) => r.dd)
    .map((r) => x(r) + "," + ((32 * r.dd) / extent).toFixed(2))
    .join(" ");
  return `<div class="q7-chart">
   <div class="op-grip"><b>权益与回撤</b>
   <button data-act="compare" aria-pressed="${s.compare}"><span class="q7-key" aria-hidden="true"></span>费用前对照</button></div>
   <div class="q7-plot" data-first="${s.from}" data-last="${s.until}" title="点曲线定位日期，也可拖动日期滑块">
    <div class="q7-axes"><span>${fmt(top + pad)}</span><span>${fmt(bottom - pad)}</span></div>
    <svg aria-hidden="true" viewBox="0 0 720 158" preserveAspectRatio="none">
      ${[0, 39.5, 79, 118.5, 158].map((value) => `<path d="M0 ${value}H720" stroke="var(--line)" vector-effect="non-scaling-stroke"/>`).join("")}
      <path d="M0 ${y(seed)}H720" stroke="var(--muted)" stroke-dasharray="3 5" opacity=".6" vector-effect="non-scaling-stroke"/>
      <polygon points="0,158 ${line(points, net)} ${x(row)},158" fill="var(--blue)" opacity=".07"/>
      ${s.compare ? `<g stroke="var(--muted)" stroke-dasharray="5 4" stroke-width="1.5">${path(raw, gross)}</g>` : ""}
      <g stroke="var(--blue)" stroke-width="2">${path(points, net)}</g>
      <path d="M${x(row)} 0V158" stroke="var(--blue)" stroke-dasharray="2 4" vector-effect="non-scaling-stroke"/>
    </svg>
    ${hits.length <= 32 ? hits.map((r) => `<i class="q7-tick" data-side="${r.trade}" style="left:${marker(r)};top:${Number(y(r.equity)) / 1.58}%"></i>`).join("") : ""}
    <i class="q7-now" style="left:${marker(row)};top:${Number(y(row.equity)) / 1.58}%"></i>
   </div>
   <div class="q7-dd"><span>回撤</span><svg viewBox="0 0 720 32" preserveAspectRatio="none" aria-hidden="true"><polygon points="0,0 ${drawdown} ${x(row)},0" fill="var(--bad)" opacity=".28"/></svg></div>
   <div class="op-grip sub"><span>${s.bars[s.from][0]}</span>${hits.length <= 32 ? "<span>● 买入　○ 卖出</span>" : ""}<span>${s.bars[s.until][0]}</span></div>
   <div class="q7-replay">
     <button aria-label="${s.playing ? "暂停" : "回放日线"}" aria-pressed="${s.playing}" data-act="play">${icon(s.playing ? "pause" : "play")}</button>
     <button aria-label="前一交易日" data-act="last-day" ${s.step === s.from ? "disabled" : ""}>${icon("prevFrame")}</button>
     <input aria-label="回放到交易日" type="range" min="${s.from}" max="${s.until}" value="${s.step}" data-act="cursor">
     <button aria-label="后一交易日" data-act="next-day" ${s.step === s.until ? "disabled" : ""}>${icon("nextFrame")}</button>
     <button data-act="end" ${s.step === s.until ? "disabled" : ""}>期末</button>
   </div></div>`;
}
function controls(s, { row, shown }) {
  const options = Object.entries(strategies).filter(
    ([k]) => k !== "signal" || s.bars[0][3] !== null,
  );
  const period = (k, label) =>
    `<label class="op-field">${label}<input type="date" aria-label="${label}" data-act="${k}" value="${s.bars[s[k]][0]}" min="${s.bars[0][0]}" max="${s.bars.at(-1)[0]}"></label>`;
  const num = (k) => numeric(k, settings[k], s[k], ...configs[k]);
  const description =
    s.strategy === "signal"
      ? "收盘读取 signal。1 持有，0 空仓。"
      : "首日收盘发出持仓目标，下一期开盘尝试买入。";
  return {
    left: `<section class="ed-group"><h3>信号与执行</h3>
   ${selectField("strategy", "策略", s.strategy, options)}
   ${s.strategy === "sma" ? `<div class="op-grid">${num("fast")}${num("slow")}</div>短均线高于长均线时持有，反之空仓。` : description}
   <span class="sub">下一条开盘成交 · ${shown.length} 日已回放</span></section>
   <section class="ed-group"><h3>回测区间</h3>${period("from", "起始日")}${period("until", "结束日")}
    ${selectField("stride", "每步回放", s.stride, [
      [1, "1 日"],
      [5, "5 日"],
      [20, "20 日"],
    ])}
    <button data-act="whole">全部 ${s.bars.length} 日</button><span class="sub">选择序列中的交易日。之前的数据仅用于预热。</span></section>
   <section class="ed-group"><h3>复盘定位</h3>
    <button data-act="drawdown" ${row.drawdownMax === 0 ? "disabled" : ""}>最大回撤</button>
    <button data-act="worst" ${row.loss == null ? "disabled" : ""}>最大亏损交易</button>
    <button data-act="rejection" ${row.rejected ? "" : "disabled"}>首个拒单 · ${row.rejected}</button>
    <p class="sub">基于已回放区间。点「期末」可看全程。</p></section>`,
    right: `<section class="ed-group"><h3>下单设置</h3>
    ${num("capital")}${num("units")}
    <div class="op-grid">${num("commission")}${num("slippage")}</div>
    <span class="sub">费率和滑点单位为基点，1 bp = 0.01%。固定份数，不借款。</span>
   </section><section class="ed-group q7-cost"><h3>收益归因</h3>
    ${[
      ["费用前", signed(row.equity - s.capital * 100 + allFees(row))],
      ["手续费", fmt(row.totalFee)],
      ["滑点支出", fmt(row.totalSlip)],
      ["已实现", signed(row.realized)],
      ["持仓浮动", signed(row.unrealized)],
      ["平仓胜率", row.closed ? `${row.wins} / ${row.closed}` : "尚未平仓"],
    ]
      .map(([name, val]) => `<p class="op-grip"><span>${name}</span><b>${val}</b></p>`)
      .join("")}
    <span class="sub">费用前对照使用同一组成交。持仓浮动已扣买入成本。</span></section>`,
  };
}

function blotter(s, { fills, row }) {
  const data = fills
    .filter((r) => s.filter === "all" || (s.filter === "loss" ? r.net < 0 : r.trade === "reject"))
    .toReversed();
  const pages = Math.max(1, Math.ceil(data.length / 6)),
    page = Math.min(pages - 1, s.ledgerPage);
  const lines = data
    .slice(6 * page, 6 * page + 6)
    .map(
      (r) => `<tr data-active="${row.i === r.i}">
    <td><button data-act="cursor" data-val="${r.i}">${r.date}</button></td>
    <td class="${r.trade === "reject" ? "bad" : ""}">${labels[r.trade]}</td>
    <td>${quote(r.open)}</td><td>${fmt(r.fee + r.slip)}</td>
    <td class="${r.net < 0 ? "bad" : ""}">${r.net == null ? "—" : signed(r.net)}</td>
   </tr>`,
    )
    .join("");
  return `<div class="stack q7-log">
  <div class="op-grip"><h3>订单明细 · ${data.length}</h3>
  <select data-act="record-type" aria-label="筛选订单">${[
    ["all", "全部订单"],
    ["loss", "亏损平仓"],
    ["reject", "资金不足"],
  ]
    .map(
      ([key, name]) =>
        `<option value="${key}" ${key === s.filter ? "selected" : ""}>${name}</option>`,
    )
    .join("")}</select></div>
  ${lines ? `<div class="op-scroll"><table><thead><tr><th>订单日</th><th>动作</th><th>开盘</th><th>成本</th><th>平仓净额</th></tr></thead><tbody>${lines}</tbody></table></div>` : '<p class="sub">截至所选日期没有匹配的订单。</p>'}
  ${pages === 1 ? "" : `<div class="op-grip"><button data-act="page" data-val="${page - 1}" ${page === 0 ? "disabled" : ""}>上一页</button><span class="sub">${page + 1} / ${pages}</span><button data-act="page" data-val="${page + 1}" ${page + 1 >= pages ? "disabled" : ""}>下一页</button></div>`}
  </div>`;
}
function dailyNote(s, r) {
  const prior =
    r.prior == null ? "无有效前序信号" : `${s.bars[r.i - 1][0]} 收盘目标为${signalText(r.prior)}`;
  let text = "无须调仓";
  if (r.trade === "reject") text = `资金不足，还差 ${fmt(r.rejection)}`;
  else if (r.trade !== "none")
    text = `${labels[r.trade]} ${s.units} 份 · 成本 ${fmt(r.fee + r.slip)}`;
  return `${prior}，${r.date} 开盘 ${quote(r.open)}，${text}。`;
}
export function seriesView(s) {
  const data = replayRows(s),
    { row: r, seed } = data;
  const title = strategies[s.strategy] + (s.strategy === "sma" ? ` ${s.fast}/${s.slow} 日` : "");
  const changed = revisions(s).length;
  const summary = `${s.source}${changed ? " · 已修订 " + changed + " 日" : ""} · ${title} · ${s.bars[s.from][0]} 至 ${r.date}`;
  const pendingText = r.pending !== "none" ? "待下次开盘尝试" + labels[r.pending] + "。" : "";
  const returnText = `${r.date} 权益 ${fmt(r.equity)}。${r.rejected ? "资金不足 " + r.rejected + " 次。" : ""}${r.target === null ? "仍在预热。" : pendingText}`;
  const basis = `固定下单 ${s.units} 份，费率 ${s.commission} bp，滑点 ${s.slippage} bp。每边按开盘名义金额计提，分别四舍五入到分。`;
  const note = dailyNote(s, r);
  const tone = r.equity < seed ? "bad" : "info";
  return {
    ...controls(s, data),
    html: `<div class="stack q7-main">
   ${dataTools(s, "bars", example, guide)}
   ${stats([
     ["收盘权益", fmt(r.equity)],
     ["净收益率", pct((r.equity - seed) / seed), r.equity < seed ? "bad" : ""],
     ["最大回撤", pct(r.drawdownMax)],
     ["累计成本", fmt(allFees(r))],
   ])}
   ${curve(s, data)}
   <div class="q7-readout">
     <div class="op-grip"><b>${r.date} · ${labels[r.trade]}</b><span>收盘 ${quote(r.close)} · ${r.position} 份</span></div>
     <p>${note}</p>
     <p>${s.strategy === "sma" ? `均线 ${r.fast == null ? "—" : (r.fast / 10000).toFixed(3)} / ${r.slow == null ? "—" : (r.slow / 10000).toFixed(3)} · ` : ""}收盘目标 ${signalText(r.target)} · ${r.pending === "none" ? "无待执行单" : "待下一开盘" + labels[r.pending]}</p>
     ${r.net == null ? "" : `<p>${s.bars[r.pair][0]} 买入 · 本笔净额 ${signed(r.net)}</p>`}
   </div>
   ${editor(s)}
   ${blotter(s, data)}
   <p class="sub">离线研究 · 只做多，持仓按收盘估值。结果受数据质量和成本假设影响。</p>
  </div>`,
    verdict: returnText,
    tone: r.rejected ? "warn" : tone,
    facts: [
      ["策略", title],
      ["当前净额", signed(r.equity - seed)],
      ["最大回撤", pct(r.drawdownMax)],
      ["平仓次数", String(r.closed)],
      ["资金不足", String(r.rejected)],
    ],
    evidence: `<div class="stack"><b>${summary}</b>
    <p>${basis} 期初 ${fmt(seed)}。每次收盘产生目标，最早在下一行开盘成交。目标与持仓一致时不下单。被拒后仍按下一收盘目标判断。</p>
    <p>${note} 收盘权益 = 现金 ${fmt(r.cash)} + 市值 ${fmt(r.equity - r.cash)}。未平仓不预扣未来退出费用。</p>
    <p>累计手续费 ${fmt(r.totalFee)}，滑点 ${fmt(r.totalSlip)}。净损益 ${signed(r.equity - seed)} = 已实现 ${signed(r.realized)} + 浮动 ${signed(r.unrealized)}。</p>
    <p>最大回撤按期初及回放区间每日收盘权益计算。${r.drawdownMax ? `峰值来自 ${s.bars[data.shown[r.worst - s.from].peakAt][0]}，至 ${s.bars[r.worst][0]} 回撤 ${pct(r.drawdownMax)}。` : "当前没有回撤。"}</p>
    <p>${guide} 请保证交易日连续、口径一致。未模拟分红、停牌、涨跌停、市场深度或交易税种。外部信号的真实可用时间须自行核对。</p></div>`,
    handoff: `${summary}\n${basis}\n${returnText}净损益 ${signed(r.equity - seed)}，最大回撤 ${pct(r.drawdownMax)}。\n手续费 ${fmt(r.totalFee)}，滑点支出 ${fmt(r.totalSlip)}，平仓 ${r.closed} 笔，持有 ${r.position} 份。\n${note}请用独立期间复核。本次离线回放未向市场发送任何订单。`,
  };
}

const registered = new WeakSet();
export function attachChart(root, s, send) {
  if (registered.has(root)) return;
  registered.add(root);
  // Editing a displayed date should never silently target the next row.
  root.addEventListener("focusin", (event) => {
    if (
      event.target.closest(".q7-edit,.q7-main .op-paste") &&
      root.querySelector(".q7-replay [data-act=play][aria-pressed=true]")
    )
      send("play", "");
  });
  root.addEventListener("click", (event) => {
    const chart = event.target.closest(".q7-plot");
    if (!chart) return;
    const rect = chart.querySelector("svg").getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    send(
      "cursor",
      String(Math.round(+chart.dataset.first + ratio * (chart.dataset.last - chart.dataset.first))),
    );
  });
}

export const seriesStyles =
  opsStyles(7) +
  `
 .q7-chart {display:grid; gap:6px; grid-template-columns:minmax(0,1fr)}
 .q7-chart .op-grip button {font-size:12px}
 .q7-key {display:inline-block;width:14px;border-top:2px dashed var(--muted)}
 .q7-plot, .q7-dd {position:relative;margin-left:71px; min-width:0}
 .q7-plot{cursor:crosshair;margin-top:8px}
 .q7-plot svg,.q7-dd svg {width:calc(100% - 10px);margin-inline:5px;display:block;overflow:visible}
 .q7-plot svg{height:clamp(125px,28cqw,235px)}
 .q7-dd svg{height:34px;background:var(--soft);border-radius:2px}
 .q7-axes,.q7-dd > span{position:absolute;right:calc(100% + 7px);text-align:right;width:63px;top:-6px;bottom:-6px;font-size:11px;line-height:1.3;color:var(--muted)}
 .q7-axes{display:flex;flex-direction:column;justify-content:space-between}
 .q7-dd{margin-top:5px}.q7-dd > span{top:9px}
 .q7-tick,.q7-now{position:absolute;transform:translate(-50%,-50%);width:8px;height:8px;background:var(--blue);border-radius:50%;border:1px solid var(--paper);pointer-events:none}
 .q7-tick[data-side="sell"]{background:var(--paper);border:2px solid var(--blue)}
 .q7-now{width:10px;height:10px;box-shadow:0 0 0 3px color-mix(in srgb,var(--blue) 15%,transparent)}
 .q7-replay {display:flex;align-items:center;gap:6px}
 .q7-replay input {flex:1;width:0}
 .q7-replay button {padding:6px;min-width:32px}
 .q7-replay svg{width:15px;height:15px}
 .q7-readout {font-size:12px;line-height:1.65;background:var(--soft);border-radius:7px;padding:10px 12px}
 .q7-edit{font-size:13px;color:var(--muted)}.q7-edit .op-grid,.q7-edit .op-grip{margin:8px 0}
 .q7-log .op-scroll{max-height:none}
 .q7-log td:last-child,.q7-log th:last-child {text-align:right}
 .q7-cost p{font-variant-numeric:tabular-nums;font-size:12px}
 @container work (max-width:410px){
   .q7-main .q7-log :is(th,td){padding-inline:3px}
   .q7-log :is(th,td):nth-child(4){display:none}
   .q7-replay {gap:4px}
   .q7-replay button{min-height:44px;min-width:44px}
 }
`;
