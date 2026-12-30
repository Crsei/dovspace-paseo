import {
  attachChart,
  seriesCsv,
  seriesView,
  seriesState,
  seriesStyles,
  changeSeries,
  tradeFiles,
  readBars,
} from "./r7-series.mjs";
import { icon } from "./shell.mjs";
const cases = [
  "两笔样本外交易",
  "交易 01 缺买入成本",
  "交易 02 混入训练期",
  "交易 01 缺公开时刻",
  "日线回测",
];
const start = 100000;
const price = (cents) => (cents / 100).toFixed(2);
function signed(cents) {
  if (cents === null) return "未知";
  if (!cents) return price(cents);
  return (cents > 0 ? "+" : "−") + price(Math.abs(cents));
}
const balance = (cents) =>
  cents === null
    ? "未知"
    : (cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rows = [
  {
    id: "01",
    available: "06-08 15:05",
    entry: "06-08 15:00",
    buy: 10000,
    next: "06-09 09:30",
    open: 10100,
    exit: "06-09 14:50",
    sell: 10200,
  },
  {
    id: "02",
    available: "06-10 09:15",
    entry: "06-10 09:30",
    buy: 10000,
    exit: "06-11 14:50",
    sell: 9950,
  },
];

function ledger(s, replay) {
  let funds = start;
  const fills = rows.map((sample, i) => {
    const stale = i === 1 && s.caseIndex === 2;
    const t = stale
      ? { ...sample, available: "04-14 09:15", entry: "04-14 09:30", exit: "04-15 14:50" }
      : sample;
    const available = i === 0 && s.caseIndex === 3 ? null : t.available;
    const overdue = available !== null && available > t.entry;
    const shifted = overdue && replay;
    const time = shifted ? t.next : t.entry;
    const buy = shifted ? t.open : t.buy;
    const fee = i === 0 && s.caseIndex === 1 ? null : 2 * s.fee;
    const units = s.units[i];
    const net = fee === null || stale || !available ? null : (t.sell - buy) * units - fee;
    funds = funds === null || net === null ? null : funds + net;
    return {
      id: t.id,
      units,
      available,
      time,
      buy,
      exit: t.exit,
      sell: t.sell,
      stale,
      overdue,
      shifted,
      fee,
      net,
      funds,
    };
  });
  return { fills, funds, pnl: funds === null ? null : funds - start };
}

function chart(active, comparison, s) {
  // Realized balance moves at the closing fill, never between two trades.
  const closed = Math.floor(s.step / 3);
  const series = [active, comparison].map((l) =>
    [start].concat(l.fills.slice(0, closed).map((t) => t.funds)),
  );
  const values = (s.compare ? series : [series[0]]).flat().filter((v) => v !== null);
  const upper = Math.max(start + 100, ...values) + 44;
  const lower = Math.min(start - 50, ...values) - 44;
  const y = (n) => ((upper - n) / (upper - lower)) * 100;
  const path = (xs) => {
    let result = `M0 ${y(xs[0])}`;
    for (let i = 1; i < xs.length; i++) {
      if (xs[i] === null) return result;
      result += `H${i * 50}V${y(xs[i])}`;
    }
    return result + `H${(s.step * 100) / 6}`;
  };
  const showOther = s.compare && s.step === 6 && comparison.funds !== null;
  const marker = (v, i, other = false) =>
    `<span class="r7-marker ${v === null ? "missing" : ""} ${other ? "other" : ""} ${i === 0 || other !== s.replay ? "lower" : ""}" style="left:${50 * i}%;top:${v === null ? 60 : y(v)}%"><i></i><b>${balance(v)}</b></span>`;
  return `<div class="r7-chart">
   <div class="row r7-legend"><b>已平仓资金</b><span class="sub">事件等距 ${showOther ? "· 虚线 " + (s.replay ? "原记录" : "修正后") : "· UTC+8"}</span></div>
   <div class="r7-graph">
    <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
       <path d="M0 ${y(start)}H100" stroke="var(--muted)" opacity=".6" stroke-dasharray="3 4" vector-effect="non-scaling-stroke"/>
       ${showOther ? `<path d="${path(series[1])}" fill="none" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/>` : ""}
       <path d="${path(series[0])}" fill="none" stroke="var(--blue)" stroke-width="2" vector-effect="non-scaling-stroke"/>
    </svg>
    ${series[0].map((v, i) => marker(v, i)).join("")}${showOther ? marker(comparison.funds, 2, true) : ""}
    ${s.step < 6 ? `<i class="r7-head" style="left:${(s.step * 100) / 6}%"></i>` : ""}
   </div>
   <div class="r7-axis sub"><span>期初</span><span>01 平仓</span><span>02 平仓</span></div>
  </div>`;
}
function events(t) {
  const available = [t.available ?? "未知", "信息公开", "生成信号"];
  const buy = [t.time, "买入", price(t.buy)];
  return [
    ...(t.overdue && !t.shifted ? [buy, available] : [available, buy]),
    [t.exit, "卖出", price(t.sell)],
  ];
}
function moment(active, step) {
  if (!step) return "期初资金 " + balance(start);
  const t = active.fills[step > 3 ? 1 : 0];
  const [time, label, value] = events(t)[(step - 1) % 3];
  return `${time} · ${label} ${value}${label === "买入" && t.overdue && !t.shifted ? "，信息尚未公开" : ""}`;
}
function strip(row, s) {
  return `<div class="r7-strip">${events(row)
    .map(([time, label, value], i) => {
      const slot = (row.id === "01" ? 1 : 4) + i,
        future = s.step < slot;
      return `<button data-act="cursor" data-val="${slot}" ${s.caseIndex ? "disabled" : ""} aria-pressed="${s.step === slot && s.step !== 6}">
      <span>${future ? "待回放" : label}</span><b>${future ? "—" : time}</b><span>${future ? "—" : value}</span></button>`;
    })
    .join("")}</div>`;
}
function trade(s, t) {
  const closed = s.step >= (t.id === "01" ? 3 : 6);
  return `<button data-act="trade" data-val="${t.id}" aria-pressed="${s.focus === t.id}" class="r7-item" ${closed ? "" : "disabled"}>
    <span><b>交易 ${t.id}</b><span class="sub">${closed ? reasonForTrade(t) : "未平仓"}</span></span>
    <span>${closed ? price(t.buy) + " → " + price(t.sell) : "—"}</span>
    <strong>${closed ? signed(t.net) : "—"}</strong>
  </button>`;
}
function reasonForTrade(t) {
  if (t.stale) return "训练段 T1 混入，已排除";
  if (!t.available) return "信息时序待补";
  if (t.fee === null) return "买入成本待补";
  if (t.shifted) return "移到次日开盘";
  return t.overdue ? "提前 5 分钟" : "时序可核";
}
function playback(s) {
  if (s.caseIndex) return '<span class="sub">记录不完整，暂停逐步回放</span>';
  return `<div class="r7-play row">
    <button data-act="play" class="wb-act" aria-pressed="${s.playing}">${icon(s.playing ? "pause" : "play")}${s.playing ? "暂停" : "逐步回放"}</button>
    <button data-act="back" aria-label="上一事件" ${s.step === 0 ? "disabled" : ""}>${icon("prevFrame")}</button>
    <button data-act="advance" aria-label="下一事件" ${s.step === 6 ? "disabled" : ""}>${icon("nextFrame")}</button>
    <input type="range" data-act="cursor" aria-label="回放事件" min="0" max="6" value="${s.step}"><output class="sub">${s.step} / 6</output>
   </div>`;
}
function exportLedger(s) {
  if (s.step < 6) return { text: "", help: "回放未结束。把游标拉到第 6 个事件，再导出完整账本。" };
  const data = ledger(s, s.replay);
  const text =
    [
      "交易,公开时间,买入时间,买价,卖出时间,卖价,双边成本,净额,已平仓资金,说明,份数",
      ...data.fills.map((t) =>
        [
          t.id,
          t.available ?? "未知",
          t.time,
          price(t.buy),
          t.exit,
          price(t.sell),
          ...[t.fee, t.net, t.funds].map((v) => (v === null ? "未知" : price(v))),
          reasonForTrade(t),
          t.units,
        ].join(","),
      ),
    ].join("\n") + "\n";
  return {
    name: `Q-06-${s.replay ? "visible" : "raw"}.csv`,
    text,
    help: `教学账本 · 2026 年 UTC+8。${s.replay ? "按信息可用时刻重放。" : "原记录，包含待核查的时序。"}未知金额不补零。`,
  };
}

function tradingDesk(s, active, comparison, focus, issue, funds, cursor) {
  const done = s.step === 6;
  const breakdown =
    focus.net === null
      ? issue
      : `交易 ${focus.id}　(${price(focus.sell)} − ${price(focus.buy)}) × ${focus.units} − ${price(focus.fee)} = ${signed(focus.net)} · UTC+8`;
  const html = `<div class="stack">
    <div class="r7-bar row">
      <div class="wb-segment" role="group" aria-label="时间规则">
        <button data-act="rule" data-val="raw" aria-pressed="${!s.replay}">原记录</button>
        <button data-act="rule" data-val="visible" aria-pressed="${s.replay}">只用当时可见数据</button>
      </div>
      <b>${done ? "期末" : "当前"}资金 ${balance(funds)}</b>
    </div>
    ${chart(active, comparison, s)}${playback(s)}
    <div class="r7-orders">
      <div class="r7-label sub"><span>交易明细</span><span>买入 → 卖出</span><span>净损益</span></div>
      ${active.fills.map((row) => trade(s, row)).join("")}
    </div>
    ${strip(focus, s)}
    <div class="sub">${!done ? cursor : breakdown}</div>
    </div>`;
  return html;
}
function adjustTrading(s, key, value) {
  if (key === "units" && Number.isInteger(+value) && +value >= 1 && +value <= 8)
    s.units[+s.focus - 1] = +value;
  if (key === "compare") s.compare = !s.compare;
  if (key === "reset-cost") {
    s.units = [1, 1];
    s.fee = 20;
  }
  if (key === "rule") s.replay = value === "visible";
  if (key === "trade" && ["01", "02"].includes(value)) s.focus = value;
  if (key === "fee" && Number.isInteger(+value) && +value >= 0 && +value <= 50) s.fee = +value;
}

function tradingPanels(s, active, focus) {
  const left = `<div class="ed-group"><h3>回放事件</h3><button class="ed-row" data-act="jump" data-val="0" aria-pressed="${s.step === 0}" ${s.caseIndex ? "disabled" : ""}>起点<small>1,000.00</small></button></div>
      ${active.fills
        .map(
          (t, i) =>
            `<section class="ed-group"><h3>交易 ${t.id} · ${t.units} 份</h3><div>${events(t)
              .map(([time, label], j) => {
                const n = i * 3 + j + 1;
                return `<button class="ed-row" data-act="jump" data-val="${n}" aria-pressed="${s.step === n}" ${s.caseIndex ? "disabled" : ""}>${s.step < n ? "事件 " + n : label}<small>${s.step < n ? "待回放" : time.slice(-5)}</small></button>`;
              })
              .join("")}</div></section>`,
        )
        .join("")}`;
  const right = `<section class="ed-group"><h3>交易 ${focus.id} · 数量与成本</h3>
      <label class="stack">成交份数<input type="number" min="1" max="8" value="${focus.units}" data-act="units"></label>
          <div class="r7-cost">
      <label for="r7-fee">${s.caseIndex === 1 ? "已知单边成本" : "单边成本"} <b>${price(s.fee)}</b></label>
      <input id="r7-fee" data-act="fee" type="range" min="0" max="50" value="${s.fee}" aria-valuetext="${price(s.fee)}" ${s.caseIndex === 1 ? "disabled" : ""}>
      <span class="sub">${s.caseIndex === 1 ? "合计未知" : "每笔 " + price(s.fee * 2)}${s.fee !== 20 ? " · 试算" : ""}</span>
    </div>

      <button data-act="reset-cost">还原数量与成本</button>
      </section><section class="ed-group"><h3>图表</h3><button aria-pressed="${s.compare}" data-act="compare">叠加另一时间规则</button><span class="sub">全部平仓后可对照两条曲线</span></section>`;
  return { left, right };
}

export default {
  title: "日线回测与成交复盘",
  initial: 4,
  source: "合成样例 · 本地 CSV",
  question: "把订单推到信号可用之后，净额和回撤如何变化？",
  instruction:
    "选择策略和交易区间，填写份数与成本。点曲线核对前一收盘目标与开盘执行。时序材料可逐笔回放。",
  material:
    "选择日线回测后，可导入 date,open,close 及可选的收盘信号 signal。旧账本用例需准备去标识化的交易号、信息公开时间、信号时间、买卖时刻与价格、数量、逐笔买卖成本、交易日历、训练及样本外区间。统一时区和金额精度，给出每笔可用的下一次成交价格。缺少时刻或成本不补值。",
  cases,
  init(caseIndex = 0) {
    if (caseIndex === 4) return seriesState();
    return {
      caseIndex,
      replay: false,
      compare: true,
      units: [1, 1],
      fee: 20,
      focus: caseIndex === 2 ? "02" : "01",
      playing: false,
      step: 6,
    };
  },
  export: (s) => (s.caseIndex === 4 ? seriesCsv(s) : exportLedger(s)),
  outputs: (s) => (s.caseIndex === 4 ? tradeFiles(s) : []),
  readFiles: readBars,
  setup: attachChart,
  dirty: (s) => !!(s.own || s.paste || Object.keys(s.edits ?? {}).length),
  interval: 1150,
  act(s, key, value) {
    if (s.caseIndex === 4) return changeSeries(s, key, value);
    if (key === "play") {
      s.playing = !s.playing;
      if (s.step === 6) {
        s.step = 0;
        s.focus = "01";
      }
      return;
    }
    if (key !== "tick") s.playing = false;
    if (key === "jump") key = "cursor";
    if (["tick", "advance", "back", "cursor"].includes(key)) {
      const step = key === "cursor" ? +value : s.step + (key === "back" ? -1 : 1);
      s.step = Math.min(6, Math.max(0, step));
      s.focus = s.step > 3 ? "02" : "01";
      if (s.step === 6) s.playing = false;
    }
    adjustTrading(s, key, value);
  },
  view(s) {
    if (s.caseIndex === 4) return seriesView(s);
    const a = ledger(s, false),
      b = ledger(s, true);
    const active = s.replay ? b : a;
    const focus = active.fills.find((x) => x.id === s.focus);
    const issues = [
      "",
      "交易 01 缺买入成本，合计净额未知",
      "交易 02 来自训练段 T1，样本外切分不匹配",
      "交易 01 缺公开时刻，时序与净额未知",
    ];
    const issue = issues[s.caseIndex];
    const why =
      issue ||
      (s.replay
        ? `第 01 笔延至次日 09:30，净损益 ${signed(a.pnl)} → ${signed(b.pnl)}`
        : `净损益 ${signed(a.pnl)} 含提前 5 分钟的成交，不能采信`);
    const audit =
      {
        2: "2026-04-14 属于训练期，不能用这笔同名成交替代 06 月样本外记录。",
        3: "请补回 06-08 的原始发布时刻，再判断第一笔成交是否合规。",
      }[s.caseIndex] ??
      "交易 01 的信号 15:05 才可用。原记录按 15:00 的 100.00 买入，改在下一交易日 09:30 按 101.00 买入。";
    let tone = !s.replay && (s.step === 6 || s.step === 1) ? "bad" : "info";
    if (issue) tone = "warn";
    const done = s.step === 6;
    const cursor = moment(active, s.step);
    const funds = [start, active.fills[0].funds, active.funds][Math.floor(s.step / 3)];
    const html = tradingDesk(s, active, s.replay ? a : b, focus, issue, funds, cursor);
    const evidence = `<div class="stack"><b>合成账本 Q-06 · 2026 年 · UTC+8</b>
       <p>策略冻结于 05-29 16:00。训练段 T1 为 04 月，验证段 V1 为 05-01 至 05-29，样本外 O1 为 06-08 至 06-11。样例日历每天开盘 09:30、收盘 15:00，仅覆盖指定交易日。</p>
       <p>${audit}</p>
       ${active.fills.map((t) => `<p><b>交易 ${t.id} / ${t.stale ? "T1 · 排除" : "O1"}</b>　公开 ${t.available ?? "缺失"}，成交 ${t.time}（${price(t.buy)}），平仓 ${t.exit}（${price(t.sell)}）。买入费用 ${t.fee === null ? "缺失" : price(s.fee)}，卖出费用 ${price(s.fee)}。</p>`).join("")}
       <p>金额使用记账单位，两笔数量分别为 ${s.units.join("、")} 份，初值 1,000.00。费用默认单边 0.20，调节后仅用于假设分析。数据不连接市场或交易账户。</p></div>`;
    const { left, right } = tradingPanels(s, active, focus);
    return {
      left,
      right,
      html,
      verdict: done ? why : cursor,
      facts: [
        ["入场口径", s.replay ? "可见时刻" : "原记录"],
        ["单边成本", s.caseIndex === 1 ? "缺记录" : price(s.fee)],
        ["净损益", issue ? "未知" : signed(funds - start)],
      ],
      tone,
      evidence,
      handoff: !done
        ? `Q-06 · ${s.replay ? "可见时刻" : "原记录"} · 回放至第 ${s.step} 个事件。
${cursor} · 当前已平仓资金 ${balance(funds)}。回放未结束。`
        : `Q-06 · 样本外审计 / ${s.replay ? "可见时刻重放" : "原记录"} / UTC+8\n${why}。\n${audit}\n${active.fills.map((t) => `交易 ${t.id} · ${t.units} 份　${t.time} 买入 ${price(t.buy)}，卖出 ${price(t.sell)}，双边成本 ${t.fee === null ? "未知" : price(t.fee)}，净额 ${signed(t.net)}。`).join("\n")}\n${issue ? "补齐原始成本、可用时刻和 O1 区间，再逐笔复验。" : `两组净损益差额 ${signed(b.pnl - a.pnl)}。请冻结时间规则与单边成本 ${price(s.fee)} 的假设，换未参与调参的独立样本复核。`}仅作教学演练。`,
    };
  },
};

export const styles = () =>
  seriesStyles +
  `
.wb-properties .r7-cost{display:grid;gap:6px}.wb-properties .r7-cost label{display:flex;justify-content:space-between}
  .r7 .r7-chart{border-block:1px solid var(--line);padding:8px 6px}
  .r7 .r7-legend,.r7 .r7-axis{display:flex;justify-content:space-between;gap:4px}
  .r7 .r7-graph{height:clamp(108px,calc(100dvh - 570px),286px);position:relative;margin:16px 33px;background:linear-gradient(90deg,var(--line) 1px,transparent 1px) 0 0/16.66667% 100%,linear-gradient(var(--line) 1px,transparent 1px) 0 0 / 100% 25%;border-bottom:1px solid var(--line)}
  .r7 .r7-graph svg{display:block;width:100%;height:100%}
  .r7 .r7-axis span{text-align:center;width:66px}
  .r7 .r7-marker{position:absolute;display:grid;justify-items:center;transform:translate(-50%,-5px)}
  .r7 .r7-marker i{display:block;width:10px;height:10px;border:2px solid var(--paper);border-radius:100%;background:var(--blue);box-shadow:0 0 0 1px var(--blue)}
  .r7 .r7-marker b{position:absolute;bottom:14px;font:600 11px var(--mono);white-space:nowrap;width:max-content;background:var(--soft);color:var(--ink);padding:2px 4px;border-radius:4px}
  .r7 .r7-marker.other{color:var(--muted)}
  .r7 .r7-marker.other i{background:var(--paper);box-shadow:0 0 0 1px var(--muted)}
 .r7 .r7-marker.other b{font-weight:400;color:inherit;bottom:14px}
  .r7 .r7-marker.lower b{bottom:auto;top:14px}
  .r7 .r7-marker:nth-child(2) b{bottom:auto;top:12px}
  .r7 .r7-marker.missing i{visibility:hidden}
  .r7 .r7-cost{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
  .r7 .r7-cost input{min-width:62px;flex:1;width:85px}
  .r7 .r7-label,.r7 .r7-item{display:grid;grid-template-columns:1fr auto minmax(58px,.5fr);align-items:center;text-align:left;gap:5px;width:100%;padding:6px 10px}
  .r7 .r7-item{border-color:transparent}
  .r7 .r7-bar{justify-content:space-between}
  .r7 .r7-bar b{font-size:15px}
  .r7 .r7-head{position:absolute;top:0;bottom:0;border-left:1px solid var(--blue)}
  .r7 .r7-play input{width:64px;flex:1}
  .r7 .r7-play button{padding-inline:7px}
  .r7 .r7-cost{border-top:1px solid var(--line);padding-top:8px;font-size:13px}
  .r7 .r7-strip button{display:grid;gap:1px;text-align:left;position:relative;border:0;border-radius:0;border-top:1px solid var(--line);padding:6px 4px 2px}
  .r7 .r7-strip button span{font-size:12px;color:var(--muted);font-weight:400}
  .r7 .r7-strip button:disabled{opacity:1}
  .r7 .r7-strip button[aria-pressed=true]{color:var(--blue);background:var(--blue-tint)}
  .r7 .r7-strip button:before{content:"";position:absolute;top:-4px;left:6px;width:7px;height:7px;border-radius:50%;background:currentColor}
  .r7 .r7-item>span:first-child{display:flex;gap:4px 8px;flex-wrap:wrap;align-items:center}
  .r7 .r7-label span:last-child,.r7 .r7-item strong{text-align:right}
  .r7 .r7-strip{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin:6px 0 0}
  .r7 .r7-strip b{font-variant-numeric:tabular-nums}
  @container work (max-width:460px){.r7 .r7-label,.r7 .r7-item{font-size:12px;padding:7px 6px;grid-template-columns:minmax(70px,1fr) auto 46px}.r7 .r7-item>span:first-child{display:grid}.r7 .r7-strip b{font-size:12px}.r7 .r7-strip button{padding-inline:1px}.r7 .wb-segment{width:100%}.r7 .wb-segment button{flex:auto}.r7 .r7-chart{padding:10px}.r7 .r7-legend{align-items:start;flex-direction:column}}
  `;
