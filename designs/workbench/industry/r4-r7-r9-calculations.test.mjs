import assert from "node:assert/strict";
import { test } from "node:test";
import performanceCase from "./r4.mjs";
import tradingCase from "./r7.mjs";
import deliveryCase from "./r9.mjs";
import { analyze, parseProfile, percentile } from "./r4-profile.mjs";
import { parseBars, runSeries } from "./r7-series.mjs";
import { schedulePlan, parseOrders, parseMatrix, optimize, roads } from "./r9-dispatch.mjs";
import { parseCsv, csvText } from "./csv.mjs";

const reopen = (s) => JSON.parse(JSON.stringify(s));
function apply(item, text) {
  const s = item.init(item.initial);
  if (text) item.act(s, "op-import", text);
  else {
    item.act(s, "op-example");
    item.act(s, "op-apply");
  }
  assert.equal(s.issue, "");
  return s;
}
const perfFields = "operation,version,environment,duration_ms,status\n";
test("profile percentiles interpolate raw timings, not the averages of per-group summaries", () => {
  assert.equal(percentile([], 0.95), null);
  assert.equal(percentile([9], 0.95), 9);
  assert.equal(percentile([1, 3, 5, 7], 0.5), 4);
  assert.equal(percentile([40, 60], 0.95), 59);
  const s = apply(performanceCase);
  const model = analyze(s);
  assert.equal(model.all.count, 3);
  assert.equal(model.all.failed, 1);
  assert.equal(model.all.sum, 250);
  assert.equal(model.all.p50, 60);
  assert.equal(model.all.p95, 141);
  assert.equal(model.list[0].speed, null);
  assert.equal(model.list[1].speed, 2.2);
  assert.equal(model.requestCost, 1000);
});
test("non-equivalent environments, failed/unknown results, exclusions, and zero samples withhold a ratio", () => {
  const cross = apply(performanceCase, perfFields + "a,v1,laptop,14,PASS\na,v2,server,7,PASS");
  assert.equal(analyze(cross).list[0].speed, null);
  performanceCase.act(cross, "env", "1");
  assert.equal(analyze(cross).all.sum, 7);
  for (const row of ["0,PASS", "7,FAIL", "7,UNKNOWN"]) {
    const s = apply(performanceCase, perfFields + "a,v1,s,14,PASS\na,v2,s," + row);
    assert.equal(analyze(s).list[0].speed, null);
    assert.doesNotMatch(performanceCase.export(s).text, /NaN|Infinity/);
  }
  const s = apply(performanceCase);
  performanceCase.act(s, "exclude", "1");
  const raw = performanceCase.outputs(s)[0].text;
  const saved = apply(performanceCase, raw);
  assert.deepEqual(saved.excluded, [1]);
  assert.equal(analyze(saved).list[1].speed, null);
  performanceCase.act(saved, "undo-exclude", "");
  assert.equal(analyze(saved).list[1].speed, 2.2);
});
test("CSV parsing validates labels and duplicate headings before replacing data", async () => {
  const name = '=<b onclick="bad">,x</b>';
  const input =
    "\ufeff" +
    csvText([
      ["操作", "耗时ms"],
      ["原始", 15.5],
    ]).replace("原始", '"' + name.replaceAll('"', '""') + '"');
  const s = apply(performanceCase, input);
  assert.doesNotMatch(performanceCase.view(s).html, /<b onclick/);
  assert.equal(parseCsv(performanceCase.export(s).text)[1][3], "'" + name);
  for (const text of [
    "operation,duration_ms\nbroken,-1",
    "operation,duration_ms,ms\nc,3,5",
    "operation,duration_ms\nx,1,2",
    perfFields + "foo,a,b,NaN,OK",
  ]) {
    assert.throws(() => parseProfile(text));
  }
  await assert.rejects(
    () => performanceCase.readFiles([new File([new Uint8Array([255])], "bad.csv")], "profile", s),
    /UTF-8/,
  );
});
test("failure reports retain status and escaped diagnostics from the original rows", () => {
  const s = apply(
    performanceCase,
    perfFields.trimEnd() + ",reason\na,v1,linux,13,200,\na,v2,linux,15,504,超时 <A>",
  );
  const [all, failures] = performanceCase.outputs(s);
  assert.equal(failures.name, "profile-failures.csv");
  assert.match(failures.text, /2,a,v2,linux,15,504,0,超时 <A>/);
  performanceCase.act(s, "failures", "");
  assert.match(performanceCase.view(s).html, /失败 · 504.*超时 &lt;A&gt;/);
  const restored = apply(performanceCase, all.text);
  assert.deepEqual(restored.profile.notes, s.profile.notes);
  performanceCase.act(restored, "exclude", "1");
  assert.match(performanceCase.outputs(restored)[1].text, /2,a,v2,linux,15,504,1,超时 <A>/);
});
test("browser benchmark can stop without discarding the previous data and resume with the same sample count", () => {
  const s = performanceCase.init(3);
  const prior = performanceCase.export(s).text;
  performanceCase.act(s, "rounds", "2");
  performanceCase.act(s, "bench", "");
  performanceCase.act(s, "tick", "");
  performanceCase.act(s, "bench", "");
  assert.equal(s.playing, false);
  assert.equal(s.bench.data.length, 2);
  performanceCase.act(s, "abort-bench", "");
  assert.equal(performanceCase.export(s).text, prior);
  performanceCase.act(s, "bench", "");
  for (let i = 0; i < 6; i++) performanceCase.act(s, "tick", "");
  assert.equal(s.playing, false);
  assert.equal(s.profile.data.length, 12);
  assert(s.profile.data.every(([, , , n, ok]) => n >= 0 && ok === 1));
});

test("explicit close targets execute at the following opening only, including charges and an unfilled last signal", () => {
  const s = apply(tradingCase);
  const { rows, orders } = runSeries(s);
  assert.deepEqual(
    orders.map((r) => [r.i, r.trade, r.open]),
    [
      [1, "buy", 1020000],
      [3, "sell", 1060000],
      [4, "buy", 1100000],
      [5, "sell", 990000],
    ],
  );
  assert.equal(rows[1].cash, 489643);
  assert.equal(rows[3].net, 19272);
  assert.equal(rows[4].equity, 958887);
  assert.equal(rows[5].totalFee, 1043);
  assert.equal(rows[5].totalSlip, 417);
  assert.equal(rows[5].realized, -36460);
  assert.equal(rows[5].equity, 963540);
  assert.equal(rows[5].pending, "buy");
  assert.equal(rows[5].worst, 4);
  assert.equal(rows[5].drawdownMax, (1024643 - 958887) / 1024643);
  assert.equal(rows[5].wins, 1);
  assert.equal(rows[5].closed, 2);
});
test("future prices never alter earlier fills, moving averages, chart prefix or daily export", () => {
  const s = tradingCase.init(4);
  tradingCase.act(s, "cursor", "36");
  const alternate = reopen(s);
  alternate.bars.forEach((bar, i) => {
    if (i > s.step) {
      bar[1] = 200;
      bar[2] = 300;
    }
  });
  assert.deepEqual(runSeries(s).rows.slice(0, 37), runSeries(alternate).rows.slice(0, 37));
  assert.deepEqual(tradingCase.view(s), tradingCase.view(alternate));
  assert.equal(tradingCase.export(s).text, tradingCase.export(alternate).text);
  for (const r of runSeries(s).rows) {
    assert.equal(r.equity - s.capital * 100, r.realized + r.unrealized);
    assert(r.cash >= 0);
    if (r.i >= s.slow - 1)
      assert.equal(
        r.slow,
        s.bars.slice(r.i - s.slow + 1, r.i + 1).reduce((n, b) => n + b[2], 0) / s.slow,
      );
  }
});
test("rejects unaffordable fills, tracks inputs exactly, and restores the original data after a price correction", () => {
  const s = apply(tradingCase);
  const original = tradingCase.export(s).text;
  tradingCase.act(s, "units", "500");
  const refused = runSeries(s).rows.at(-1);
  assert.equal(refused.rejected, 3);
  assert.equal(refused.equity, 1000000);
  assert.equal(refused.totalFee, 0);
  tradingCase.act(s, "units", "50");
  tradingCase.act(s, "bar-open", "100");
  assert.equal(tradingCase.outputs(s).at(-1).name, "bar-edits.csv");
  assert.match(tradingCase.outputs(s).at(-1).text, /2025-04-21,99,100/);
  // 4,688.87 in cash + 5,000.00 sale - 2.50 fees - 1.00 slippage.
  assert.equal(runSeries(s).rows.at(-1).equity, 968537);
  tradingCase.act(s, "bar-restore", "");
  assert.equal(tradingCase.export(s).text, original);
  tradingCase.act(s, "commission", "2.5");
  assert.equal(runSeries(s).rows[1].fee, 128);
  tradingCase.act(s, "commission", "2.555");
  assert.equal(s.commission, 2.5);
  assert.match(s.issue, /小数/);
});
test("day parser rejects missing targets, invalid dates, out-of-order rows and incomplete prices", () => {
  for (const row of [
    "2025-02-29,2,1,0",
    "2025-03-08,1,1,0",
    "2025-03-10,-2,2,1",
    "2025-03-11,2,1,",
    "2025-03-12,100.00009,1,1",
  ]) {
    assert.throws(() => parseBars("date,open,close,signal\n2025-03-08,1,2,1\n" + row));
  }
  const s = tradingCase.init(4);
  assert.deepEqual(parseBars(tradingCase.outputs(s)[1].text), s.bars);
});

const jobHead = "id,name,x_km,y_km,earliest,latest,service_min,qty\n";
test("three stops are checked against all six orders and the edited timetable round-trips", () => {
  const s = apply(deliveryCase);
  assert.equal(schedulePlan(s).lateMinutes, 30);
  deliveryCase.act(s, "optimize", "");
  const plan = schedulePlan(s);
  assert.equal(s.result.tried, 6);
  assert.deepEqual(s.order, [1, 0, 2]);
  assert.equal(plan.end, 599);
  assert.equal(plan.lateCount, 0);
  const [orders, matrix] = deliveryCase.outputs(s);
  const other = apply(deliveryCase, orders.text);
  deliveryCase.act(other, "matrix-import", matrix.text);
  assert.equal(schedulePlan(other).end, plan.end);
  assert.equal(schedulePlan(other).travel, plan.travel);
  assert.equal(reopen(s).result.exact, true);
});
test("asymmetric road times and service windows do not invent missing travel values", () => {
  const s = apply(deliveryCase, jobHead + "A,甲,1,0,09:00,09:40,5,3\nB,乙,2,0,09:10,09:20,5,4");
  const routes = "from,to,minutes\nDEPOT,A,10\nA,B,10\nB,DEPOT,8\nDEPOT,B,12\nA,DEPOT,10";
  assert.throws(() => parseMatrix(routes, s.jobs), /缺少 B → A/);
  assert.throws(() => parseMatrix(routes + "\nB,A,12\nB,A,10", s.jobs), /重复/);
  deliveryCase.act(s, "matrix-import", routes + "\nB,A,12");
  assert.equal(schedulePlan(s).end, 578);
  assert.equal(schedulePlan(s).lateMinutes, 5);
  const result = optimize(s);
  assert.deepEqual(result.order, [1, 0]);
  assert.equal(schedulePlan(s, result.order).end, 584);
  assert.equal(schedulePlan(s, result.order).lateCount, 0);
  deliveryCase.act(s, "priority", "early");
  assert.deepEqual(optimize(s).order, [0, 1]);
});
test("capacity refills, oversize loads and order edits preserve directed depot legs", () => {
  const s = apply(deliveryCase);
  deliveryCase.act(s, "capacity", "30");
  const p = schedulePlan(s);
  assert.equal(p.runs, 2);
  assert.equal(p.stops[1].service, 10);
  assert.equal(p.stops[1].left, 30);
  assert.equal(p.end - s.start, p.travel + p.idle + 23 + 10);
  deliveryCase.act(s, "capacity", "29");
  assert.equal(optimize(s), null);
  assert.equal(deliveryCase.export(s).text, "");
  assert.equal(schedulePlan(s).stops.length, 0);
  deliveryCase.act(s, "capacity", "80");
  deliveryCase.act(s, "station", "0");
  deliveryCase.act(s, "minutes", "29");
  deliveryCase.act(s, "add", "");
  assert.equal(roads(s)[4][0], 29);
  assert.notEqual(roads(s)[3][0], 29);
  deliveryCase.act(s, "drop-stop", "");
  deliveryCase.act(s, "confirm-stop", "");
  assert.equal(roads(s)[3][0], 29);
});
test("geographic orders need an origin, and larger schedules use deterministic, non-regressing search", () => {
  const geo = "id,lon,lat,earliest,latest,service_min,qty\n";
  const row = "A,121.01,31.01,09:00,10:00,5,2";
  assert.throws(() => parseOrders(geo + row), /DEPOT/);
  const [job] = parseOrders(geo + "DEPOT,121,31,,,,\n" + row);
  assert(Math.abs(job.x - 0.953) < 0.001);
  assert(Math.abs(job.y - 1.112) < 0.001);
  const jobs = Array.from({ length: 19 }, (_, i) =>
    [i, "客户" + i, Math.sin(i) * 8, Math.cos(i) * 3, "09:00", "17:30", 3, 3].join(","),
  );
  const s = apply(deliveryCase, jobHead + jobs.join("\n"));
  const result = optimize(s);
  assert.equal(result.exact, false);
  assert.deepEqual(result, optimize(reopen(s)));
  assert.deepEqual(
    result.order.toSorted((a, b) => a - b),
    s.order,
  );
  const compare = schedulePlan(s, result.order).rank;
  const original = schedulePlan(s).rank;
  const diff = compare.findIndex((v, i) => v !== original[i]);
  assert(diff < 0 || compare[diff] < original[diff]);
});
