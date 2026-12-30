import { html } from "./catalog.mjs";
import { icon } from "./shell.mjs";
import { csvText } from "./csv.mjs";
import {
  dataState,
  dataTools,
  fileButton,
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

const head = ["id", "name", "x_km", "y_km", "earliest", "latest", "service_min", "qty"];
const guide =
  "每个 id 一站。以仓为 (0,0)，x_km 向东、y_km 向北。earliest 和 latest 限开始服务，service_min 为服务分钟数，qty 为件数。也可将 x_km,y_km 改为 lon,lat，首行填 DEPOT 仓库坐标。";
const example = csvText([
  head,
  ["A", "东桥", 6, 0, "09:00", "10:00", 10, 30],
  ["B", "青浦", 1, 0, "09:00", "09:08", 5, 18],
  ["C", "南门", 3, -2, "09:20", "10:40", 8, 12],
]);
const depot = { id: "DEPOT", name: "仓库", x: 0, y: 0 };
const demo = csvText([
  head,
  ["A", "梧桐广场", 6.6, 2.3, "09:45", "10:55", 8, 20],
  ["B", "南河路店", 0.5, -4.1, "09:00", "09:38", 5, 18],
  ["C", "松林市场", -3.4, 1.8, "10:00", "10:45", 12, 14],
  ["D", "文创园", 2.6, -1.4, "09:05", "09:24", 6, 10],
  ["E", "江湾仓", -5.3, -1.7, "09:20", "10:28", 8, 8],
  ["F", "青石巷", 2.3, 4.9, "09:56", "11:05", 10, 9],
]);
const pair = (a, b) => a + "," + b;
const pad = (n) => String(n).padStart(2, "0");
const clock = (t) =>
  t == null
    ? "—"
    : (t >= 1440 ? "+" + Math.floor(t / 1440) + " 天 " : "") +
      pad(Math.floor(t / 60) % 24) +
      ":" +
      pad(t % 60);
const parseTime = (v) =>
  /^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(v)
    ? Number(v.split(":")[0]) * 60 + Number(v.slice(-2))
    : null;

// Local equirectangular projection at the depot latitude. Distances are
// planning estimates; imported directed drive times override them.
function mapOrders(csv) {
  if (!csv.has("lon") && !csv.has("lat")) {
    csv.require("x_km", "y_km");
    return;
  }
  if (csv.has("x_km") || csv.has("y_km"))
    throw Error("请选择一种坐标，使用 x_km,y_km 或 lon,lat。");
  csv.require("lon", "lat");
  const base = csv.rows.shift();
  if (base?.id !== "DEPOT" || !csv.rows.length)
    throw Error("经纬度订单请先填编号为 DEPOT 的仓库，再填各站。");
  const lon = readNumber(base, "lon", -180, 180, false),
    lat = readNumber(base, "lat", -85, 85, false);
  const scale = (6371 * Math.PI) / 180;
  for (const row of csv.rows) {
    const dx = ((readNumber(row, "lon", -180, 180, false) - lon + 540) % 360) - 180;
    const dy = readNumber(row, "lat", -85, 85, false) - lat;
    row.x_km = Number((dx * scale * Math.cos((lat * Math.PI) / 180)).toFixed(4));
    row.y_km = Number((dy * scale).toFixed(4));
    row.projected = true;
  }
}
export function parseOrders(text) {
  const csv = table(text, {
    id: ["编号", "订单号", "站点", "station"],
    name: ["名称", "客户", "站名"],
    x_km: ["x", "东向km"],
    y_km: ["y", "北向km"],
    lon: ["longitude", "lng", "经度"],
    lat: ["latitude", "纬度"],
    earliest: ["最早", "开窗", "start"],
    latest: ["最晚", "关窗", "end"],
    service_min: ["服务分钟", "service"],
    qty: ["数量", "件数", "demand"],
  });
  csv.require("id", "earliest", "latest", "service_min", "qty");
  mapOrders(csv);
  if (csv.rows.length > 60) throw Error("单车一次排程支持 60 站，较大批次请按片区拆分。");
  const seen = new Set([depot.id]);
  return csv.rows.map((row) => {
    const id = readLabel(row, "id", 24);
    if (seen.has(id)) throw Error(`第 ${row.line} 行编号重复，DEPOT 保留给仓库。`);
    if (/^[=@+-]/.test(id)) throw Error(`第 ${row.line} 行请使用文字、字母或数字开头的编号。`);
    seen.add(id);
    const name = row.name ? readLabel(row, "name", 60) : id;
    const earliest = parseTime(row.earliest),
      latest = parseTime(row.latest);
    if (earliest == null || latest == null || earliest > latest)
      throw Error(`第 ${row.line} 行时间窗无效，请填同一天的 HH:mm，最早时间不能晚于最晚时间。`);
    return {
      id,
      name,
      x: readNumber(row, "x_km", -9999, 9999, false),
      y: readNumber(row, "y_km", -9999, 9999, false),
      projected: !!row.projected,
      earliest,
      latest,
      service: readNumber(row, "service_min", 0, 1440),
      qty: readNumber(row, "qty", 1, 100000),
    };
  });
}

export function parseMatrix(text, jobs) {
  const csv = table(text, { from: ["起点"], to: ["终点"], minutes: ["行驶分钟", "drive_min"] });
  csv.require("from", "to", "minutes");
  const places = [...jobs, depot];
  const ids = new Map(places.map((j, i) => [j.id, i]));
  const matrix = places.map((_, i) => places.map((__, j) => (i === j ? 0 : null)));
  const seen = new Set();
  for (const row of csv.rows) {
    const a = ids.get(row.from),
      b = ids.get(row.to);
    if (a === undefined || b === undefined)
      throw Error(`第 ${row.line} 行编号不在当前订单中，仓库编号为 DEPOT。`);
    const minutes = readNumber(row, "minutes", ...ranges.minutes);
    const arc = pair(a, b);
    if (seen.has(arc)) throw Error(`第 ${row.line} 行重复定义路段。`);
    seen.add(arc);
    if (a === b && minutes === 0) continue;
    if (a === b) throw Error(`第 ${row.line} 行同站时长须为 0。`);
    matrix[a][b] = minutes;
  }
  for (const [a, line] of matrix.entries()) {
    const b = line.indexOf(null);
    if (b >= 0) throw Error(`缺少 ${places[a].id} → ${places[b].id} 的时长，保留当前路网。`);
  }
  return matrix;
}
export function readRoutes(files, key, s) {
  if (s.caseIndex !== 3) throw Error("请切换到多站排程。");
  if (key === "matrix")
    return readUpload(
      files,
      (text) => parseMatrix(text, s.jobs),
      "matrix-import",
      "已切换到有向时长表。",
    );
  if (key === "orders")
    return readUpload(files, parseOrders, "op-import", "订单已更新。当前按坐标估算行程。");
  throw Error("请核对导入类型。");
}

function replace(s, jobs, source) {
  s.jobs = jobs;
  s.source = source + (jobs[0].projected ? " · 经纬度换算" : "");
  s.order = jobs.map((_, i) => i);
  s.focus = 0;
  s.matrix = null;
  s.edits = {};
  s.result = null;
  s.elapsed = 0;
  s.playing = false;
  s.remove = false;
  const plan = schedulePlan(s);
  s.focus = plan.blocked[0] ?? plan.stops.find((r) => r.late)?.to ?? 0;
}

export function routeState() {
  const s = {
    caseIndex: 3,
    ...dataState("城区模拟 · 一辆车"),
    start: 540,
    due: 690,
    capacity: 80,
    reload: 10,
    speed: 30,
    factor: 1.25,
    priority: "window",
  };
  replace(s, parseOrders(demo), s.source);
  return s;
}
export function roads(s) {
  const places = [...s.jobs, depot];
  return places.map((a, i) =>
    places.map(
      (b, j) =>
        s.edits[pair(i, j)] ??
        s.matrix?.[i][j] ??
        Math.ceil((Math.hypot(a.x - b.x, a.y - b.y) * 60 * s.factor) / s.speed),
    ),
  );
}
function roadSource(s, i, j) {
  if (s.edits[pair(i, j)] != null) return "手动";
  return s.matrix ? "时长表" : "坐标估算";
}

// A day starts with a full van. Return to refill before the first stop
// that would exceed available capacity. Search and display share this clock.
function simulate(s, order, matrix, record) {
  const home = s.jobs.length,
    stops = [];
  let t = s.start,
    from = home,
    left = s.capacity,
    lateCount = 0,
    lateMinutes = 0,
    travel = 0,
    idle = 0,
    runs = 1;
  function visit(to, last = false) {
    const isHome = to === home;
    const service = isHome ? Number(!last) * s.reload : s.jobs[to].service;
    const drive = matrix[from][to],
      arrival = t + drive;
    const start = isHome ? arrival : Math.max(arrival, s.jobs[to].earliest);
    const late = isHome ? 0 : Math.max(0, start - s.jobs[to].latest);
    const qty = isHome ? 0 : s.jobs[to].qty;
    if (isHome && !last) {
      left = s.capacity;
      runs++;
    } else left -= qty;
    if (record)
      stops.push({
        to,
        from,
        dispatch: t,
        drive,
        arrival,
        start,
        wait: start - arrival,
        late,
        service,
        end: start + service,
        qty,
        left,
        run: isHome && !last ? runs - 1 : runs,
        last,
      });
    if (late) lateCount++;
    lateMinutes += late;
    idle += start - arrival;
    travel += drive;
    t = start + service;
    from = to;
  }
  for (const idx of order) {
    if (left < s.jobs[idx].qty) visit(home);
    visit(idx);
  }
  visit(home, true);
  const overdue = Math.max(0, t - s.due);
  return {
    stops,
    lateCount,
    lateMinutes,
    travel,
    idle,
    runs,
    end: t,
    overdue,
    blocked: [],
    rank:
      s.priority === "early"
        ? [t, lateCount, lateMinutes, travel]
        : [lateCount, lateMinutes, overdue, t, travel],
  };
}
export function schedulePlan(s, order = s.order, matrix = roads(s)) {
  const blocked = order.filter((idx) => s.jobs[idx].qty > s.capacity);
  if (blocked.length)
    return {
      blocked,
      stops: [],
      lateCount: null,
      lateMinutes: null,
      travel: null,
      idle: null,
      runs: null,
      end: null,
      overdue: null,
      rank: null,
    };
  return simulate(s, order, matrix, true);
}
const better = (a, b) => {
  for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return a[k] < b[k];
  return false;
};
function searchNeighbours(old, test) {
  const n = old.length;
  for (let a = 0; a < n; a++)
    for (let b = 0; b < n; b++) {
      if (a === b) continue;
      const moved = [...old];
      moved.splice(b, 0, ...moved.splice(a, 1));
      test(moved);
      if (a + 2 <= b)
        test([...old.slice(0, a), ...old.slice(a, b + 1).toReversed(), ...old.slice(b + 1)]);
    }
}
export function optimize(s) {
  const matrix = roads(s),
    prior = schedulePlan(s, s.order, matrix);
  if (prior.blocked.length) return null;
  const n = s.jobs.length;
  let order = [...s.order],
    rank = prior.rank,
    tried = 0;
  const test = (path) => {
    const route = simulate(s, path, matrix, false);
    tried++;
    if (better(route.rank, rank)) {
      order = [...path];
      rank = route.rank;
    }
  };
  if (n <= 8) {
    const path = [...order];
    const solve = (k) => {
      if (k === n) {
        test(path);
        return;
      }
      for (let i = k; i < n; i++) {
        [path[k], path[i]] = [path[i], path[k]];
        solve(k + 1);
        [path[k], path[i]] = [path[i], path[k]];
      }
    };
    solve(0);
  } else {
    // Two deterministic starts and up to 6 sweeps of relocation + reversal.
    // Initial order remains a candidate; a heuristic never claims optimality.
    test([...s.order].sort((a, b) => s.jobs[a].latest - s.jobs[b].latest));
    const near = [],
      pool = new Set(s.order);
    while (pool.size) {
      const from = near.at(-1) ?? n;
      const next = [...pool].sort(
        (a, b) => matrix[from][a] - matrix[from][b] || s.jobs[a].latest - s.jobs[b].latest,
      )[0];
      near.push(next);
      pool.delete(next);
    }
    test(near);
    for (let pass = 0; pass < 6; pass++) {
      const old = order;
      searchNeighbours(old, test);
      if (order === old) break;
    }
  }
  return { order, tried, exact: n <= 8, before: [...s.order] };
}

function invalidate(s) {
  s.elapsed = 0;
  s.playing = false;
  s.result = null;
  s.remove = false;
}
const ranges = {
  capacity: [1, 100000],
  speed: [1, 180],
  factor: [1, 6, false],
  reload: [0, 1440],
  service: [0, 1440],
  qty: [1, 100000],
  x: [-9999, 9999, false],
  y: [-9999, 9999, false],
  // Allow reimport of even the longest diagonal at 1 km/h and 6x detour.
  minutes: [0, Math.ceil(2 * Math.SQRT2 * 9999 * 60 * 6)],
};
function edit(s, k, v) {
  const job = s.jobs[s.focus];
  if (["start", "due", "earliest", "latest"].includes(k)) {
    const time = parseTime(v);
    if (time == null) {
      s.issue = "请填写有效的 HH:mm 时间。";
      return;
    }
    const orderTime = k === "earliest" || k === "latest";
    const holder = orderTime ? job : s;
    if (!holder) return;
    const next = { ...holder, [k]: time };
    if (orderTime ? next.earliest > next.latest : next.start > next.due) {
      s.issue = orderTime ? "最早时间不能晚于最晚时间。" : "出仓不能晚于回仓截止时间。";
      return;
    }
    holder[k] = time;
  } else if (Object.hasOwn(ranges, k)) {
    const limits = ranges[k];
    if (!validNumber(v, ...limits)) {
      s.issue = `请填写 ${limits[0]} 至 ${limits[1]} 之间的有效数值。`;
      return;
    }
    if (["service", "qty", "x", "y"].includes(k)) {
      if (!job) return;
      job[k] = +v;
    } else if (k === "minutes") {
      const point = focusLeg(s, schedulePlan(s));
      if (!point) return;
      s.edits[pair(point.from, point.to)] = +v;
    } else s[k] = +v;
  } else if (k === "stop-name" && job) {
    const name = v.trim();
    if (!name || name.length > 60 || /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(name)) {
      s.issue = "请填写 1 至 60 字的站名。";
      return;
    }
    job.name = name;
  } else return;
  invalidate(s);
  s.own = true;
}

function focusLeg(s, model) {
  return model.stops.find((r) => r.to === s.focus);
}
function moveStop(s, step) {
  const idx = s.order.indexOf(s.focus);
  if (idx < 0 || idx + step >= s.order.length || idx + step < 0) return;
  [s.order[idx], s.order[idx + step]] = [s.order[idx + step], s.order[idx]];
  invalidate(s);
}
export function changeRoute(s, k, v) {
  if (["tick", "play", "time"].includes(k)) return replay(s, k, v);
  s.playing = false;
  if (
    importAction(s, k, v, example, (text) =>
      replace(s, parseOrders(text), (k === "op-import" ? "本地订单" : "粘贴订单") + " · 单车"),
    )
  )
    return;
  if (k !== "confirm-stop") s.remove = false;
  if (["matrix-import", "estimate", "restore-road"].includes(k)) setRouteTimes(s, k, v);
  else if (["add", "drop-stop", "confirm-stop"].includes(k)) changeJobs(s, k);
  else if (["station", "earlier", "later", "original", "priority", "optimize"].includes(k))
    setOrder(s, k, v);
  else edit(s, k, v);
}

function replay(s, k, v) {
  const n = Number(v);
  if (k === "tick" || k === "play" || k === "time") {
    const plan = schedulePlan(s);
    if (plan.blocked.length) return;
    const total = plan.end - s.start;
    if (k === "play") {
      if (s.elapsed >= total) s.elapsed = 0;
      s.playing = !s.playing;
    } else {
      s.elapsed =
        k === "tick"
          ? Math.min(total, s.elapsed + Math.max(1, Math.ceil(total / 180)))
          : Math.max(0, Math.min(total, Math.round(n)));
      if (s.elapsed >= total || k === "time") s.playing = false;
    }
    return;
  }
}
function setOrder(s, k, v) {
  const n = Number(v);
  if (k === "station" && s.jobs[n]) s.focus = n;
  if (k === "earlier") moveStop(s, -1);
  if (k === "later") moveStop(s, 1);
  if (k === "original") {
    s.order = s.jobs.map((_, i) => i);
    invalidate(s);
  }
  if (k === "priority" && ["window", "early"].includes(v)) {
    s.priority = v;
    invalidate(s);
  }
  if (k === "optimize") {
    const result = optimize(s);
    if (!result) return;
    s.order = result.order;
    s.result = result;
    s.elapsed = 0;
    s.focus = schedulePlan(s).stops.find((r) => r.late)?.to ?? s.order[0];
  }
}
function setRouteTimes(s, k, v) {
  if (k === "matrix-import") {
    const matrix = parseMatrix(v, s.jobs);
    s.matrix = matrix;
    s.edits = {};
    s.own = true;
    invalidate(s);
  }
  if (k === "estimate") {
    s.matrix = null;
    s.edits = {};
    invalidate(s);
  }
  if (k === "restore-road") {
    const leg = focusLeg(s, schedulePlan(s));
    if (leg) {
      delete s.edits[pair(leg.from, leg.to)];
      invalidate(s);
    }
  }
}
function changeJobs(s, k) {
  if (k === "add" && !s.matrix && s.jobs.length < 60) {
    let id = s.jobs.length + 1;
    while (s.jobs.some((r) => r.id === "P" + id)) id++;
    const i = s.jobs.length;
    // The depot is always the last entry; shift its directed edges along.
    s.edits = Object.fromEntries(
      Object.entries(s.edits).map(([edge, minutes]) => {
        const [a, b] = edge.split(",").map(Number);
        return [pair(a === i ? i + 1 : a, b === i ? i + 1 : b), minutes];
      }),
    );
    s.jobs.push({
      id: "P" + id,
      name: "新站 " + id,
      x: 1,
      y: 1,
      earliest: s.start,
      latest: s.due,
      service: 5,
      qty: 1,
    });
    s.order.push(i);
    s.focus = i;
    invalidate(s);
    s.own = true;
  }
  if (k === "drop-stop" && s.jobs.length > 1 && !s.matrix) s.remove = true;
  if (k === "confirm-stop" && s.remove && s.jobs.length > 1 && !s.matrix) {
    const old = s.focus;
    s.jobs.splice(old, 1);
    s.order = s.order.filter((i) => i !== old).map((i) => (i > old ? i - 1 : i));
    const updates = {};
    for (const [key, value] of Object.entries(s.edits)) {
      const [a, b] = key.split(",").map(Number);
      if (old !== a && old !== b) updates[pair(a > old ? a - 1 : a, b > old ? b - 1 : b)] = value;
    }
    s.edits = updates;
    s.focus = s.order[0];
    invalidate(s);
    s.own = true;
  }
}

const orderLabel = (s, order) => order.map((i) => s.jobs[i].id).join(" → ");
const roadCaption = (s) =>
  (s.matrix ? "有向时长表" : `坐标估算 · 均速 ${s.speed} km/h · 距离 × ${s.factor}`) +
  (Object.keys(s.edits).length ? ` · ${Object.keys(s.edits).length} 段试调` : "");
function missed(r) {
  if (r.late) return `晚 ${r.late} 分`;
  return r.wait ? `等 ${r.wait} 分` : "准时";
}
function stopLabel(s, r) {
  if (r.to !== s.jobs.length) return s.jobs[r.to].name;
  return r.last ? "回仓" : "补货";
}
const tripSummary = (p) =>
  p.blocked.length
    ? "超载待拆单"
    : `${p.lateCount} 站迟到 · 累计 ${p.lateMinutes} 分 · ${clock(p.end)} 回仓`;
const comparison = (s, model) => {
  if (!s.result) return "";
  const before = schedulePlan(s, s.result.before);
  return `${s.result.exact ? "遍历" : "启发式搜索"} ${s.result.tried.toLocaleString("en-US")} ${s.result.exact ? "种站序" : "次"} · 迟到 ${before.lateCount} → ${model.lateCount} 站 · 回仓 ${clock(before.end)} → ${clock(model.end)}`;
};
export function routeCSV(s) {
  const plan = schedulePlan(s),
    places = [...s.jobs, depot];
  const records = plan.stops.map((r, i) => [
    i + 1,
    r.run,
    places[r.from].id,
    places[r.to].id,
    stopLabel(s, r),
    clock(r.dispatch),
    r.drive,
    clock(r.arrival),
    r.wait,
    clock(r.start),
    clock(r.end),
    r.qty,
    r.left,
    r.to === s.jobs.length ? "" : clock(s.jobs[r.to].earliest),
    r.to === s.jobs.length ? "" : clock(s.jobs[r.to].latest),
    r.late,
    roadSource(s, r.from, r.to),
    r.last ? plan.overdue : "",
    r.last ? clock(s.due) : "",
    r.service,
    s.capacity,
    s.reload,
    s.matrix ? "" : s.speed,
    s.matrix ? "" : s.factor,
  ]);
  return {
    name: "dispatch-plan.csv",
    text: plan.blocked.length
      ? ""
      : csvText([
          [
            "序号",
            "趟次",
            "起点",
            "终点",
            "名称",
            "发车",
            "行驶分钟",
            "到达",
            "等候分钟",
            "开始",
            "完成",
            "件数",
            "剩余容量",
            "开窗",
            "关窗",
            "迟到分钟",
            "时长依据",
            "回仓超时分钟",
            "回仓截止",
            "服务或补货分钟",
            "每趟容量",
            "每次补货分钟",
            "估算均速_kmh",
            "估算绕行系数",
          ],
          ...records,
        ]),
    help: plan.blocked.length
      ? "有单站超载。请拆分订单或调整容量，再导出调度表。"
      : `${roadCaption(s)}。含发车、到站、等候、服务、补货与回仓。仅生成计划，不发车。`,
  };
}
export function extraRoutes(s) {
  const places = [...s.jobs, depot],
    matrix = roads(s);
  const orders = s.order.map((i) => {
    const j = s.jobs[i];
    return [j.id, j.name, j.x, j.y, clock(j.earliest), clock(j.latest), j.service, j.qty];
  });
  const times = matrix.flatMap((line, a) =>
    line.flatMap((value, b) => (a === b ? [] : [[places[a].id, places[b].id, value]])),
  );
  return [
    {
      name: "orders.csv",
      label: "当前订单 CSV",
      text: csvText([head, ...orders]),
      help: "按当前站序，含时间窗、以仓为原点的相对公里坐标和服务时长。",
    },
    {
      name: "drive-times.csv",
      label: "有向时长 CSV",
      text: csvText([["from", "to", "minutes"], ...times]),
      help: `${roadCaption(s)}。DEPOT 为仓库，所有方向分别列出。重新导入后固定为时长表。`,
    },
  ];
}

function mapPoints(s) {
  const places = [...s.jobs, depot];
  const xs = places.map((j) => j.x),
    ys = places.map((j) => j.y);
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.max(...ys),
    bottom = Math.min(...ys);
  const scale = Math.min(494 / Math.max(0.01, right - left), 218 / Math.max(0.01, top - bottom));
  return places.map((j) => [
    300 + (j.x - (left + right) / 2) * scale,
    160 - (j.y - (top + bottom) / 2) * scale,
  ]);
}
function map(s, plan) {
  const home = s.jobs.length,
    points = mapPoints(s);
  const position = (p) => `left:${p[0] / 6}%;top:${p[1] / 3.2}%`;
  const legTime = s.start + s.elapsed;
  const linework = plan.stops
    .map((r) => {
      const [x, y] = points[r.from],
        [x1, y1] = points[r.to];
      const chosen = r.to === s.focus;
      const stroke = r.late ? "var(--bad)" : "var(--muted)";
      const color = chosen ? "var(--blue)" : stroke;
      const active = legTime > r.dispatch && legTime <= r.arrival;
      const mid = [x * 0.45 + x1 * 0.55, y * 0.45 + y1 * 0.55];
      const angle = (180 * Math.atan2(y1 - y, x1 - x)) / Math.PI;
      return `<path d="M${x},${y} L${x1},${y1}" stroke="${color}" opacity="${chosen || active ? 1 : 0.68}" stroke-width="${chosen || active ? 3 : 1.5}" ${r.last ? 'stroke-dasharray="4 3"' : ""} vector-effect="non-scaling-stroke"/>
    <path d="M-5,-5 L6,0 L-5,5Z" fill="${color}" transform="translate(${mid.join(" ")}) rotate(${angle})"/>`;
    })
    .join("");
  const current = plan.stops.find((r) => r.end > legTime) ?? plan.stops.at(-1);
  let vehicle = points[home],
    action = "未排程";
  if (current) {
    const r = current;
    vehicle = points[r.to];
    if (legTime < r.arrival) {
      const start = points[r.from];
      vehicle = start.map((v, i) => v + ((vehicle[i] - v) * (legTime - r.dispatch)) / r.drive);
      action = `前往 ${stopLabel(s, r)}`;
    } else if (legTime < r.start) action = `${stopLabel(s, r)} · 等候`;
    else if (r.last) action = "已回仓";
    else action = r.to === home ? "回仓补货" : `${stopLabel(s, r)} · 服务中`;
  }
  const buttons = s.order
    .map((idx, i) => {
      const r = plan.stops.find((item) => item.to === idx),
        job = s.jobs[idx];
      const tip = html(`${i + 1} · ${job.name} · ${r ? clock(r.start) + " 开始" : "未排程"}`);
      return `<button class="d9-stop" data-act="station" data-val="${idx}" data-late="${!!r?.late || plan.blocked.includes(idx)}" aria-pressed="${s.focus === idx}" aria-label="${tip}" title="${tip}" style="${position(points[idx])}">${i + 1}</button>`;
    })
    .join("");
  return `<div class="d9-map" aria-label="各站相对位置及线路示意">
   <svg viewBox="0 0 600 320" aria-hidden="true"><defs><pattern id="d9-dots" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="var(--muted)" opacity=".21"/></pattern></defs>
      <rect width="600" height="320" fill="url(#d9-dots)"/>${linework}
   </svg>
   <span class="d9-home" style="${position(points[home])}">仓</span>
   ${buttons}
   ${current && s.elapsed > 0 && s.elapsed < plan.end - s.start ? `<i class="d9-van" style="${position(vehicle)}"></i>` : ""}
   <span class="d9-north">↑ 北</span>
 </div>
 ${
   current
     ? `<div class="d9-player">
   <button data-act="play" aria-label="${s.playing ? "暂停配送" : "回放配送"}" ${plan.end === s.start ? "disabled" : ""}>${icon(s.playing ? "pause" : "play")}</button>
   <b>${clock(legTime)}</b>
   <input type="range" data-act="time" aria-label="配送分钟" value="${s.elapsed}" min="0" max="${plan.end - s.start}">
   <span class="sub" title="${html(action)}">${html(action)}</span></div>`
     : ""
 }`;
}

function number(s, k, title) {
  return numeric(k, title, s[k], ranges[k][0], ranges[k][1], ranges[k][2] === false ? "any" : 1);
}
function timeInput(s, k, title) {
  return `<label class="op-field d9-time">${title}<input type="time" aria-label="${html(title)}" data-act="${k}" value="${clock(s[k])}"></label>`;
}
function removeButton(s) {
  if (s.matrix || s.jobs.length < 2) return "";
  if (s.remove)
    return '<div class="op-grid"><button data-act="confirm-stop" aria-label="确认移除该站">确认移除</button><button data-act="cancel-stop" aria-label="保留该站">保留</button></div>';
  return '<button data-act="drop-stop" aria-label="移除该站">移除该站</button>';
}
function inspect(s, plan) {
  const { order } = s,
    place = s.jobs[s.focus],
    index = order.indexOf(s.focus);
  const leg = focusLeg(s, plan);
  const previous = leg ? (s.jobs[leg.from] ?? depot) : null;
  return `<section class="ed-group">
   <h3>${index + 1} · ${html(place.id)}</h3>
   <label class="op-field">站点名称<input type="text" maxlength="60" data-act="stop-name" value="${html(place.name)}"></label>
   <div class="op-grid d9-timers">${timeInput(place, "earliest", "最早开始")}${timeInput(place, "latest", "最晚开始")}</div>
   <div class="op-grid">${number(place, "service", "服务分钟")}${number(place, "qty", "件数")}</div>
   ${leg ? `<span class="${leg.late ? "bad" : "sub"}">${clock(leg.start)} 开始 · ${missed(leg)}</span>` : ""}
   <div class="op-grid"><button data-act="earlier" ${index ? "" : "disabled"}>上移</button><button data-act="later" ${index < order.length - 1 ? "" : "disabled"}>下移</button></div>
   <details><summary>位置与订单</summary>
    <div class="op-grid">${number(place, "x", "东向 km")}${number(place, "y", "北向 km")}</div>
    <p class="sub">${s.matrix ? "导入时长表后，坐标只改变示意位置。" : "相对仓库，以东和北为正。"}</p>
    ${removeButton(s)}
   </details>
  </section>
  ${
    leg
      ? `<section class="ed-group">
   <h3>${html(previous.name)} → ${html(place.name)}</h3>
   ${number({ minutes: leg.drive }, "minutes", "行驶分钟")}
   <span class="sub">${roadSource(s, leg.from, leg.to)} · 只调整这个方向</span>
   ${s.edits[pair(leg.from, leg.to)] != null ? '<button data-act="restore-road">撤回时长试调</button>' : ""}
  </section>`
      : ""
  }`;
}

function sequence(s, plan) {
  const rows = s.order
    .map((idx, i) => {
      const r = plan.stops.find((item) => item.to === idx);
      const job = s.jobs[idx];
      const unavailable = plan.blocked.includes(idx) ? "超载" : "—";
      return `<button class="ed-row d9-list" aria-pressed="${s.focus === idx}" data-act="station" data-val="${idx}">
   <span>${i + 1}</span><span>${html(job.name)}<small>${job.qty} 件 · ${clock(job.latest)} 前</small></span>
   <b class="${r?.late || plan.blocked.includes(idx) ? "bad" : "sub"}">${r ? clock(r.start) : unavailable}</b>
  </button>`;
    })
    .join("");
  return `<section class="ed-group">
  <h3>车辆与班次</h3>
  <div class="op-grid d9-timers">${timeInput(s, "start", "出仓时间")}${timeInput(s, "due", "回仓截止")}</div>
  <div class="op-grid">${number(s, "capacity", "每趟件数")}${number(s, "reload", "补货分钟")}</div>
  ${selectField("priority", "优化目标", s.priority, [
    ["window", "时间窗优先"],
    ["early", "早回仓优先"],
  ])}
  </section>
  <section class="ed-group"><h3>站序 · 计划开始</h3><div>${rows}</div>
  ${!s.matrix ? `<button data-act="add" ${s.jobs.length >= 60 ? "disabled" : ""}>新增一站</button>` : '<p class="sub">先切回坐标估算再增删站点。</p>'}
  </section>
  <section class="ed-group"><h3>行驶时长</h3>
   ${s.matrix ? "" : `<div class="op-grid">${number(s, "speed", "均速 km/h")}${number(s, "factor", "绕行系数")}</div>`}
   ${fileButton("matrix", "导入时长表")}
   ${s.matrix || Object.keys(s.edits).length ? '<button data-act="estimate">恢复坐标估算</button>' : ""}
   <p class="sub">from,to,minutes 三列。DEPOT 为仓，需含全部有向路段。可在导出中获取模板。</p>
  </section>`;
}

function deliveryTable(s, plan) {
  const { stops } = plan;
  const list = stops
    .map((r) => {
      const job = s.jobs[r.to];
      let status = missed(r);
      if (!job && !r.last) status = `补 ${r.service} 分`;
      if (r.last) status = plan.overdue ? `超 ${plan.overdue} 分` : "回仓";
      const windowText = job ? clock(job.earliest) + "–" + clock(job.latest) : "—";
      return `<tr data-active="${s.focus === r.to}">
    <td>${job ? `<button data-act="station" data-val="${r.to}">${html(job.name)}</button>` : stopLabel(s, r)}</td>
    <td>${clock(r.arrival)}</td>
    <td>${r.last ? clock(s.due) : windowText}</td>
    <td>${clock(r.start)}</td><td>${clock(r.end)}</td>
    <td class="${r.late || (r.last && plan.overdue) ? "bad" : "sub"}">${status}</td>
   </tr>`;
    })
    .join("");
  return `<div class="op-scroll d9-table"><table>
   <thead><tr><th>站点</th><th>到达</th><th>时间窗</th><th>开始</th><th>离开</th><th>状态</th></tr></thead>
   <tbody>${list}</tbody>
   </table></div>`;
}
function activity(s, plan) {
  const span = plan.end - s.start;
  if (!span) return "";
  const colors = { drive: "行驶", wait: "等候", delivery: "服务", reload: "补货" };
  const total = {
    drive: plan.travel,
    wait: plan.idle,
    delivery: s.jobs.reduce((n, j) => n + j.service, 0),
    reload: (plan.runs - 1) * s.reload,
  };
  const rect = (k, start, length) =>
    length
      ? `<i data-part="${k}" style="width:${(100 * length) / span}%;" title="${clock(start)} · ${colors[k]} ${length} 分"></i>`
      : "";
  const pieces = plan.stops
    .map(
      (r) =>
        rect("drive", r.dispatch, r.drive) +
        rect("wait", r.arrival, r.wait) +
        rect(r.to === s.jobs.length ? "reload" : "delivery", r.start, r.service),
    )
    .join("");
  const key = Object.entries(colors)
    .filter(([k]) => total[k])
    .map(([k, label]) => `<span><i data-part="${k}"></i>${label} ${total[k]} 分</span>`)
    .join("");
  const points = plan.stops
    .map(
      (r) =>
        `<button data-act="time" aria-label="第 ${r.run} 趟 · ${html(stopLabel(s, r))} · ${clock(r.start)} · 余 ${r.left} 件" data-val="${r.start - s.start}"><span>第 ${r.run} 趟 · ${html(stopLabel(s, r))}</span><small>${clock(r.start)} · 余 ${r.left} 件</small></button>`,
    )
    .join("");
  return `<section class="d9-activity">
 <div class="op-grip"><h3>行程分配</h3><span class="sub">共 ${span} 分钟</span></div>
 <div class="d9-strip">${pieces}<b style="left:${(100 * s.elapsed) / span}%"></b></div>
 <div class="d9-legend sub">${key}</div>
 <details><summary>按趟查看余量与时刻</summary>
 <div class="d9-events">${points}</div></details>
 </section>`;
}
export function routeView(s) {
  const plan = schedulePlan(s);
  const { lateCount, lateMinutes, blocked, overdue } = plan;
  const jobs = s.jobs;
  const trouble = plan.stops.find((r) => r.late);
  const invalid = blocked.length > 0;
  const focus = jobs[s.focus];
  const verdict = invalid
    ? `${jobs[blocked[0]].name} 有 ${jobs[blocked[0]].qty} 件，超过单车容量 ${s.capacity} 件。请调整容量或拆单。`
    : `${tripSummary(plan)}。${trouble ? "首个超窗站为 " + jobs[trouble.to].name + "。" : ""}${overdue ? "超出回仓截止 " + overdue + " 分钟。" : ""}`;
  const comparisonText = comparison(s, plan);
  const source = roadCaption(s);
  const objective =
    s.priority === "window"
      ? "先比较迟到站数、累计迟到、回仓超时，再比较回仓时间和行驶时长。"
      : "先比较回仓时间，再比较迟到站数、总迟到和行驶时长。";
  const labels = orderLabel(s, s.order);
  const units = s.jobs.reduce((sum, j) => sum + j.qty, 0);
  const jobData = plan.stops.map(
    (r) =>
      `${stopLabel(s, r)}　${clock(r.arrival)} 到达 · ${clock(r.start)} 开始 · ${clock(r.end)} 完成 · ${r.late ? "晚 " + r.late + " 分" : "等候 " + r.wait + " 分"}`,
  );
  return {
    html: `<div class="stack d9-main">
    ${dataTools(s, "orders", example, guide)}
    <div class="op-grip"><b>${jobs.length} 站 · ${units} 件</b><div class="op-row"><button data-act="original">录入顺序</button><button class="primary" data-act="optimize" ${invalid ? "disabled" : ""}>优化站序</button></div></div>
    ${
      invalid
        ? `<p class="bad" role="status">${html(verdict)}</p>`
        : stats([
            ["准时服务", `${jobs.length - lateCount} / ${jobs.length}`, lateCount ? "warn" : ""],
            ["累计迟到", lateMinutes + " 分", lateMinutes ? "bad" : ""],
            ["配送趟次", plan.runs + " 趟"],
            ["预计回仓", clock(plan.end), overdue ? "bad" : ""],
          ])
    }
    ${comparisonText ? `<p class="d9-comparison" role="status">${comparisonText}</p>` : ""}
    <div class="d9-board"><section class="stack">${map(s, plan)}
    <p class="sub">${source} · 站序示意，非导航。</p>
    </section>${invalid ? "" : deliveryTable(s, plan)}</div>
    ${invalid ? "" : activity(s, plan)}
   </div>`,
    left: sequence(s, plan),
    right: inspect(s, plan),
    verdict,
    tone: invalid || lateCount || overdue ? "bad" : "ok",
    facts: [
      ["选中订单", focus.id],
      ["迟到站数", invalid ? "未排程" : String(lateCount)],
      ["累计迟到", invalid ? "—" : lateMinutes + " 分"],
      ["回仓时间", clock(plan.end)],
    ],
    handoff: [
      s.source + " · " + source,
      `${clock(s.start)} 出仓，截止 ${clock(s.due)}，每趟可送 ${s.capacity} 件，补货 ${s.reload} 分钟。`,
      verdict,
      labels,
      comparisonText,
      ...jobData,
      "仅生成单车配送计划，未发送给司机。",
    ]
      .filter(Boolean)
      .join("\n"),
    evidence: `<div class="stack"><b>${html(s.source)} · ${source}</b>
     <p>${guide} 每站要求在同一日开始服务。提前到站会等候。单车按顺序配送，装不下下一单时先回仓补货，再到下一站。若有单站超过容量，整批暂缓。</p>
     <p>经纬度导入以仓库纬度为标准纬线，按球面等距圆柱投影折算相对公里坐标，适合城区估算。无有向时长时按直线距离 × 绕行系数 ÷ 均速折算分钟并向上取整。时长表与试调值按方向覆盖。模型使用固定时长，未考虑实时路况。</p>
     <p>${objective} 8 站内遍历全部站序。超过 8 站尝试按时限或近邻排序，再做限轮的插入与区段反转搜索，未保证全局最优。</p>
     ${s.result ? `<p>原方案 ${html(orderLabel(s, s.result.before))}。${comparisonText}。</p>` : ""}
     <p>${html(verdict)}${!invalid ? `合计行驶 ${plan.travel} 分，等候 ${plan.idle} 分。` : ""}</p>
     ${jobData.map((line) => `<p>${html(line)}</p>`).join("")}</div>`,
  };
}

export const dispatchStyles =
  opsStyles(9) +
  `
 .d9-board{display:grid;gap:12px;grid-template-columns:minmax(0,1fr);align-items:start}
 .d9-activity{display:grid;gap:10px;min-width:0;border-top:1px solid var(--line);padding-top:12px}
 .d9-strip{display:flex;position:relative;height:12px}
 .d9-strip b{position:absolute;top:-3px;bottom:-3px;width:2px;transform:translateX(-1px);background:var(--ink)}
 .d9-activity [data-part=delivery]{background:var(--blue)}
 .d9-activity [data-part=drive]{background:color-mix(in srgb,var(--muted) 48%,var(--soft))}
 .d9-activity [data-part=wait]{background:repeating-linear-gradient(135deg,var(--soft) 0 2px, var(--muted) 2px 3px)}
 .d9-activity [data-part=reload]{background:var(--warn)}
 .d9-legend{display:flex;align-items:center;flex-wrap:wrap;gap:6px 14px}
 .d9-legend i{width:11px;height:11px;display:inline-block;vertical-align:-1px;margin-right:5px;border-radius:2px}
 .d9-activity summary{font-size:12px;color:var(--muted)}
 .d9-events{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(176px,100%),1fr));gap:7px}
 .d9-events button{text-align:left}.d9-events small{display:block;color:var(--muted);font-size:12px}
 @container work (min-width:780px){
  .d9-board{grid-template-columns: minmax(0,1.03fr) minmax(0,1fr)}
  .d9-board .d9-table {max-height:clamp(320px,40cqw,470px)}
  .d9-table table :is(th,td){padding-inline:3px;font-size:12px}
 }
 @container work (780px <= width < 1000px){
  .d9-table :is(td,th):nth-child(3){display:none}
 }
 .d9-list{font-variant-numeric:tabular-nums}
 .d9-list>span:first-child{flex:none;font-size:11px;color:var(--muted);width:14px}
 .d9-list span small{display:block;line-height:1.45}
 .d9-list b{flex:none;margin-left:auto;font-size:12px;font-weight:500}
 .d9-main .d9-comparison {padding:7px 10px;background:var(--soft);border-radius:7px;font-size:13px}
 [data-editor="9"] .op-grid.d9-timers {grid-template-columns:repeat(auto-fit,minmax(min(100%,110px),1fr))}
 .d9-time input[type=time] {padding-inline:5px}
 .d9-main .d9-table {max-height:380px}
 .d9-map {position:relative;background:var(--soft);border:1px solid var(--line);border-radius:8px;overflow:hidden}
 .d9-map>svg{display:block;width:100%;height:auto}
 .d9-stop,.d9-home,.d9-van{position:absolute;display:grid;place-items:center;transform:translate(-50%,-50%);font:600 12px/1 var(--mono);width:28px;height:28px;background:var(--paper);color:var(--ink);border-radius:50%;border:1px solid var(--muted)}
 .d9-map .d9-stop{padding:0;min-height:28px}
 .d9-map .d9-stop[data-late="true"]{color:var(--bad);border-color:var(--bad)}
 .d9-map .d9-stop[aria-pressed="true"]{background:var(--blue);color:var(--paper);border-color:var(--blue);z-index:1}
 .d9-map .d9-stop:focus-visible{z-index:2}
 @media (pointer:coarse), (max-width:540px) {
   .d9-main .d9-map button.d9-stop{box-sizing:border-box;width:44px;height:44px;min-height:44px;border:8px solid transparent;background-clip:padding-box;box-shadow:inset 0 0 0 1px currentColor}
   .d9-main .d9-player button{min-height:44px;min-width:44px}
 }
 .d9-home{background:var(--ink);color:var(--inverse);border-radius:6px;border:none}
 .d9-van{pointer-events:none;z-index:3;width:13px;height:13px;border:2px solid var(--paper);background:var(--blue);box-shadow:0 0 0 3px color-mix(in srgb,var(--blue) 20%,transparent)}
 .d9-north{position:absolute;top:6px;right:9px;font-size:11px;color:var(--muted)}
 .d9-player{display:flex;gap:9px;align-items:center;flex-wrap:wrap}
 .d9-player input{width:0;flex:1;min-width:55px}
 .d9-player button{min-width:32px;padding:6px}
 .d9-player svg{width:16px;height:16px}
 .d9-player .sub{max-width:42%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
 .d9-table td:not(:first-child){font-variant-numeric:tabular-nums}
 .d9-table td:first-child{max-width:160px}
 .d9-table td:last-child{text-align:right}
 @container work (max-width:505px){
  .d9-table :is(td,th):nth-child(3){display:none}
  .d9-table table :is(th,td){padding-inline:3px}
 }
 @container work (max-width:340px){
  .d9-table :is(td,th):nth-child(5){display:none}
 }
`;
