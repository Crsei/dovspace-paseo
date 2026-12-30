import {
  dispatchStyles,
  routeCSV,
  extraRoutes,
  routeState,
  readRoutes,
  changeRoute,
  routeView,
} from "./r9-dispatch.mjs";
const cases = ["早班 · 双向时间齐全", "早班 · 缺 B → A 时长", "早班 · 混入旧时段", "多站排程"];
const stops = { S: "仓", A: "A", B: "B" };
const roads = { SA: 10, AB: 10, BS: 8, SB: 12, BA: 12, AS: 10 };
const stations = {
  A: { earliest: 0, latest: 40, service: 5 },
  B: { earliest: 10, latest: 20, service: 5 },
};
function clock(n) {
  if (n === null) return "未知";
  const value = 540 + n;
  return (
    String(Math.floor(value / 60)).padStart(2, "0") + ":" + String(value % 60).padStart(2, "0")
  );
}
function travel(s, key) {
  if (s.caseIndex === 2) return null;
  return s.caseIndex === 1 && key === "BA" ? null : (s.legs[key] ?? roads[key]);
}

function schedule(s, order) {
  const fromMinutes = s.caseIndex === 2 ? null : s.start;
  let depart = fromMinutes;
  return [...order, "S"].map((to, i) => {
    const from = i === 0 ? "S" : order[i - 1],
      key = from + to;
    const drive = travel(s, key);
    const {
      earliest,
      latest,
      service: duration,
    } = s.stations[to] ?? { earliest: 0, latest: null, service: 0 };
    const arrival = drive === null || depart === null ? null : drive + depart;
    const start = arrival === null ? null : Math.max(arrival, earliest);
    const wait = start === null ? null : start - arrival;
    const late = start === null || latest === null ? null : Math.max(0, start - latest);
    depart = start === null ? null : start + duration;
    return { from, to, key, drive, earliest, latest, duration, arrival, start, wait, depart, late };
  });
}
function routeSummary(s) {
  const rows = schedule(s, s.order);
  const alternate = schedule(s, s.order === "AB" ? "BA" : "AB");
  const conflict = rows.find((row) => row.late > 0);
  const unknown = rows.find((row) => row.drive === null);
  let verdict = `两站均可按时服务，预计 ${clock(rows[2].arrival)} 回仓`;
  if (unknown)
    verdict =
      s.caseIndex === 2
        ? "旧时段与早班不匹配，无法判断是否准时"
        : "缺少 B → A 行驶时间，回仓时刻未知";
  else if (conflict)
    verdict = `${conflict.to} 站迟到 ${conflict.late} 分钟，需调整站序或重新确认时间窗`;
  return { rows, alternate, conflict, unknown, verdict };
}

const legs = [
  [
    "SA",
    [
      [104, 252],
      [104, 141],
      [184, 141],
      [184, 68],
      [269, 68],
    ],
    9,
    48,
  ],
  [
    "AB",
    [
      [269, 68],
      [352, 68],
      [436, 152],
      [548, 152],
      [548, 213],
    ],
    68,
    28,
  ],
  [
    "BS",
    [
      [548, 213],
      [488, 273],
      [347, 273],
      [304, 230],
      [228, 230],
      [206, 252],
      [104, 252],
    ],
    63,
    87,
  ],
];
const places = { S: [104, 252], A: [269, 68], B: [548, 213] };
const city = `<defs>
  <pattern id="r9-blocks" width="166" height="106" patternUnits="userSpaceOnUse">
   <rect width="166" height="106" fill="#f1f0ed"/>
   <path d="M0 0H166V106H0ZM43 0V66H166M119 0V106M0 39H43M79 66V106" stroke="white" fill="none" stroke-width="4"/>
   <path d="M5 5H37V15H15V34H5Z M8 45H37V59H8ZM6 67H18V100H6ZM26 67H39V84H26ZM52 8H106V24H52ZM51 33H76V57H51ZM83 36H111V58H83Z M49 74H68V98H49ZM85 74H96V97H85ZM103 74H114V97H103ZM128 6H157V19H128ZM128 28H157V42H128ZM128 49H157V58H128ZM126 74H154V97H126Z" fill="#e7e5df"/>
  </pattern>
 </defs>
 <rect width="640" height="340" fill="url(#r9-blocks)"/>
 <path fill="#dbe7d9" d="M0 45L100 74V128H0Z M371 0H450V96L402 103L370 70Z M219 151H291V220H219Z M522 272H640V340H591Z"/>
 <path d="M-8 57Q85 135 150 175T318 169T476 104T650 21" stroke="#c2dce5" stroke-width="24" fill="none"/>
 <g fill="none" stroke="white" stroke-width="8">
  <path d="M0 252H640M104 0V340M184 0V141H0M184 68H640M284 0V92L356 164V340M548 0V340M90 340L173 252M352 68L436 152H640M222 230H302L405 340M640 126L424 342 M0 294H104M492 0V65M206 252L228 230M304 230L347 273H498"/>
  <path d="M-12 193L86 172H193L262 246T514 318H654 M-16 6L301 84Q358 100 410 88L648 10" stroke-width="5"/>
 </g>
 <g class="r9-labels" fill="#676965" font-size="12" text-anchor="middle">
  <text x="55" y="97">北岸公园</text><text x="266" y="298">柳林路</text>
  <text x="401" y="52">松林园</text><text x="575" y="94">书院路</text>
  <text x="353" y="155" fill="#365767" transform="rotate(-20 353 155)">清 水 河</text>
 </g>`;

function routeMap(s, rows) {
  const reverse = s.order === "BA";
  const paths = [],
    costs = [];
  for (const [key, nodes, left, top] of legs) {
    const line = reverse ? nodes.toReversed() : nodes;
    const row = rows.find((r) => r.key === (reverse ? key[1] + key[0] : key));
    let ink = row.late ? "#b53824" : "#244b91";
    if (row.drive === null) ink = "#737373";
    const arrows = line
      .slice(1)
      .map(([x, y], i) => {
        const [u, v] = line[i];
        if (Math.hypot(x - u, y - v) < 38) return "";
        const angle = (Math.atan2(y - v, x - u) * 180) / Math.PI;
        return `<path transform="translate(${(u + x) / 2} ${(v + y) / 2}) rotate(${angle})" d="M-3 -4L2 0L-3 4" fill="none" stroke="#fff" stroke-linejoin="round" stroke-width="2.4"/>`;
      })
      .join("");
    paths.push(
      `<polyline points="${line.join(" ")}" fill="none" stroke="${ink}" stroke-width="${row.to === s.focus ? 10 : 7}" stroke-linejoin="round" ${row.drive === null ? 'stroke-dasharray="9 5"' : ""}/>${arrows}`,
    );
    costs.push(
      `<button data-act="station" data-val="${row.to}" aria-label="查看${stops[row.from]}至${stops[row.to]}路段" class="r9-cost" style="left:${left}%;top:${top}%"><span>${row.drive === null ? "缺时长" : row.drive + " 分"}</span></button>`,
    );
  }
  const pins = rows
    .map((r, i) => {
      const [x, y] = places[r.to];
      const name = r.to === "S" ? "仓" : `${r.to} 站`;
      return `<button class="r9-stop" data-act="station" data-val="${r.to}" aria-label="${name}，${arrivalStatus(r)}" aria-pressed="${s.focus === r.to}" style="left:${x / 6.4}%;top:${y / 3.4}%">
      <b style="background:${r.late ? "#b53824" : "#202529"}">${r.to === "S" ? "仓" : i + 1 + " · " + r.to}</b>
    </button>`;
    })
    .join("");
  return `<div class="r9-map">
    <svg viewBox="0 0 640 340" role="img" preserveAspectRatio="none" aria-label="模拟配送图，${rows.map((r) => stops[r.from] + " 到 " + stops[r.to] + " " + (r.drive === null ? "未知" : r.drive + " 分钟")).join("，")}">
      ${city}${paths.join("")}
    </svg>
    ${costs.join("")}${pins}<small>示意路网</small>
  </div>`;
}
function arrivalStatus(r) {
  if (r.start === null) return "未确定";
  if (r.to === "S") return "到达";
  if (r.late) return `晚 ${r.late} 分钟`;
  return r.wait ? `等 ${r.wait} 分钟` : "准时";
}

const options = Array.from({ length: 16 }, (_, i) => 10 - i);
function latestStart(s) {
  return options.find((start) =>
    schedule({ ...s, start }, s.order).every((r) => r.start !== null && !r.late),
  );
}
function selector(action, choices, current) {
  return `<select data-act="${action}" id="r9-${action}">${choices.map((n) => `<option value="${n}" ${current === n ? "selected" : ""}>${clock(n)}</option>`).join("")}</select>`;
}
function stopsList(s, rows, alternate, comparison) {
  const routes = [rows, alternate]
    .sort((a, b) => a[0].to.localeCompare(b[0].to))
    .map((trip) => {
      const order = trip[0].to + trip[1].to;
      const late = trip.reduce((v, r) => v + (r.late ?? 0), 0);
      const end = trip[2].arrival;
      const message = late ? "累计迟到 " + late + " 分" : "准时";
      return `<button class="ed-row r9-plan" data-act="order" data-val="${order}" aria-pressed="${order === s.order}"><b>${order[0]} → ${order[1]}</b><span>${clock(end)} 回仓</span><small class="${late ? "bad" : "sub"}">${end === null ? "数据缺失" : message}</small></button>`;
    })
    .join("");
  return `<div class="ed-group r9-trip"><div class="r9-bar"><h3>配送站点</h3><span class="sub">M09</span></div>
    <label>出仓 ${selector("start", options.toReversed(), s.start)}</label>
    <div class="r9-list">${rows
      .map(
        (
          r,
          i,
        ) => `<button class="ed-row" data-act="station" data-val="${r.to}" aria-pressed="${r.to === s.focus}">
      <i>${i + 1}</i><b>${r.to === "S" ? "回仓" : r.to + " 站"}</b>
      <span>${clock(r.arrival)}</span><small class="${r.late ? "bad" : "sub"}">${arrivalStatus(r)}</small>
    </button>`,
      )
      .join("")}</div></div>
    <div class="ed-group"><h3>比较站序</h3>${routes}<p class="sub">${comparison}</p></div>`;
}
function inspector(s, rows, unknown) {
  const r = rows.find((row) => row.to === s.focus);
  const latest = latestStart(s);
  const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => i + a);
  const station = r.to === "S" ? "回仓" : r.to + " 站";
  const minutes = (act, label, n, max) =>
    `<label>${label}<input type="number" min="1" max="${max}" data-act="${act}" value="${n}"></label>`;
  const changed =
    r.to !== "S" &&
    Object.keys(stations[r.to]).some((key) => stations[r.to][key] !== s.stations[r.to][key]);
  return `<div class="ed-group r9-inspect">
    <div class="r9-bar"><h3>${station}</h3><span class="${r.late ? "bad" : "sub"}">${arrivalStatus(r)}</span></div>
    ${
      r.to === "S"
        ? `<p>预计到仓 ${clock(r.arrival)}</p>`
        : `
     <label>最早开始 ${selector("earliest", range(0, r.latest), r.earliest)}</label>
     <label>最晚开始 ${selector("limit", range(r.earliest, 60), r.latest)}</label>
     ${minutes("service", "服务 / 分", r.duration, 45)}
     <p class="sub">到达 ${clock(r.arrival)} · 离开 ${clock(r.depart)}</p>
     ${changed ? `<button data-act="restoreStop">还原${station}约定</button>` : ""}`
    }
   </div>
   <div class="ed-group r9-inspect">
     <h3>路段 · ${stops[r.from]} → ${stops[r.to]}</h3>
     ${
       r.drive === null
         ? '<p class="warn">无匹配的当班时长</p>'
         : `${minutes("drive", "行驶 / 分", r.drive, 60)}
       <div class="r9-bar"><span class="sub">原始 ${roads[r.key]} 分钟</span>
       ${r.drive === roads[r.key] ? "" : '<button data-act="restoreLeg">还原</button>'}</div>`
     }
   </div>
   <div class="ed-group r9-inspect"><h3>出仓方案</h3>
    ${latest === undefined ? `<p class="sub">${unknown ? "缺少行驶时间，无法推算发车。" : "08:55–09:10 无可行出仓时间，试试交换站序。"}</p>` : `<button data-act="latest" ${s.start === latest ? "disabled" : ""}>最晚可在 ${clock(latest)} 出仓</button>`}
   </div>`;
}
function timeline(rows, s) {
  const max = Math.max(55, ...rows.flatMap((r) => [r.depart ?? 0, r.latest ?? 0]));
  const p = (t) => (100 * t) / max;
  return `<table class="r9-time">
    <thead><tr><th>站点</th><th>到达</th><th>等候</th><th>开始</th><th>离开</th>
       <th><div class="r9-axis"><span>09:00</span><span>${clock(max)}</span></div></th></tr></thead>
    <tbody>${rows
      .map(
        (r) => `<tr class="${r.late ? "bad" : ""}" data-picked="${r.to === s.focus}">
      <td><button data-act="station" data-val="${r.to}" aria-pressed="${r.to === s.focus}">${r.to === "S" ? "回仓" : r.to + " 站"}</button></td>
      <td>${clock(r.arrival)}</td>
      <td>${r.wait === null ? "未知" : r.wait + " 分"}</td>
      <td>${clock(r.start)}</td>
      <td>${r.to === "S" ? "—" : clock(r.depart)}</td>
      <td><div class="r9-track" role="img" aria-label="${arrivalStatus(r)}">
        ${r.latest !== null ? `<i class="r9-window" style="left:${p(r.earliest)}%;width:${p(r.latest - r.earliest)}%"></i>` : ""}
        ${r.wait ? `<i class="r9-wait" style="left:${p(r.arrival)}%;width:${p(r.wait)}%"></i>` : ""}
        ${r.start !== null ? `<i class="r9-service" style="left:${p(r.start)}%;width:${p(r.duration)}%;background:var(--${r.late ? "bad" : "accent"})"></i>` : ""}
      </div></td>
    </tr>`,
      )
      .join("")}</tbody></table>`;
}
function log(r) {
  if (r.arrival === null)
    return `${stops[r.from]} → ${stops[r.to]}　${r.drive === null ? "缺少同班次的行驶时间" : "前段时间未知"}`;
  return `${stops[r.from]} → ${stops[r.to]}　行驶 ${r.drive} 分钟，${clock(r.arrival)} 到达${r.duration ? `，等候 ${r.wait} 分钟，${clock(r.start)}–${clock(r.depart)} 服务，${r.late ? `迟到 ${r.late} 分钟` : "准时"}` : ""}`;
}

function applyTimes(s, key, value) {
  const valid = (a, b) => value !== "" && Number.isInteger(+value) && +value >= a && +value <= b;
  const stop = s.stations[s.focus];
  const leg = schedule(s, s.order).find((r) => r.to === s.focus);
  if (key === "start" && valid(-5, 10)) s.start = +value;
  if (stop) {
    if (key === "limit" && valid(stop.earliest, 60)) stop.latest = +value;
    if (key === "earliest" && valid(0, stop.latest)) stop.earliest = +value;
    if (key === "service" && valid(1, 45)) stop.service = +value;
    if (key === "restoreStop") s.stations[s.focus] = { ...stations[s.focus] };
  }
  if (leg.drive !== null) {
    if (key === "drive" && valid(1, 60)) s.legs[leg.key] = +value;
    if (key === "restoreLeg" || s.legs[leg.key] === roads[leg.key]) delete s.legs[leg.key];
  }
}
function sourceLabel(r) {
  if (r.drive === null) return "缺数据";
  return r.drive === roads[r.key] ? "原始" : "试算";
}

export default {
  title: "配送路线与时间窗",
  initial: 3,
  interval: 110,
  source: "模拟路网 · 本地订单",
  question: "怎样减少超窗和等候，按时回仓？",
  instruction: "点「优化站序」比较调整前后。点地图选站，可修改窗口、服务时长和行驶分钟。",
  material:
    "多站订单表列名 id,name,x_km,y_km,earliest,latest,service_min,qty，以仓为坐标原点。路段表列名 from,to,minutes，仓为 DEPOT。按班次提供有方向的路段时间、服务时长、出仓时间和各站开始服务的时间窗。缺段请补录，不可使用反向或其他班次的时长替代。",
  cases,
  init(caseIndex = 0) {
    if (caseIndex === 3) return routeState();
    return {
      caseIndex,
      order: caseIndex === 1 ? "BA" : "AB",
      stations: { A: { ...stations.A }, B: { ...stations.B } },
      legs: {},
      start: 0,
      focus: caseIndex === 1 ? "A" : "B",
    };
  },
  readFiles: readRoutes,
  outputs: (s) => (s.caseIndex === 3 ? extraRoutes(s) : []),
  dirty: (s) => !!(s.own || s.paste),
  export(s) {
    if (s.caseIndex === 3) return routeCSV(s);
    const { rows } = routeSummary(s);
    const records = rows.map((r, i) =>
      [
        "M09",
        clock(s.start),
        i + 1,
        stops[r.from],
        stops[r.to],
        r.drive ?? "未知",
        clock(r.arrival),
        r.wait ?? "未知",
        clock(r.start),
        r.to === "S" ? "" : clock(r.depart),
        r.to === "S" ? "" : clock(r.earliest),
        r.to === "S" ? "" : clock(r.latest),
        arrivalStatus(r),
        r.duration,
        sourceLabel(r),
      ].join(","),
    );
    return {
      name: `M09-${s.order}-${clock(s.start).replace(":", "")}.csv`,
      text: [
        "班次,计划出仓,序号,起点,终点,行驶分钟,到达,等候分钟,开始,离开,最早开始,最晚开始,状态,服务分钟,时长来源",
        ...records,
      ].join("\n"),
      help: "表格中逐段列出当前方案及人工试算时长。未知时刻需补齐当班路段时间后复算。模拟调度，不派车。",
    };
  },
  act(s, key, value) {
    if (s.caseIndex === 3) return changeRoute(s, key, value);
    if (key === "station" && Object.hasOwn(stops, value)) s.focus = value;
    if (key === "latest") s.start = latestStart(s) ?? s.start;
    if (key === "swap") s.order = s.order === "AB" ? "BA" : "AB";
    if (key === "order" && ["AB", "BA"].includes(value)) s.order = value;
    applyTimes(s, key, value);
    if (key === "swap" || key === "order") {
      const { conflict, unknown } = routeSummary(s);
      s.focus = unknown?.to ?? conflict?.to ?? s.focus;
    }
  },
  view(s) {
    if (s.caseIndex === 3) return routeView(s);
    const { rows, alternate, conflict, unknown, verdict } = routeSummary(s);
    const route = `仓 → ${s.order[0]} → ${s.order[1]} → 仓`;
    const delta =
      rows[2].arrival === null || alternate[2].arrival === null
        ? null
        : rows[2].arrival - alternate[2].arrival;
    const comparison =
      delta === null
        ? "有路线缺少完整时长，无法比较回仓时间"
        : `与另一站序相比，${delta ? `${delta > 0 ? "晚" : "早"} ${Math.abs(delta)} 分钟回仓` : "同时回仓"}`;
    const severity = conflict ? "bad" : "ok";
    const next = conflict ? "请重新评估站序或与客户确认时间窗。" : "请复核当班时间表后确认站序。";
    const html = `<div class="r9-bar"><b class="r9-route">${route}</b><button class="primary" data-act="swap">交换站序</button></div>
      ${routeMap(s, rows)}
      ${timeline(rows, s)}
      <div class="sub r9-key">浅色为开始时间窗，实色为服务时段。点击站点或行驶时长编辑。</div>`;
    const windows = Object.entries(s.stations)
      .map(([id, v]) => `${id} ${clock(v.earliest)}–${clock(v.latest)} · ${v.service} 分钟`)
      .join("，");
    const edits = Object.entries(s.legs)
      .map(([leg, n]) => `${stops[leg[0]]} → ${stops[leg[1]]} 试算 ${n} 分钟（原始 ${roads[leg]}）`)
      .join("，");
    const evidence = `<p>班次 M09 / ${s.caseIndex === 2 ? "收到 M07 的旧时间表 · 已隔离" : "当班有向时间表"}。${windows}。${edits}。仅比较两种候选路线。最晚可行时间从 08:55 至 09:10 中按分钟倒序试算。</p>
      <div class="stack">${rows.map((r) => `<span>${log(r)}</span>`).join("")}</div>
      <table><thead><tr><th>出发</th><th>到达</th><th>行驶分钟</th></tr></thead><tbody>
      ${Object.keys(roads)
        .map(
          (key) =>
            `<tr><td>${stops[key[0]]}</td><td>${stops[key[1]]}</td><td>${s.caseIndex === 2 ? "时段不符" : (travel(s, key) ?? "缺段")}</td></tr>`,
        )
        .join("")}</tbody></table>
      <p>到站早于窗口时等候，开始时刻取到达时间与最早允许时间中的较晚者。完成服务后才可以离开。时间来自教学路网，不作导航。</p>`;
    return {
      html,
      left: stopsList(s, rows, alternate, comparison),
      right: inspector(s, rows, unknown),
      evidence,
      verdict,
      tone: unknown ? "warn" : severity,
      facts: [
        ["站序", s.order.split("").join(" → ")],
        ["B 站开始", clock(rows.find((row) => row.to === "B").start)],
        ["预计回仓", clock(rows[2].arrival)],
      ],
      handoff: `M09 · 调度意见 / ${route} / ${clock(s.start)} 出仓\n${windows}，按开始服务核对。${edits}\n${rows.map(log).join("\n")}\n${comparison}。${verdict}。\n${unknown ? "请补齐 M09 对应方向的行驶时间，保留原计划。" : next}未通知配送人员。`,
    };
  },
};

export const styles = () =>
  dispatchStyles +
  `
 .r9-bar,.r9-axis,.r9-inspect label,.r9-trip label{display:flex;align-items:center;flex-wrap:wrap;justify-content:space-between;gap:6px;font-size:13px}
 .r9-route{margin-right:auto}
 .r9-inspect :is(input,select),.r9-trip select{width:86px}
 .r9-inspect button{padding-inline:5px}
 .r9-list button.ed-row,.ed-row.r9-plan{display:grid;grid-template-columns:auto auto 1fr;font-size:13px;align-items:center;gap:1px 6px;line-height:1.5}
 .r9-list button.ed-row i{display:grid;place-content:center;align-self:start;width:20px;height:20px;border-radius:50%;border:1px solid var(--line);font:12px var(--mono);grid-row:1/3}
 .r9-list button[aria-pressed=true] i{background:var(--accent);color:var(--inverse)}
 .r9-list .ed-row span,.ed-row.r9-plan span{text-align:right}
 .r9-list .ed-row small{grid-column:2/-1;font-size:12px;text-align:left}
 .r9-list .ed-row small.bad,.ed-row.r9-plan small.bad{color:var(--bad)}
 .ed-row.r9-plan{grid-template-columns:auto 1fr}
 .ed-row.r9-plan small{grid-column:1/-1;font-size:12px;text-align:left}
 .r9 .r9-map{position:relative;border-radius:6px;overflow:hidden;min-height:clamp(235px,100dvh - 362px,min(61cqw,620px));margin:12px 0}
 .r9 .r9-map svg{position:absolute;width:100%;height:100%}
 .r9 .r9-map button{position:absolute;transform:translate(-50%,-50%);white-space:nowrap}
 .r9 .r9-map button.r9-cost,.r9 .r9-map button.r9-cost:hover{display:grid;place-items:center;background:transparent;border:0;padding:0;min-width:44px;min-height:44px}
 .r9 .r9-map .r9-cost span{display:block;padding:2px 5px;border:1px solid #dededc;border-radius:4px;font-size:12px;background:#fffffff5;color:#212329}
 .r9 .r9-map .r9-stop,.r9 .r9-map .r9-stop:not(:disabled):hover{background:transparent;border:none;padding:0;min-width:44px;color:var(--ink)}
 .r9 .r9-map b{color:#fff;display:block;padding:4px 8px;border-radius:16px;border:2px solid #fff;box-shadow:0 1px 3px #0004}
 .r9 .r9-map [aria-pressed=true] b,.r9 .r9-map button:hover b{outline:2px solid #242629}
 .r9 .r9-map small{position:absolute;bottom:6px;left:9px;color:#41443f}
 .r9 .r9-time :is(th,td){padding:5px 6px}
 .r9 .r9-time :is(th,td):first-child{padding-left:0}
 .r9 .r9-time tr[data-picked=true]{background:var(--soft)}
 .r9 .r9-time button{padding:3px 8px;background:transparent;border-color:transparent}
 .r9 .r9-time th:last-child{width:45%}
 .r9 .r9-axis{font:12px var(--mono)}
 .r9 .r9-track{position:relative;height:16px;background:repeating-linear-gradient(to right,var(--line) 0 1px,transparent 1px 9.091%)}
 .r9 .r9-track i{position:absolute}
 .r9 .r9-window{inset-block:0;background:color-mix(in srgb,var(--blue) 16%,transparent);border-right:1px solid var(--blue)}
 .r9 .r9-service{height:8px;top:4px;border-radius:1px}
 .r9 .r9-service:before{position:absolute;top:-4px;height:16px;width:3px;background:inherit;content:""}
 .r9 .r9-wait{top:7px;height:2px;background:var(--muted)}
 .r9 .r9-key{margin-top:7px}

 .r9 .r9-map .r9-cost:hover span{outline:1px solid #244b91;color:#244b91}
 @container work (max-width:544px){.r9 .r9-time :is(th,td){font-size:12px;padding:4px 2px}.r9 .r9-time button{padding:3px}.r9 .r9-time th:last-child{width:23%}.r9 .r9-labels{display:none}.r9 .r9-map{min-height:clamp(205px,63cqw,330px)}}
 @container work (max-width:405px){.r9 .r9-time :is(th,td):last-child,.r9 .r9-key{display:none}.r9 .r9-map button{font-size:12px}.r9 .r9-map .r9-cost span{padding-inline:2px}.r9 .r9-bar{gap:4px}}
 @media(max-height:585px) and (pointer:fine){
  .r9 .r9-map{min-height:clamp(173px,100dvh - 251px,321px);margin-block:8px}
  .r9 .r9-time :is(th,td){padding-block:2px}
  .r9 .r9-time button{min-height:26px}
  .r9 .r9-labels,.r9 .r9-key{display:none}
 }
 `;
